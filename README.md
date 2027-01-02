# ModuleMesh

**One platform. Independent applications. Zero architectural chaos.**

ModuleMesh is a frontend-only micro-frontend control plane. A React host discovers and loads
independently built applications through **real Module Federation**, then gives engineering teams
the tooling to understand that architecture: a live registry, a runtime playground, dependency
compatibility analysis, a typed event bus, state/CSS isolation labs, routing boundaries, release
management, and diagnostics.

It is a portfolio/engineering-demo project, not a production service. Everything runs in the
browser with no backend, database, or auth.

![Overview](docs/screenshots/01-overview.png)

---

## Why this exists

Large frontends become hard to maintain when many teams ship into one bundle. ModuleMesh
demonstrates the alternative — independently built, independently deployable applications that a
host shell composes at runtime — **and** the control plane that makes that architecture legible:
who owns what, what is loaded, which shared versions are compatible, and why a remote failed.

The architecture is the point. The control center is the interface that makes it understandable.

---

## What it demonstrates

- **Real Module Federation** — the host fetches each remote's `mf-manifest.json` and chunks at
  runtime. Not a simulated component swap. The e2e suite asserts the browser actually requests the
  remote manifests from their own origins.
- **One host, three independent remotes** — Workspace Hub, Incident Desk, and Engineering Insights
  are separate Vite builds that also run standalone on their own ports.
- **Runtime registration & loading** — remotes are registered from a user-editable registry, with
  loading/error/timeout/retry/recovery states and a playground for failure scenarios.
- **State isolation** — each remote owns its Zustand store and a namespaced persistence key. Only
  small, validated events cross application boundaries.
- **Typed event bus** — a Zod-validated message bus; malformed payloads are rejected at the
  boundary and surfaced in diagnostics.
- **CSS isolation** — CSS Modules plus a shared design-token layer; the isolation lab demonstrates
  scoped vs. unscoped styling and its limits.
- **Engineering tooling** — architecture map, dependency inspector, route sandbox, release manager,
  diagnostics with a rules-based troubleshooting assistant, and built-in documentation.

![Workspace Hub remote loaded through federation](docs/screenshots/11-workspace-hub-remote.png)

---

## Architecture at a glance

```
┌─────────────────────────────────────────────────────────────────────┐
│  Host shell (apps/host)  —  React 19 + Vite 8 + React Router        │
│                                                                     │
│  • Application Registry (LocalStorage, Zod-validated)               │
│  • FederationManager  ──▶  @module-federation/enhanced/runtime      │
│  • Single BrowserRouter (host owns top-level paths)                 │
│  • Typed EventBus (Zod-validated, host-owned boundary)              │
│  • Design tokens (shared CSS custom properties)                     │
└──────────────┬──────────────────┬──────────────────┬────────────────┘
               │ loads            │ loads            │ loads
        ┌──────▼──────┐    ┌──────▼──────┐    ┌──────▼──────┐
        │ remote_     │    │ remote_     │    │ remote_     │
        │ workspace   │    │ incidents   │    │ insights    │
        │ :5001       │    │ :5002       │    │ :5003       │
        └─────────────┘    └─────────────┘    └─────────────┘
        own Zustand store · own persistence namespace · publishes events
```

Full detail, diagrams, and the reasoning behind each choice live in
[`docs/architecture.md`](docs/architecture.md) and the
[architecture decision records](docs/decisions/).

---

## Tech stack

| Concern         | Choice                                                                     |
| --------------- | -------------------------------------------------------------------------- |
| UI              | React 19.3, TypeScript 6.0 (strict), Vite 8                                |
| Routing         | React Router 7 (host-owned single router)                                  |
| Federation      | `@module-federation/vite` 1.26 + `@module-federation/enhanced` 2.9 runtime |
| State           | Zustand 5 (per-application, isolated)                                      |
| Validation      | Zod 4 (registry, events, persistence)                                      |
| Styling         | CSS Modules + a shared design-token package                                |
| Icons / fonts   | lucide-react, Fontsource variable fonts                                    |
| Unit tests      | Vitest 5                                                                   |
| E2E tests       | Playwright 1.66 (against the production build)                             |
| Lint / format   | ESLint 9 (typescript-eslint, react-hooks, jsx-a11y), Prettier 3            |
| Package manager | pnpm workspaces                                                            |

Versions are pinned in each `package.json`; the lockfile is committed for reproducibility.

---

## Workspace structure

```
modulemesh/
├── apps/
│   ├── host/                  # shell + engineering control center (port 5000)
│   ├── remote-workspace/      # Workspace Hub (port 5001)
│   ├── remote-incidents/      # Incident Desk (port 5002)
│   └── remote-insights/       # Engineering Insights (port 5003)
├── packages/
│   ├── contracts/             # domain types, registry schemas, dependency + route rules
│   ├── event-contracts/       # typed event schemas + the validated EventBus
│   ├── federation-utils/      # FederationManager + runtime adapter + origin checks
│   ├── design-tokens/         # shared CSS custom properties
│   └── test-utils/            # shared test helpers
├── docs/                      # architecture, ADRs, case study, research, screenshots
├── scripts/                   # preview server, screenshot capture
├── tests/e2e/                 # Playwright suites
└── .github/workflows/         # CI
```

---

## Getting started

Requires **Node 20.19+** (or 22.12+) and **pnpm 11**.

```bash
pnpm install          # install all workspace dependencies
pnpm dev              # host only, on http://localhost:5000 (dev mode)
pnpm dev:remotes      # all three remotes, standalone, on 5001-5003
pnpm dev:all          # build packages, then run host + remotes together
```

