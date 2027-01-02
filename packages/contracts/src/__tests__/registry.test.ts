import { describe, expect, it } from 'vitest';
import { registryImportSchema, remoteConfigSchema, seedRemotes } from '../index';
import type { RemoteConfig } from '../registry';

function validRemote(overrides: Partial<RemoteConfig> = {}): RemoteConfig {
  return {
    id: 'workspace',
    name: 'remote_workspace',
    displayName: 'Workspace Hub',
    description: 'A remote application.',
    entry: 'http://localhost:5001/mf-manifest.json',
    version: '1.4.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./WorkspaceApp'],
    dependencies: { react: '19.3.1' },
    routes: ['/workspace'],
    owner: 'Product Engineering',
    buildTool: 'Vite 8',
    sharedDependencies: { react: { version: '19.3.1', singleton: true } },
    bundleSizeKb: 186,
    buildDurationMs: 8400,
    lastBuiltAt: '2026-12-29T14:20:00.000Z',
    trusted: true,
    ...overrides,
  };
}

describe('remoteConfigSchema', () => {
  it('accepts a well-formed remote config', () => {
    const result = remoteConfigSchema.safeParse(validRemote());
    expect(result.success).toBe(true);
  });

  it('rejects a non-http(s) entry URL', () => {
    const result = remoteConfigSchema.safeParse(validRemote({ entry: 'javascript:alert(1)' }));
    expect(result.success).toBe(false);
  });

  it('rejects an invalid remote id', () => {
    const result = remoteConfigSchema.safeParse(validRemote({ id: 'Not Valid!' }));
    expect(result.success).toBe(false);
  });

  it('rejects an invalid semver version', () => {
    const result = remoteConfigSchema.safeParse(validRemote({ version: '1.4' }));
    expect(result.success).toBe(false);
  });

  it('requires at least one exposed module', () => {
    const result = remoteConfigSchema.safeParse(validRemote({ exposedModules: [] }));
    expect(result.success).toBe(false);
  });

  it('defaults trusted to false when omitted', () => {
    const { trusted: _trusted, ...withoutTrusted } = validRemote();
    const result = remoteConfigSchema.safeParse(withoutTrusted);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.trusted).toBe(false);
  });
});

describe('seedRemotes', () => {
  it('provides three valid, trusted demo remotes', () => {
    expect(seedRemotes).toHaveLength(3);
    for (const remote of seedRemotes) {
      const result = remoteConfigSchema.safeParse(remote);
      expect(result.success, `seed remote ${remote.id} should validate`).toBe(true);
      expect(remote.trusted).toBe(true);
    }
  });

  it('uses distinct ids and federation names', () => {
    const ids = new Set(seedRemotes.map((remote) => remote.id));
    const names = new Set(seedRemotes.map((remote) => remote.name));
    expect(ids.size).toBe(seedRemotes.length);
    expect(names.size).toBe(seedRemotes.length);
  });
});

describe('registryImportSchema', () => {
  it('accepts a version-1 registry document', () => {
    const result = registryImportSchema.safeParse({ version: 1, remotes: seedRemotes });
    expect(result.success).toBe(true);
  });

  it('rejects an empty remotes array', () => {
    const result = registryImportSchema.safeParse({ version: 1, remotes: [] });
    expect(result.success).toBe(false);
  });

  it('rejects an unsupported document version', () => {
    const result = registryImportSchema.safeParse({ version: 2, remotes: seedRemotes });
    expect(result.success).toBe(false);
  });
});
