# Architecture decision records

Each ADR captures one significant decision: the context that forced it, the decision, the
consequences, and the alternatives that were rejected. They are ordered by the question they answer.

| #                                        | Decision                                                                |
| ---------------------------------------- | ----------------------------------------------------------------------- |
| [0001](0001-monorepo-pnpm.md)            | Use a pnpm workspace monorepo with one host and independent remote apps |
| [0002](0002-module-federation-vite.md)   | Use `@module-federation/vite` with runtime registration                 |
| [0003](0003-isolated-remote-state.md)    | Keep remote state isolated; never share stores                          |
| [0004](0004-typed-event-bus.md)          | Communicate only through a validated typed event bus                    |
| [0005](0005-host-owned-routing.md)       | Let the host own the single router                                      |
| [0006](0006-css-modules-tokens.md)       | Style with CSS Modules plus a shared token layer                        |
| [0007](0007-localstorage-persistence.md) | Persist to versioned, namespaced LocalStorage only                      |
| [0008](0008-testing-production-build.md) | Test the production build, not just dev mode                            |
