# Contributing

Thanks for your interest in ModuleMesh. This is a portfolio/engineering-demo project, but the same
discipline applies: keep the architecture honest, keep the tests green, and document decisions.

## Ground rules

- **Frontend-only.** No backend, database, auth, or paid services.
- **Real federation.** Do not replace Module Federation with a simulated component swap.
- **Honesty.** Label simulated features; document limitations instead of hiding them.
- **Prove it.** If you add a capability, add a test that demonstrates it. E2E claims must run against
  the production build.

## Getting set up

```bash
pnpm install
pnpm dev            # host
pnpm dev:remotes    # the three remotes, standalone
```

Useful commands are listed in the README ("Scripts"). The important ones for a change:

```bash
pnpm typecheck      # every workspace package
pnpm lint
pnpm format:check
pnpm test           # unit tests
pnpm build          # packages + apps
pnpm test:e2e       # Playwright against the production build
```

CI runs all of the above on every push and pull request.

## Where things live

- Host shell and control center: `apps/host`
- Remote applications: `apps/remote-workspace`, `apps/remote-incidents`, `apps/remote-insights`
- Shared types/schemas/rules: `packages/contracts`
- Event contracts and the bus: `packages/event-contracts`
- Federation runtime boundary: `packages/federation-utils`
- Design tokens: `packages/design-tokens`
- E2E tests: `tests/e2e`
- Docs and decisions: `docs/`

## Conventions

- **TypeScript strict.** No `any` without a comment explaining why.
- **Contracts over convention.** Cross-application data goes through Zod-validated events; registry
  changes go through the schema in `packages/contracts`.
- **Isolation.** Never import another remote's store. Persist under a versioned `mm:<area>:v<version>`
  key.
- **Accessibility.** New interactive UI needs labels, keyboard support, and sensible focus management.
  The axe e2e scan is the bar; do not suppress real violations.
- **Comments explain _why_,** not _what_. Reserve them for non-obvious decisions.

## Adding a remote

1. Create `apps/remote-<name>` with its own `package.json`, `vite.config.ts` (federation plugin,
   `manifest: true`, an exposed component, shared React/Router singletons) and `index.html`.
2. Add it to `pnpm-workspace.yaml` (already covered by `apps/*`).
3. Register a seed entry in `packages/contracts/src/seed.ts` if it should ship by default.
4. Add a route in the host and a navigation entry.
5. Add e2e coverage that it loads through federation.

## Adding an event

1. Add the Zod schema to `packages/event-contracts`.
2. Decide replay safety (read-only events only).
3. Publish from the owning application through the host-provided callback.
4. Surface it in the Event Bus / Diagnostics UI if it should be observable.

## Pull requests

- Keep changes focused; one concern per PR.
- Run the full local check set before opening a PR.
- Describe the _why_ in the PR description, and link any decision record you added or changed.
- If you change architecture, add or update an ADR in `docs/decisions/`.

## Commit style

Use concise, imperative subject lines (e.g. `feat: ...`, `fix: ...`, `test: ...`, `docs: ...`). The
history of this repo is meant to read as a sequence of verified steps.
