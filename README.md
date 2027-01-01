# ModuleMesh — Foundation and runtime

One host. Independent applications. A control plane that shows what is actually happening.

ModuleMesh is a frontend-only micro-frontend workbench. A React host discovers independently built applications through Module Federation and provides engineering tools for inspecting their runtime, dependencies, communication, and release configuration. Three real remotes — Workspace, Incidents, and Insights — also run on their own.

## Current state

Phase 0 and Phase 1 are complete. The workspace, design system, contracts, and host foundation are in place. Remote loading is implemented in Phase 2; see `docs/research/phase-0.md` for the verified integration approach.

## Stack

React 19, strict TypeScript 6.0, Vite 8, `@module-federation/vite` 1.26 with the matching `@module-federation/enhanced` 2.9 runtime, React Router 7, Zustand 5, CSS Modules, Lucide, Zod, and semver. Tests use Vitest, Testing Library, and Playwright. Tooling is pinned in the lockfile.

## Install and develop

Requires Node.js 20.19+ or 22.12+ and pnpm. This project was verified on Node 26.5 and pnpm 11.9.

```bash
pnpm install
pnpm dev                 # host: http://localhost:5000
pnpm dev:remotes         # three independently served remotes
pnpm dev:workspace       # or start one remote on its own
```

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build               # all four independent build outputs
pnpm preview             # production artifacts on ports 5000, 5001, 5002, 5003
pnpm test:e2e            # requires the production preview servers
```

The production entry points are `http://localhost:5000/mf-manifest.json`, followed by `/mf-manifest.json` on ports 5001–5003 for Workspace, Incidents, and Insights respectively. Ports and public URLs are environment-based configuration, not compiled-in hostnames. The deployment model and failure recovery are documented in `docs/architecture.md`.

## Workspace

```text
apps/host             shell and engineering control center
apps/remote-workspace project and task workflows
apps/remote-incidents failure investigation workflows
apps/remote-insights  synthetic analytics and CSV export
packages/contracts    registry schemas, events, dependency rules
packages/design-tokens shared CSS custom properties
packages/test-utils   test setup and fixture helpers
docs/                 research, decisions, architecture, private interview notes
```

`packages/federation-utils` contains the real runtime boundary, rather than tying it to page components. It keeps registration, loading, status, and failure history in one place. Remote bundles share only React, React DOM, and the router runtime: those libraries rely on a single runtime instance and shared context. Remote code is executable code in the host's origin, not a security sandbox.

## Persistence and demo data

Settings, registry edits, tasks, incidents, and release configuration are stored in namespaced browser storage. Reset restores the deterministic sample environment. Analytics and release timelines are labeled synthetic. A release or rollback action changes local configuration only; it does not deploy anything.

## Documentation

- [Phase 0 research and risk register](docs/research/phase-0.md)
- [Architecture](docs/architecture.md)
- [Decision records](docs/decisions/)
- [Portfolio case study](docs/case-study.md) (final evidence added after verification)
- Private local learning notes: `docs/interview-preparation.md` (ignored by Git)
