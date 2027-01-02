import { describe, expect, it } from 'vitest';
import type { RemoteConfig } from '@modulemesh/contracts';
import { ModuleFederationManager } from '../manager';
import type { FederationRuntimeAdapter, RemoteRegistration } from '../runtime-adapter';

function remote(overrides: Partial<RemoteConfig> = {}): RemoteConfig {
  return {
    id: 'workspace',
    name: 'remote_workspace',
    displayName: 'Workspace Hub',
    description: '',
    entry: 'http://localhost:5001/mf-manifest.json',
    version: '1.4.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./WorkspaceApp'],
    dependencies: {},
    routes: [],
    owner: 'Team',
    buildTool: 'Vite 8',
    sharedDependencies: {},
    bundleSizeKb: 0,
    buildDurationMs: 0,
    lastBuiltAt: '2026-12-29T14:20:00.000Z',
    trusted: true,
    ...overrides,
  };
}

interface FakeAdapterOptions {
  loadResult?: unknown;
  loadError?: Error;
  loadDelayMs?: number;
  neverResolve?: boolean;
}

function createFakeAdapter(options: FakeAdapterOptions = {}): {
  adapter: FederationRuntimeAdapter;
  registrations: RemoteRegistration[];
  loadIds: string[];
} {
  const registrations: RemoteRegistration[] = [];
  const loadIds: string[] = [];
  const adapter: FederationRuntimeAdapter = {
    async registerRemote(registration) {
      registrations.push(registration);
    },
    async loadRemote(id) {
      loadIds.push(id);
      if (options.neverResolve) return new Promise(() => {});
      if (options.loadDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.loadDelayMs));
      }
      if (options.loadError) throw options.loadError;
      // `??` would treat an explicit null as nullish, so check for undefined specifically
      // to let a test exercise the "runtime returned nothing" path.
      return options.loadResult === undefined
        ? { default: function WorkspaceApp() {} }
        : options.loadResult;
    },
  };
  return { adapter, registrations, loadIds };
}

describe('ModuleFederationManager', () => {
  it('registers a remote and reports the registered status', async () => {
    const { adapter, registrations } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    expect(registrations).toHaveLength(1);
    expect(registrations[0]?.name).toBe('remote_workspace');
    expect(manager.getRemoteStatus('workspace').status).toBe('registered');
  });

  it('loads a module successfully and records a measurement', async () => {
    const { adapter } = createFakeAdapter({ loadResult: { default: function WorkspaceApp() {} } });
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp');
    const snapshot = manager.getRemoteStatus('workspace');
    expect(snapshot.status).toBe('loaded');
    expect(typeof snapshot.module).toBe('function');
    expect(snapshot.durationMs).toBeGreaterThanOrEqual(0);
    const measurements = manager.getMeasurements('workspace');
    expect(measurements).toHaveLength(1);
    expect(measurements[0]?.outcome).toBe('loaded');
  });

  it('records a failed snapshot when the runtime rejects the load', async () => {
    const { adapter } = createFakeAdapter({ loadError: new Error('Failed to fetch remote entry') });
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp');
    const snapshot = manager.getRemoteStatus('workspace');
    expect(snapshot.status).toBe('failed');
    expect(snapshot.error?.code).toBe('LOAD_FAILED');
    expect(snapshot.error?.retryable).toBe(true);
  });

  it('fails with DISABLED for a disabled remote', async () => {
    const { adapter } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote({ enabled: false }));
    await manager.loadRemote('workspace', './WorkspaceApp');
    expect(manager.getRemoteStatus('workspace').status).toBe('disabled');
    expect(manager.getRemoteStatus('workspace').error?.code).toBe('DISABLED');
  });

  it('fails with UNTRUSTED_ORIGIN for an untrusted external origin', async () => {
    const { adapter } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(
      remote({ entry: 'https://external.example.com/mf-manifest.json', trusted: false }),
    );
    await manager.loadRemote('workspace', './WorkspaceApp');
    expect(manager.getRemoteStatus('workspace').error?.code).toBe('UNTRUSTED_ORIGIN');
  });

  it('marks simulated scenarios as simulated', async () => {
    const { adapter } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp', { scenario: 'unavailable' });
    const snapshot = manager.getRemoteStatus('workspace');
    expect(snapshot.error?.code).toBe('SIMULATED_UNAVAILABLE');
    expect(snapshot.error?.simulated).toBe(true);
  });

  it('reports MISSING_MODULE when the runtime returns nothing', async () => {
    const { adapter } = createFakeAdapter({ loadResult: null });
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp');
    expect(manager.getRemoteStatus('workspace').error?.code).toBe('MISSING_MODULE');
  });

  it('reports INVALID_EXPORT when the default export is not a function', async () => {
    const { adapter } = createFakeAdapter({ loadResult: { default: 'not a component' } });
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp');
    expect(manager.getRemoteStatus('workspace').error?.code).toBe('INVALID_EXPORT');
  });

  it('fails with INVALID_CONFIG when loading an unregistered remote', async () => {
    const { adapter } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    await manager.loadRemote('never-registered', './WorkspaceApp');
    expect(manager.getRemoteStatus('never-registered').error?.code).toBe('INVALID_CONFIG');
  });

  it('times out a load that never resolves', async () => {
    const { adapter } = createFakeAdapter({ neverResolve: true });
    const manager = new ModuleFederationManager({ adapter, timeoutMs: 10, simulatedDelayMs: 1 });
    await manager.registerRemote(remote());
    await manager.loadRemote('workspace', './WorkspaceApp');
    expect(manager.getRemoteStatus('workspace').error?.code).toBe('TIMEOUT');
  });

  it('notifies subscribers on status changes', async () => {
    const { adapter } = createFakeAdapter();
    const manager = new ModuleFederationManager({ adapter, simulatedDelayMs: 1 });
    let notifications = 0;
    manager.subscribe(() => {
      notifications += 1;
    });
    await manager.registerRemote(remote());
    expect(notifications).toBeGreaterThan(0);
  });
});
