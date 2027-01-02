# 0008 — Test the production build, not just dev mode

- **Status:** accepted
- **Date:** 2026-12-31

## Context

A micro-frontend app can work in `vite dev` and still be broken in production: dev serves unbundled
modules, different shared-dependency behaviour, and no real manifests. "It works locally" is not
proof that federation works.

## Decision

The Playwright e2e suite runs against the **production build**: `pnpm build` produces real dist
output, `scripts/preview.mjs` serves the host and remotes on 5000-5003, and the tests assert that the
browser actually fetches each remote's `mf-manifest.json` and chunks. Unit logic is covered by Vitest
with a fake federation adapter.

## Consequences

- Positive: the e2e suite proves real Module Federation, real shared-dependency negotiation, and real
  persistence; it catches the class of bug that dev mode hides.
- Negative: e2e is slower and needs a build step + browsers in CI.
- Neutral: CI runs typecheck, lint, format check, unit tests, build, and e2e on every push/PR.

## Alternatives considered

- **Testing only in dev mode** — fast but does not validate the production federation path.
- **No e2e** — leaves the core architectural claim unproven.
