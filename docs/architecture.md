# ModuleMesh architecture

This document describes how ModuleMesh is put together and, more importantly, **why** each piece is
shaped the way it is. Decision-level reasoning is captured in [`decisions/`](decisions/); this file
is the system-level view.

---

## 1. System overview

ModuleMesh is a pnpm monorepo with one **host** and three **remotes**, plus shared packages.

```
apps/host                 the shell + engineering control center (port 5000)
apps/remote-workspace     Workspace Hub        (port 5001)
apps/remote-incidents     Incident Desk        (port 5002)
apps/remote-insights      Engineering Insights (port 5003)

packages/contracts        domain types, registry schemas, dependency + route rules
packages/event-contracts  typed event schemas + the validated EventBus
packages/federation-utils FederationManager + runtime adapter + origin/trust checks
packages/design-tokens    shared CSS custom properties
packages/test-utils       shared test helpers
```

The host never imports a remote's code. A remote never imports the host's code or another remote's
code. The only channels between applications are:

1. **Module Federation** — the host pulls a remote's exposed module at runtime.
2. **The typed event bus** — small, validated messages (see §5).
3. **Props** — the host passes navigation and an event publisher into each remote module.

---

## 2. The host shell

The host (`apps/host`) owns:

- **Routing.** A single `BrowserRouter`. Top-level paths map to control-plane pages or to a remote
  namespace (`/workspace/*`, `/incidents/*`, `/insights/*`). Remotes do not create routers.
- **The application registry.** A Zod-validated list of remote configs persisted to LocalStorage
  (`mm:registry:v1`). Users can register, edit, enable/disable, import, and export remotes.
- **The federation runtime boundary.** `FederationManager` (in `packages/federation-utils`) is the
  only code that talks to `@module-federation/enhanced/runtime`.
- **The event boundary.** The host owns the `EventBus` instance and validates every event before it
  is delivered.
- **Design tokens.** A shared stylesheet of CSS custom properties consumed by host and remotes.

The control center is the set of pages the host provides: Overview, Architecture Map, Application
Registry, Runtime Playground, Dependency Inspector, Event Bus, State & CSS Lab, Route Sandbox,
Release Manager, Diagnostics, Documentation, and Settings.

---

## 3. Module Federation lifecycle

This is the core of the project. The flow, end to end:

```
registerRemote(config)                 loadRemote(id, moduleName)
      │                                        │
      ▼                                        ▼
 validate config (Zod)                 ensure registered + trusted + enabled
      │                                        │
      ▼                                        ▼
 runtime.registerRemotes([{           runtime.loadRemote("name/Module")
   name, entry, type: "module" },            │
   { force } ]                              ▼
      │                               unwrap module: must be a function
      ▼                               (default export component)
 status = "registered"                        │
                        ┌────────────────────┴─────────────────┐
                        ▼                                       ▼
                  success: status "loaded"                                failure: status "failed"
                  record duration measurement                           map to a typed error code
```

Key points:

- **Runtime registration, not build-time.** The host's federation config declares _no_ static
  remotes. Remotes are registered at runtime from the registry, so users can add, disable, or
  re-point applications without rebuilding the host.
- **Manifest-based entries.** Each remote emits `mf-manifest.json` (via `@module-federation/vite`
  `manifest: true`). The registry stores the manifest URL; the runtime resolves chunks from it.
- **Shared singletons.** React, React DOM, and React Router are shared as singletons so a remote
  reuses the host's instances (two React copies break hooks and context). Remote-only libraries such
  as Zustand are deliberately **not** shared.
- **Error taxonomy.** Failures are mapped to typed codes — `DISABLED`, `UNTRUSTED_ORIGIN`,
  `INVALID_CONFIG`, `MISSING_MODULE`, `INVALID_EXPORT`, `TIMEOUT`, `LOAD_FAILED`, and the simulated
  playground codes — so the UI and diagnostics can explain _why_ a load failed.
- **Timeouts and cancellation.** Loads are bounded by a timeout; per-remote `generation` counters
  make late async completions harmless (a result only lands if no newer request started).
- **Recovery.** The Runtime Playground and the routed outlets expose retry, and a failed remote
  never takes down the host shell.

### The federation manager

`ModuleFederationManager` keeps state in a `Map` of immutable snapshots and exposes them through
`useSyncExternalStore`. Snapshots are **cached** until a change invalidates them — returning a fresh
object on every read would make React think the store changed each render and loop forever. This was
a real bug caught during development (see the case study).

The manager talks to the runtime through a thin `FederationRuntimeAdapter` interface, so tests can
substitute a fake adapter and exercise every branch (success, failure, disabled, untrusted, timeout,
scenarios) without a browser.

---

## 4. State isolation

Each application owns its state:

