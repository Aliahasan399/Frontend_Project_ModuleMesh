# 0007 — Persist to versioned, namespaced LocalStorage only

- **Status:** accepted
- **Date:** 2026-12-31

## Context

The project is frontend-only: no backend, database, or auth is allowed. User changes (registry edits,
tasks, incidents, theme, release selections) still need to survive a reload.

## Decision

Persist everything to **LocalStorage** under versioned, namespaced keys (`mm:<area>:v<version>`),
wrapped in Zod-validated read/write helpers with a deterministic fallback and an explicit demo reset.
Each application uses its own namespace.

## Consequences

- Positive: no server required; data survives reloads; schemas are versioned so changes are safe;
  namespaces prevent collisions between host and remotes.
- Negative: data is browser-local (no cross-device sync); LocalStorage has size limits and can be
  disabled, so every access is guarded.
- Neutral: nothing sensitive is stored; there are no credentials.

## Alternatives considered

- **IndexedDB** — more capable, but unnecessary for these small datasets and adds complexity.
- **A mock backend** — violates the frontend-only constraint.
- **In-memory only** — loses user changes on reload, which the brief requires to persist.
