# Interview preparation

A guide to explaining ModuleMesh in an interview: the story, the architecture, the hard problems, and
the questions you should expect. Be honest about what is a demonstration versus a production system.

## The 60-second summary

"ModuleMesh is a frontend-only micro-frontend control plane. A React host loads independently built
applications through real Module Federation at runtime, and provides engineering tooling to understand
that architecture — a live registry, a runtime playground, dependency compatibility analysis, a typed
event bus, isolation labs, and diagnostics. The interesting part isn't 'it uses micro-frontends'; it's
the control plane that makes the architecture legible, and proving federation actually works with
tests against the production build."

## The architecture in one breath

"One host, three independent remotes, five shared packages in a pnpm workspace. The host owns routing,
the registry, the federation runtime boundary, the event boundary, and design tokens. Remotes own their
state and only communicate through small validated events. Shared dependencies — React, React DOM,
React Router — are singletons; everything else is isolated."

## Problems worth walking through

### The `useSyncExternalStore` infinite loop

- **Symptom:** React error #185, infinite render loop.
- **Cause:** `getSnapshot()` returned a new object every call; React compares with `Object.is`, thought
  the store changed, re-rendered, looped.
- **Fix:** cache aggregate snapshots/measurements, invalidate only on change.
- **Lesson:** reactive stores must return stable references. Now unit-tested.

### Errors that didn't report

- **Symptom:** loading a disabled/untrusted/unregistered remote did nothing.
- **Cause:** a generation guard (for discarding stale async completions) blocked the synchronous
  early-fail paths, so the error never reached the snapshot.
- **Fix:** separate synchronous refusals from async completion handling; every error code now reaches
  the UI and diagnostics.
- **Lesson:** guards designed for one race condition can silently swallow another path.

### Proving federation is real

- The e2e suite runs against the **production build** and asserts the browser fetches each remote's
  `mf-manifest.json` and chunks. Dev mode would not prove this.

### Isolation, honestly

- State isolation is architectural (separate stores, namespaced persistence, event-only comms), not a
  JavaScript sandbox. Say this clearly; it shows security awareness.

## Questions you should expect (and answers)

**"Why Module Federation instead of iframes or a monorepo with lazy chunks?"**
Federation gives shared-dependency negotiation and runtime composition without iframe boundaries.
Lazy chunks in one app don't give independent deployability or team ownership. Iframes give stronger
isolation but a different product; I mention them as the right tool for untrusted code.

**"How do you avoid loading React twice?"**
Share React/React DOM/React Router as singletons; the runtime negotiates one instance. The dependency
inspector surfaces any declared-version mismatches.

**"How do remotes communicate?"**
Only through a Zod-validated typed event bus owned by the host. Remotes get a `publishEvent` callback
and can't bypass validation. Malformed payloads are rejected and surfaced in diagnostics.

**"How is state isolated?"**
Each remote owns its Zustand store and a namespaced LocalStorage key. Only small published events cross
boundaries. It's an architectural boundary, not a sandbox.

**"How do you handle a remote failing to load?"**
Typed error codes (disabled, untrusted, invalid config, missing module, invalid export, timeout), a
retry path, and an error boundary so one remote can't take down the host. The playground simulates each
scenario.

**"How do you test this?"**
Vitest unit tests for pure logic with a fake federation adapter; Playwright e2e against the production
build for federation, journeys, and accessibility. CI runs it all.

**"What's the weakest part?"**
Be honest: it's browser-local and single-user; the release manager is a simulation; insights data is
synthetic; federation isn't a security sandbox. Naming limits is a strength, not a weakness.

## Things to be careful not to claim

- Don't claim real production experience with this; it's an independent demonstration.
- Don't claim the release manager deploys anything.
- Don't claim full WCAG compliance; say "no critical/serious violations on the main pages."
- Don't claim Module Federation isolates untrusted code.

## Demo script (if asked to show it)

1. `pnpm build && pnpm preview`, open `http://localhost:5000`.
2. Overview → point at registry counts, dependency health, recent events.
3. Architecture Map → show the live graph from the registry.
4. Runtime Playground → load a remote, then trigger a failure scenario and show recovery.
5. Open `/workspace` → show a real federated remote; create a task; reload to show persistence.
6. Event Bus → publish an event, show it in history.
7. Diagnostics → show the rules-based assistant.
