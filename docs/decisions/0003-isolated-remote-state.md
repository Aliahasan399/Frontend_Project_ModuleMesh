# 0003 — Keep remote state isolated; never share stores

- **Status:** accepted
- **Date:** 2026-12-31

## Context

Micro-frontends fail in practice when applications secretly share mutable state. We want each remote
to own its data so teams can change it without coordinating with the host or other remotes.

## Decision

Every application owns its own Zustand store and its own namespaced persistence key. Stores are
**not** shared through Module Federation. The only cross-application information is a small,
intentionally published event (counts/identifiers), validated by the host.

## Consequences

- Positive: no hidden coupling; a remote can be developed, tested, and deployed alone; the State &
  CSS Lab can demonstrate isolation concretely.
- Negative: data that genuinely needs to be shared must be modelled as events, which is more
  deliberate (and sometimes more work).
- Neutral: this is an architectural boundary, not a JavaScript sandbox (see ADR and architecture doc).

## Alternatives considered

- **A shared global store** — convenient, but recreates the monolithic-bundle coupling micro-frontends
  are meant to remove.
- **Shared federation store** — same problem, plus versioning headaches.
