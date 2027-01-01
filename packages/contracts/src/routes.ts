import type { Environment } from './domain';
import type { RemoteConfig } from './registry';

/**
 * Route conflict detection.
 *
 * A route conflict happens when more than one enabled application claims the same URL
 * namespace, or when a route is not prefixed with the namespace the host has mounted
 * the remote under. Both would cause the host router to pick the wrong remote.
 */

export interface RouteOwnership {
  path: string;
  remoteId: string;
  remoteDisplayName: string;
  environment: Environment;
}

export interface RouteConflict {
  path: string;
  kind: 'duplicate-route' | 'namespace-mismatch' | 'invalid-route';
  owners: string[];
  message: string;
  severity: 'error' | 'warning';
}

export function extractNamespace(path: string): string {
  const trimmed = path.replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return '/';
  const first = trimmed.split('/')[1];
  return `/${first ?? ''}`;
}

/** A namespace is the first path segment. `/workspace` and `/workspace/board` share it. */
export function namespaceOfRemote(remote: Pick<RemoteConfig, 'routes'>): string {
  const first = remote.routes.find((route) => route !== '/');
  return first ? extractNamespace(first) : '/';
}

export function detectRouteConflicts(remotes: RemoteConfig[]): RouteConflict[] {
  const conflicts: RouteConflict[] = [];
  const enabled = remotes.filter((remote) => remote.enabled);

  const exactOwners = new Map<string, string[]>();
  const namespaceOwners = new Map<string, string[]>();

  for (const remote of enabled) {
    for (const route of remote.routes) {
      const normalized = route.replace(/\/+$/, '') || '/';
      if (!normalized.startsWith('/')) {
        conflicts.push({
          path: route,
          kind: 'invalid-route',
          owners: [remote.displayName],
          message: `${remote.displayName} declares "${route}", which is not an absolute route.`,
          severity: 'error',
        });
        continue;
      }
      exactOwners.set(normalized, [...(exactOwners.get(normalized) ?? []), remote.displayName]);
    }

    const namespace = namespaceOfRemote(remote);
    if (namespace === '/') continue;
    namespaceOwners.set(namespace, [
      ...(namespaceOwners.get(namespace) ?? []),
      remote.displayName,
    ]);
    for (const route of remote.routes) {
      if (extractNamespace(route) !== namespace) {
        conflicts.push({
          path: route,
          kind: 'namespace-mismatch',
          owners: [remote.displayName],
          message: `${remote.displayName} mounts at ${namespace} but also declares ${route}, which lies outside its namespace.`,
          severity: 'warning',
        });
      }
    }
  }

  for (const [path, owners] of exactOwners) {
    if (owners.length > 1) {
      conflicts.push({
        path,
        kind: 'duplicate-route',
        owners,
        message: `${owners.join(' and ')} both claim ${path}. Only the first registered remote will render there.`,
        severity: 'error',
      });
    }
  }

  for (const [namespace, owners] of namespaceOwners) {
    if (owners.length > 1) {
      conflicts.push({
        path: namespace,
        kind: 'namespace-mismatch',
        owners,
        message: `${owners.join(' and ')} both mount under the ${namespace} namespace.`,
        severity: 'error',
      });
    }
  }

  return conflicts;
}

export function routeOwnership(remotes: RemoteConfig[]): RouteOwnership[] {
  return remotes.flatMap((remote) =>
    remote.routes.map((path) => ({
      path,
      remoteId: remote.id,
      remoteDisplayName: remote.displayName,
      environment: remote.environment,
    })),
  );
}
