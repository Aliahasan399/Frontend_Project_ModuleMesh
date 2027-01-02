# 0005 — Let the host own the single router

- **Status:** accepted
- **Date:** 2026-12-31

## Context

If each remote created its own router, they would fight over browser history, and direct links or
refreshes would break. The host needs one source of truth for the URL.

## Decision

The host owns the only `BrowserRouter` and the top-level pathname. Each remote is mounted under its
own namespace; the host passes the remaining path down as a prop, and the remote calls back for
navigation. Remotes never instantiate a router.

## Consequences

- Positive: direct navigation, refresh, and back/forward work consistently; the Route Sandbox can run
  deterministic conflict detection over the registry.
- Negative: remotes are slightly less "self-contained" for routing, which is the right trade for a
  composed platform.
- Neutral: navigation is a prop, so standalone remotes can supply their own implementation.

## Alternatives considered

- **Each remote with its own router** — history conflicts and broken deep links.
- **Hash-based routing** — works around history but is a worse UX and still needs coordination.
