/**
 * Thin adapter around `@module-federation/enhanced/runtime`.
 *
 * The manager never imports the runtime directly so tests can substitute a fake
 * adapter, and so the rest of the host stays unaware of the federation library.
 *
 * `@module-federation/vite` initialises the federation runtime at host startup
 * (its `initHost()` entry). The runtime keeps its instance in a module-level
 * variable and also registers it on `globalThis.__FEDERATION__.__INSTANCES__`.
 * We look the instance up through `getInstance()` and wait briefly for the
 * plugin's async startup to finish before registering or loading remotes. Using
 * the instance object (rather than the free functions) also keeps us working
 * even if the bundler ever evaluates the runtime module twice.
 */

export interface RemoteRegistration {
  name: string;
  entry: string;
  type: 'module';
}

export interface FederationRuntimeAdapter {
  registerRemote(remote: RemoteRegistration, options: { force: boolean }): Promise<void>;
  loadRemote(id: string): Promise<unknown>;
}

type RuntimeModule = typeof import('@module-federation/enhanced/runtime');
type RuntimeInstance = NonNullable<ReturnType<RuntimeModule['getInstance']>>;

const HOST_NAME = 'modulemesh_host';

async function findHostInstance(
  runtime: RuntimeModule,
  timeoutMs = 4000,
): Promise<RuntimeInstance | null> {
  const find = (): RuntimeInstance | null =>
    runtime.getInstance() ?? runtime.getInstance((instance) => instance.name === HOST_NAME);
  const existing = find();
  if (existing) return existing;

  // The plugin's generated hostInit runs as an injected module script. If our first
  // registration happens before it settles, wait for it instead of creating a second
  // instance by calling init() ourselves.
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    const found = find();
    if (found) return found;
  }
  return null;
}

export function createBrowserRuntimeAdapter(): FederationRuntimeAdapter {
  return {
    async registerRemote(remote, options) {
      const runtime = await import('@module-federation/enhanced/runtime');
      const instance = await findHostInstance(runtime);
      if (instance) {
        instance.registerRemotes([remote], { force: options.force });
        return;
      }
      // No host instance exists yet (for example a unit test harness without the Vite
      // plugin). Fall back to the module-level helpers so the failure, if any, comes
      // from the federation runtime itself rather than from this adapter.
      runtime.registerRemotes([remote], { force: options.force });
    },
    async loadRemote(id) {
      const runtime = await import('@module-federation/enhanced/runtime');
      const instance = await findHostInstance(runtime);
      if (instance) return instance.loadRemote(id);
      return runtime.loadRemote(id);
    },
  };
}

/**
 * In-memory adapter used by tests and by anything that wants to exercise the manager
 * without a real federation runtime.
 */
export function createStaticRuntimeAdapter(runtime: {
  registerRemotes(remotes: RemoteRegistration[], options?: { force?: boolean }): void;
  loadRemote(id: string): Promise<unknown>;
}): FederationRuntimeAdapter {
  return {
    async registerRemote(remote, options) {
      runtime.registerRemotes([remote], { force: options.force });
    },
    async loadRemote(id) {
      return runtime.loadRemote(id);
    },
  };
}
