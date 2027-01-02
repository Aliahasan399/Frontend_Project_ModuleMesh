# 0006 — Style with CSS Modules plus a shared token layer

- **Status:** accepted
- **Date:** 2026-12-31

## Context

Remotes and the host share a page, so global CSS from one can stomp on another. We need scoping plus
a consistent theme without a CSS-in-JS runtime.

## Decision

Application styles use **CSS Modules** (locally scoped class names per build). A shared
**design-tokens** package publishes CSS custom properties (`--mm-*`) and contains **only** custom
properties — no resets or element selectors — so importing it cannot restyle the host. Theming is a
`data-theme` attribute.

## Consequences

- Positive: no accidental class collisions; a single token source keeps host and remotes visually
  consistent; zero runtime styling cost.
- Negative: CSS Modules do not isolate the runtime, DOM, inherited custom properties, or malicious
  CSS — this is documented honestly rather than claimed as full isolation.
- Neutral: Shadow DOM was considered and rejected (portal/token/tooling complexity) and documented.

## Alternatives considered

- **Global stylesheets** — collision risk across remotes.
- **CSS-in-JS** — runtime cost and a larger bundle for little benefit here.
- **Shadow DOM** — stronger style isolation but awkward with portals, tokens, and debugging.