- **Workspace Hub** → `useWorkspaceStore`, persisted at `mm:workspace:data:v1`.
- **Incident Desk** → `useIncidentStore`, persisted at `mm:incidents:data:v1`.
- **Engineering Insights** → its own store/persistence.
- **Host** → settings (`mm:settings:v1`), registry (`mm:registry:v1`), events, releases.

Rules:

1. A remote never imports another remote's store.
2. Persistence keys are namespaced and versioned (`mm:<area>:v<version>`), so a schema change or a
   different application can never collide.
3. The only information that crosses an application boundary is a **small, intentionally published
   event** (e.g. `workspace.summary` with counts). The host never reads another application's store.

The **State & CSS Lab** page demonstrates this: you can mutate each application's local counter and
watch the others stay unchanged, and see the persistence namespaces listed.

> Isolation here is an _architectural_ boundary, not a JavaScript sandbox. All code runs in the same
> realm. See §7.

---

## 5. Event contracts

Cross-application communication goes through a typed, validated bus (`packages/event-contracts`).

- Events are declared as Zod schemas (`task.created`, `incident.created`, `remote.status.changed`,
  `release.selected`, `navigation.requested`, summary events, etc.).
- Remotes receive a `publishEvent` callback from the host; they cannot import the bus and bypass
  validation.
- The host validates every payload **before** delivery. A malformed message is recorded as a contract
  failure (shown in Diagnostics) and never reaches a subscriber.
- **Replay rules:** only read-only events (summaries, navigation, experiment notes) can be replayed.
  Domain-changing events (`task.created`, `incident.resolved`) cannot, because replaying them would
  duplicate their effect.

Payloads carry small identifiers, not copies of domain objects. Subscribers read current state from
the owning application rather than trusting a snapshot.

---

## 6. Routing model

- The host owns the **only** router and the top-level pathname.
- Each remote is mounted under its own namespace. The host passes the remaining path down as a prop;
  the remote renders the matching view and calls back for navigation.
- This avoids "multiple routers fighting over browser history" and keeps direct links, refresh, and
  back/forward working.
- The **Route Sandbox** page runs deterministic conflict detection over the registry: duplicate
  routes, routes outside a remote's namespace, and collisions with host routes.

---

## 7. Styling and CSS isolation

- Application styles use **CSS Modules**, so class names are locally scoped per build.
- A shared **design-tokens** package publishes CSS custom properties (`--mm-*`). It contains only
  custom properties — no resets, no element selectors — so importing it cannot restyle the host.
- Theming (dark/light) is driven by a `data-theme` attribute and persisted.

Honest limits: CSS Modules prevent accidental name collisions but do **not** isolate the runtime,
the DOM, inherited custom properties, or malicious CSS. Shadow DOM could isolate more styles but
complicates portals, tokens, and tooling, so it is documented rather than used. The State & CSS Lab
shows a scoped example and an intentionally unsafe one, contained for demonstration.

---

## 8. Security model

Module Federation executes a remote's JavaScript in the host page. That is powerful and dangerous:

- **Not a sandbox.** A remote can read the DOM, call same-origin APIs, and observe globals.
- **URL validation.** Registry entries must be http(s); `javascript:`, `file:`, and `data:` are
  rejected before the runtime sees them.
- **Trust gate.** Local demo origins are trusted by default. Any other origin is marked untrusted and
  cannot load until the user explicitly acknowledges the risk in the registry. This is a UI gate, not
  isolation.
- **Safe rendering.** User content is rendered as text, never injected as HTML. Imported registry
  documents are size-bounded and validated, and never treated as executable code.
- **No secrets, no backend.** Nothing is transmitted; there are no credentials to store.

For genuinely untrusted third-party code, the right tool is a sandboxed iframe with a narrow
postMessage protocol and a separate origin — a different architecture, deliberately out of scope.

---

## 9. Performance

- Remotes load lazily, only when needed; control-plane pages are code-split.
- Shared dependencies are singletons to avoid duplicate React/Router copies.
- Federation snapshots are cached for `useSyncExternalStore`.
- Charts are hand-rolled SVG to avoid a charting dependency.

---

## 10. Dependency audit status

`pnpm audit --audit-level high` used to report transitive `ws` advisories introduced by the
`@module-federation` **build-time** toolchain (CLI / dts plugin), not the runtime that ships to the
browser. No upstream `@module-federation` release had adopted the patched `ws` (8.23.4) at the time,
so the workspace pins `ws` to `8.23.4` through an `overrides` entry in `pnpm-workspace.yaml` — a
patch-level security fix whose only consumer is the build-time toolchain. The CI audit step remains
informational (non-blocking). This history is stated plainly rather than hidden: a green
"0 vulnerabilities" badge would be misleading without the context.

---

## 11. Testing strategy

See the README "Testing" section. In short: Vitest unit tests for pure logic (with a fake federation
adapter), and Playwright e2e tests that run against the **production build** to prove real federation,
critical journeys, and accessibility. CI runs all of it.
