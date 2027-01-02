# 0002 — `@module-federation/vite` with runtime registration

- **Status:** accepted
- **Date:** 2026-12-31

## Context

The host must load remotes at runtime so users can register, disable, or re-point applications
without rebuilding the host. We also want manifest-based entries and correct shared-dependency
negotiation for a Vite build.

## Decision

Use **`@module-federation/vite`** (with the matching `@module-federation/enhanced` runtime). Each
remote is configured with `manifest: true` and exposes its app component. The host declares **no**
static remotes; it registers them at runtime from the registry via
`runtime.registerRemotes([{ name, entry, type: 'module' }])` and loads them with
`runtime.loadRemote('name/Module')`.

Shared singletons: React, React DOM, React Router. Everything else is left unshared.

## Consequences

- Positive: true runtime federation; the registry is the source of truth; the e2e suite can assert
  real manifest/chunk requests.
- Negative: the runtime is async and has subtle failure modes (duplicate React, stale registrations,
  entry changes), which the `FederationManager` must handle explicitly.
- Neutral: `force` re-registration is only used when the entry actually changes.

## Alternatives considered

- **Build-time static remotes** — simpler, but removes the dynamic registry and the "independent
  deployability" story.
- **iframe-based micro-frontends** — stronger isolation, but a different product; Module Federation
  is the subject of this project.
- **Manual script injection** — reinvents federation without shared-dependency negotiation.