> **Note on dev mode:** `pnpm dev` runs the host against the dev servers. To see real Module
> Federation with built artifacts (what the e2e tests use), build and preview instead — see below.

### Production build & preview

```bash
pnpm build            # builds packages, then host + all remotes
pnpm preview          # serves the built dist on 5000-5003 (scripts/preview.mjs)
```

Open `http://localhost:5000`. The remotes load through Module Federation from the built manifests.

### Scripts

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `pnpm dev`          | Host dev server                                    |
| `pnpm dev:remotes`  | All three remotes, standalone                      |
| `pnpm build`        | Build packages + all apps                          |
| `pnpm preview`      | Serve production builds on 5000-5003               |
| `pnpm typecheck`    | Typecheck every workspace package                  |
| `pnpm lint`         | ESLint across the repo                             |
| `pnpm format:check` | Prettier check                                     |
| `pnpm test`         | Vitest unit tests                                  |
| `pnpm test:e2e`     | Playwright e2e (starts the preview servers itself) |
| `pnpm screenshots`  | Capture documentation screenshots into `docs/`     |
| `pnpm audit`        | Dependency audit                                   |

---

## Testing

The project is tested at three levels, and the e2e suite deliberately runs against the **production
build**, because a successful dev server is not proof that federation works.

- **Unit (Vitest)** — registry schemas, dependency-compatibility rules, route-conflict detection,
  the event bus (validation, replay rules), origin/trust checks, and the `FederationManager`
  (success, failure, disabled, untrusted, timeout, and simulated scenarios) using a fake runtime
  adapter. `pnpm test`
- **End-to-end (Playwright)** — against `pnpm preview`:
  - the host boots and every control-plane page renders with no console errors;
  - each remote loads through **real Module Federation** (asserting the manifest request);
  - critical journeys: create a task (and confirm it persists after reload), create an incident,
    change the theme and confirm persistence;
  - accessibility scans (axe-core) on the key pages, failing on critical/serious violations.
    `pnpm test:e2e`

CI runs typecheck, lint, format check, unit tests, the production build, and the e2e suite on every
push and pull request (`.github/workflows/ci.yml`).

---

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — system design, federation lifecycle, state
  isolation, event contracts, routing, CSS isolation, security model, performance.
- [`docs/decisions/`](docs/decisions/) — architecture decision records (ADRs).
- [`docs/case-study.md`](docs/case-study.md) — the engineering narrative: problem, constraints,
  decisions, trade-offs, and what was hard.
- [`docs/interview-preparation.md`](docs/interview-preparation.md) — a walkthrough for explaining
  the project (private learning notes).
- [`docs/research/`](docs/research/) — Phase 0 research and the verified federation runtime API.

---

## Security model & limitations (read this)

Module Federation loads a remote's JavaScript **into the host page**. It is not a sandbox: a remote
runs with the same privileges as the host and can read the DOM, use same-origin APIs, and observe
global state. Concretely:

- **Remote code is executable code.** The registry validates entry URLs (http/https only) and marks
  non-local origins as untrusted until explicitly acknowledged, but acknowledgement is a UI gate,
  not isolation. Only load remotes you own or have reviewed.
- **CORS is not security.** Allowing a cross-origin fetch does not make the remote safe.
- **State isolation is architectural, not a JavaScript boundary.** Separate stores and namespaced
  storage prevent accidental coupling, but malicious code in the same realm could still reach globals.
  A genuinely untrusted application would need a sandboxed iframe with a narrow postMessage protocol —
  a different architecture, deliberately out of scope here.
- **No backend, no auth, no secrets.** Everything is LocalStorage in your browser. Nothing is sent
  anywhere. Do not store sensitive data.
- **Release management is a simulation.** The Release Manager changes local configuration only; it
  does not build, publish, deploy, or roll back anything on a server.
- **Insights data is synthetic.** Engineering Insights uses a deterministic generated dataset,
  clearly labelled, not real telemetry.
- **Dependency audit.** `pnpm audit --audit-level high` used to report transitive `ws` advisories
  pulled in by the `@module-federation` build-time toolchain (not the runtime). No upstream release
  had picked up the patched `ws` yet, so the workspace pins `ws@8.23.4` via an `overrides` entry in
  `pnpm-workspace.yaml` — a patch-level security fix whose only consumer is that build-time
  toolchain. The CI audit step stays informational. See `docs/architecture.md`.

---

## Performance considerations

- Remotes are lazy-loaded only when their route (or the playground) requests them; the host shell
  and control-plane pages are code-split and load on demand.
- Shared dependencies (React, React DOM, React Router) are singletons to avoid loading a second copy.
- The federation manager caches snapshots so `useSyncExternalStore` does not re-render on every read.
- Charts are hand-rolled SVG rather than a charting library to keep the bundle small.
- A production Lighthouse/bundle pass is a reasonable next step; the build outputs are modest and
  the heaviest chunks are the shared React/Router runtime.

---

## Known limitations

- Single-user, browser-local; no multi-user sync or persistence across devices.
- The three remotes are demo applications with seeded data, not production products.
- No SSR; the host is a client-rendered SPA (the preview server provides SPA fallback).
- Accessibility is verified for critical/serious violations on the main pages; it is not a full
  WCAG audit of every interactive state.

## Possible future improvements

- Sandboxed-iframe demonstration for untrusted remotes with a postMessage contract.
- A real (mock) deployment backend to make the release manager non-simulated.
- Bundle analysis and a Lighthouse CI budget.
- More remotes and a cross-remote "command palette" that federates deeper.

---

## License

Private portfolio project. No license is granted; see the repository owner.
