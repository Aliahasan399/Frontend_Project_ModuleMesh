# 0004 — Communicate only through a validated typed event bus

- **Status:** accepted
- **Date:** 2026-12-31

## Context

Applications need to react to each other without importing one another. Untyped `window` events or
direct calls would be fragile and would hide contract violations.

## Decision

Define every cross-application message as a Zod schema in `packages/event-contracts`. The host owns
the single `EventBus` instance and validates each payload **before** delivery. Remotes receive a
`publishEvent` callback and cannot bypass validation. Replay is restricted to read-only events.

## Consequences

- Positive: contract violations are caught at the boundary and surfaced in diagnostics; the event
  history is inspectable; there is a clear, documented communication channel.
- Negative: adding a message requires updating the schema; some flexibility is intentionally lost.
- Neutral: payloads carry identifiers, not domain snapshots.

## Alternatives considered

- **`window.CustomEvent`** — no type safety, no validation, easy to leak contracts.
- **Direct function calls between remotes** — couples applications and defeats isolation.
- **A message queue / backend** — out of scope for a frontend-only project.
