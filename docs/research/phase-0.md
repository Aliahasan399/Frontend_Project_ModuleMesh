# Phase 0 — Research, constraints, and acceptance criteria

## Environment verified

- Windows, requested path `F:\FrontendProject(ModuleMesh)` was absent before initialization.
- Node v26.5.0; pnpm 11.9.0; Git 2.56.1; GitHub CLI 2.106.1.
- GitHub CLI authenticated as Aliahasan399 with repo and workflow scopes. No token is stored in this repository.
- Chrome and Edge are installed. ego-browser is installed; its skill guide was loaded.
- Existing projects on F: were not modified. The repository is local first; owner authorized a commit per completed phase and pushing the new repository.

## Sources consulted

- Module Federation Vite integration: https://module-federation.io/integrations/build-tool/vite.html
- Runtime API: https://module-federation.io/guide/runtime/runtime-api
- Official plugin registry metadata: https://registry.npmjs.org/@module-federation/vite/latest
- Official runtime registry metadata: https://registry.npmjs.org/@module-federation/enhanced/latest

The documentation says Vite 5–8 are supported. `type: 'module'` must be explicit for Vite remotes. `manifest: true` emits `mf-manifest.json` and `mf-stats.json`. Runtime `registerRemotes(..., { force: true })` replaces registrations and clears module cache; it is only used deliberately. `createInstance` provides a separate Module Federation instance. These sources and installed type declarations, not tutorial examples, govern the integration.

## Decisions

- pnpm workspaces, one host and three independent Vite remote builds. No backend, database, container, or paid service.
- Vite 8.4.6 with plugin-react 6.4, React 19.3, TypeScript 6.0.3. TypeScript 6 rather than 7 keeps compatibility with the selected typescript-eslint range.
- Vite plugin 1.26.3 and enhanced runtime 2.9.7 are version-matched through the official plugin dependency family. The host imports the runtime directly so dynamic registration is not hidden in generated configuration.
- React and React DOM are shared singletons; router is shared because components consume a single router context. Remote business stores remain separate and their Zustand packages are not shared.
- Relative assets, explicit production base URLs, and preview servers on distinct ports. Production verification loads the built artifacts, not source modules.
- Semantic tokens and CSS Modules. Cross-remote data travels only through validated events, never direct imports.
- LocalStorage versioned payloads, Zod validation, deterministic data. No telemetry is presented as real company data.
- Any URL is untrusted executable code. Same-origin demo remotes are allowlisted; manual external entries require explicit acknowledgement. No security sandbox claim.

## Risk register and mitigations

| Risk                                        | Mitigation                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------- |
| Production-only asset path failure          | Serve built artifacts, test production host and remotes together                 |
| Duplicate React/router instances            | Singleton shared dependencies; verify a single live context and count            |
| Out-of-order or duplicate requests          | Deduplicate in-flight requests, use request IDs and ignore stale completions     |
| Re-registering cached modules               | Explicit force on deliberate reload, clear status and invalidate only the target |
| One remote crashes the shell                | Error boundary around each remote outlet and module view                         |
| Unclean remote CSS                          | CSS Modules and root namespaces; global styles limited to tokens                 |
| Invalid imported registry                   | Zod schema and bounded size; no executable content in imported JSON              |
| Detached module still writes to a store     | Unmount removes subscriptions and timers; stores are not destroyed               |
| Synthetic dashboards mistaken for telemetry | Persistent visible labels and separate source documentation                      |
| CI browser availability                     | Use installed browser where possible, install Chromium explicitly in CI          |

## Acceptance criteria

Real production host loads all three exposed applications, each standalone; isolated CRUD persists; every controlplane page acts on real registry/runtime/diagnostic data; simulated failures are clearly marked; unit, integration, browser, accessibility, type, lint, and build checks pass. Screenshots are captured from the actual app. No release simulation claims deployment.

## Roadmap

1. Workspace, tokens, contracts, host shell.
2. Production federation proof and runtime manager.
3. Workspace, Incidents, Insights.
4. Control center.
5. Failure, isolation, routing, and persistence testing.
6. Design, performance, and accessibility polish.
7. CI, security checks, quality gates.
8. Evidence-backed documentation and final report.
