# Case study: ModuleMesh

> An independent engineering project. This is a portfolio demonstration, not a claim of having built
> or operated a real enterprise micro-frontend platform.

## The problem

Large frontends rot when many teams ship into one bundle: releases are coupled, ownership is unclear,
and "why is this slow/broken?" has no good answer. Micro-frontends split the application into
independently built and deployed pieces composed by a host. That solves the organizational problem but
creates a new one: **the architecture becomes invisible.** Who owns which app? What is loaded right
now? Which shared versions are compatible? Why did a remote fail?

ModuleMesh is an attempt to build both halves: a working micro-frontend runtime **and** the control
plane that makes the architecture understandable.

## Constraints I set for myself

- **Frontend-only.** No backend, database, auth, or paid services. Everything runs in the browser.
- **Real federation, not a simulation.** The host must fetch actual remote manifests and chunks.
- **Honesty over impressiveness.** Simulated things (releases, analytics) are labelled; limitations
  are documented instead of hidden.
- **Maintainability.** Clear boundaries, typed contracts, and tests that prove the claims.

## The architecture

One React host, three independent Vite remotes, five shared packages, in a pnpm workspace. The host
owns routing, the registry, the federation runtime boundary, the event boundary, and the design
tokens. Remotes own their state and publish small validated events. (Full detail in
[`architecture.md`](architecture.md); reasoning in [`decisions/`](decisions/).)

## The hard parts

### 1. Making federation real, not decorative

The easiest fake is a host that "loads" a component it already has. I chose runtime registration from
a user-editable registry instead, with manifest-based entries and shared singletons for React/Router.
That forced me to handle the real failure modes: duplicate React copies, stale registrations, entry
changes, timeouts, and invalid exports. The e2e suite asserts the browser actually requests each
remote's `mf-manifest.json`, so the claim is proven, not asserted.

### 2. The `useSyncExternalStore` infinite loop

The federation manager stores snapshots in a `Map`. My first implementation returned a freshly built
object from `getSnapshot()` on every call. React compares snapshots with `Object.is`, saw a "new"
object each render, concluded the store had changed, re-rendered, and looped forever (React error
#185). The fix was to **cache** the aggregate snapshots and measurements and invalidate them only when
the manager emits a change. This is now covered by a unit test, and it is the single most instructive
bug in the project: reactive stores must return stable references.

### 3. Error reporting that actually reports

Early on, loading a disabled, untrusted, or unregistered remote silently did nothing — the error was
computed but never written to the snapshot, because a generation guard (meant to discard stale async
completions) blocked the synchronous early-fail paths. I separated the synchronous refusals from the
async completion path so every failure code reaches the UI and diagnostics. Tests now pin each code.

### 4. Isolation that is real but honestly bounded

I kept state isolated (separate stores, namespaced persistence, event-only communication) and built a
lab to demonstrate it. But I was careful not to oversell it: Module Federation runs everything in one
realm, so isolation is architectural, not a security sandbox. The docs say so plainly and point to
sandboxed iframes as the right tool for untrusted code.

### 5. Accessibility as a real gate

I added axe-core scans to the e2e suite and let them fail. The first run flagged ~42 contrast
violations (the "faint" text token was below 4.5:1) and a label-in-name issue on the brand link. I
fixed the actual tokens and markup rather than suppressing the warnings, and the suite is green.

## What I would do differently / next

- Add a sandboxed-iframe demonstration for untrusted remotes.
- Wire the release manager to a (mock) deployment API so it is not a pure simulation.
- Add bundle analysis and a Lighthouse budget to CI.
- Consider Shadow DOM for a stronger CSS isolation demo, with the trade-offs documented.

## What this project demonstrates

React 19 + TypeScript at scale, Vite, **real Module Federation**, monorepo organization, runtime
remote loading with error/recovery handling, state isolation, typed event contracts, routing
boundaries, CSS isolation, accessibility, security awareness, performance care, a testing strategy
that validates production behaviour, and technical documentation that explains decisions and
limitations honestly.
