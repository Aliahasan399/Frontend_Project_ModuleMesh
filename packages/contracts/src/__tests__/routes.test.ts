import { describe, expect, it } from 'vitest';
import {
  detectRouteConflicts,
  extractNamespace,
  namespaceOfRemote,
  routeOwnership,
} from '../routes';
import type { RemoteConfig } from '../registry';

function remote(overrides: Partial<RemoteConfig> = {}): RemoteConfig {
  return {
    id: 'workspace',
    name: 'remote_workspace',
    displayName: 'Workspace Hub',
    description: '',
    entry: 'http://localhost:5001/mf-manifest.json',
    version: '1.4.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./WorkspaceApp'],
    dependencies: {},
    routes: [],
    owner: 'Team',
    buildTool: 'Vite 8',
    sharedDependencies: {},
    bundleSizeKb: 0,
    buildDurationMs: 0,
    lastBuiltAt: '2026-12-29T14:20:00.000Z',
    trusted: true,
    ...overrides,
  };
}

describe('extractNamespace', () => {
  it('returns the root namespace for the root path', () => {
    expect(extractNamespace('/')).toBe('/');
    expect(extractNamespace('')).toBe('/');
  });

  it('returns the first path segment for a nested path', () => {
    expect(extractNamespace('/workspace/board')).toBe('/workspace');
  });

  it('ignores trailing slashes', () => {
    expect(extractNamespace('/workspace/')).toBe('/workspace');
  });
});

describe('namespaceOfRemote', () => {
  it('derives the namespace from the first non-root route', () => {
    expect(namespaceOfRemote(remote({ routes: ['/incidents', '/incidents/runbooks'] }))).toBe(
      '/incidents',
    );
  });

  it('returns root when the remote only declares the root route', () => {
    expect(namespaceOfRemote(remote({ routes: ['/'] }))).toBe('/');
  });
});

describe('detectRouteConflicts', () => {
  it('reports no conflicts for well-separated namespaces', () => {
    const conflicts = detectRouteConflicts([
      remote({ id: 'a', displayName: 'A', routes: ['/a', '/a/b'] }),
      remote({ id: 'b', displayName: 'B', routes: ['/b', '/b/c'] }),
    ]);
    expect(conflicts).toEqual([]);
  });

  it('ignores disabled remotes', () => {
    const conflicts = detectRouteConflicts([
      remote({ id: 'a', displayName: 'A', routes: ['/shared'] }),
      remote({ id: 'b', displayName: 'B', enabled: false, routes: ['/shared'] }),
    ]);
    expect(conflicts).toEqual([]);
  });

  it('flags duplicate routes claimed by two enabled remotes', () => {
    const conflicts = detectRouteConflicts([
      remote({ id: 'a', displayName: 'A', routes: ['/dup'] }),
      remote({ id: 'b', displayName: 'B', routes: ['/dup'] }),
    ]);
    const duplicate = conflicts.find((conflict) => conflict.kind === 'duplicate-route');
    expect(duplicate?.owners).toEqual(['A', 'B']);
    expect(duplicate?.severity).toBe('error');
  });

  it('flags a route outside the remote namespace as a mismatch', () => {
    const conflicts = detectRouteConflicts([
      remote({ id: 'a', displayName: 'A', routes: ['/a', '/other'] }),
    ]);
    const mismatch = conflicts.find(
      (conflict) => conflict.kind === 'namespace-mismatch' && conflict.path === '/other',
    );
    expect(mismatch?.severity).toBe('warning');
  });

  it('flags a non-absolute route as invalid', () => {
    const conflicts = detectRouteConflicts([
      remote({ id: 'a', displayName: 'A', routes: ['workspace'] }),
    ]);
    const invalid = conflicts.find((conflict) => conflict.kind === 'invalid-route');
    expect(invalid?.severity).toBe('error');
  });
});

describe('routeOwnership', () => {
  it('maps every route to its owning remote', () => {
    const ownership = routeOwnership([
      remote({ id: 'a', displayName: 'A', routes: ['/a', '/a/b'] }),
    ]);
    expect(ownership).toHaveLength(2);
    expect(ownership.every((entry) => entry.remoteId === 'a')).toBe(true);
  });
});
