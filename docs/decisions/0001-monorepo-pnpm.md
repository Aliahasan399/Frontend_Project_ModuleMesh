# 0001 — pnpm workspace monorepo with independent apps

- **Status:** accepted
- **Date:** 2026-12-31

## Context

The project must demonstrate micro-frontends: independently built, independently deployable
applications composed by a host. That requires a way to keep separate build outputs, shared code, and
shared tooling without duplicating configuration.

## Decision

Use a **pnpm workspace monorepo**. Each application (`apps/host`, `apps/remote-*`) is a separate Vite
project with its own build output. Shared logic lives in `packages/*` and is consumed via
`workspace:*` dependencies.

## Consequences

- Positive: each remote produces an isolated bundle and manifest; shared types/rules live in one
  place; a single `pnpm install` and a topological `pnpm -r build` keep everything consistent.
- Negative: more moving parts than a single app; packages must be built before apps that consume
  their `dist`.
- Neutral: scripts use `pnpm -r` / explicit package filters to stay shell-safe.

## Alternatives considered

- **Single repo, single app with lazy chunks** — simpler, but it is not micro-frontends; there is no
  independent deployability or separate team ownership.
- **Turborepo/Nx** — powerful caching, but heavy for a portfolio demo; pnpm workspaces are enough.
