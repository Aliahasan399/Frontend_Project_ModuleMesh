import { ModuleFederationManager } from '@modulemesh/federation-utils';
import { createBrowserRuntimeAdapter } from '@modulemesh/federation-utils';

/**
 * The one federation manager for the host. It is created lazily on first import and is
 * intentionally outside React: page components read it through hooks, and the remote
 * outlet uses the same instance so a module loaded from the Runtime Playground is the
 * module the routed remote renders.
 */
export const federationManager = new ModuleFederationManager({
  adapter: createBrowserRuntimeAdapter(),
});
