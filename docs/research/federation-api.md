# Federation runtime API notes

Checked against the installed type declarations of `@module-federation/vite` 1.26.3 and
`@module-federation/enhanced` 2.9.7, plus the official runtime API guide
(https://module-federation.io/guide/runtime/runtime-api).

## Remote source types

`@module-federation/vite` emits an ESM `remoteEntry.js` by default. With `manifest: true` it
also writes `mf-manifest.json` alongside it. A manifest-based remote can be registered at
runtime with:

```ts
import { registerRemotes, loadRemote, getInstance } from '@module-federation/enhanced/runtime';

registerRemotes(
  [{ name: 'remote_workspace', entry: 'http://localhost:5001/mf-manifest.json', type: 'module' }],
  { force: true },
);

const mod = await loadRemote<{ default: ComponentType }>('remote_workspace/WorkspaceApp');
```

- `type: 'module'` is required for Vite ESM remotes. An object remote without `type` defaults to
  the legacy `var` format and logs a warning.
- `{ force: true }` replaces an existing registration and clears the module cache for it. It is
  only used for an explicit reload / entry change.
- `entry` may point at `remoteEntry.js` or at `mf-manifest.json`; the manifest gives the runtime
  the public path of every chunk and shared asset, which is what the production build needs.

## Runtime instance

`@module-federation/enhanced/runtime` exports the same runtime instance that
`@module-federation/vite` initialises in the host entry (`initHost()` / `init()` from the
plugin's virtual runtime init module). Because the host's `shared` config is applied to that
instance, a runtime `registerRemotes()` call lands in the same share scope that the host's
React and router singletons were registered in. That is the mechanism that prevents a second
React copy inside a remote.

## Failure modes that surface from `loadRemote`

- entry fetch 404 / network error → rejected promise
- `loadRemote('name/module')` where the module is not exposed → rejected promise / undefined
- remote code throwing during chunk evaluation → rejected promise
- shape of `mod.default` not a component → caught by the host contract check (not the runtime)

The runtime does not classify errors, so `packages/federation-utils` maps them into the typed
`RemoteLoadErrorCode` set used by the diagnostics UI. A timeout wrapper with `Promise.race` is
needed because the runtime has no per-request timeout of its own.
