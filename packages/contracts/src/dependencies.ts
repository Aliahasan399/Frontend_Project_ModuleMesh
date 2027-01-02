import semver from 'semver';
import type { RemoteConfig } from './registry';

/**
 * Dependency compatibility analysis.
 *
 * The rules only use declared metadata (remote.sharedDependencies) and the host's own
 * declared shared versions. Nothing here claims to inspect a remote's real bundle:
 * if a version was not declared, the analysis says so.
 */

export type CompatibilityStatus =
  'compatible' | 'incompatible' | 'missing' | 'unshared' | 'unknown';

export interface DependencyRemoteView {
  remoteId: string;
  remoteDisplayName: string;
  requestedVersion: string | null;
  singleton: boolean;
  status: CompatibilityStatus;
  detail: string;
}

export interface DependencyFinding {
  packageName: string;
  hostVersion: string | null;
  hostSingleton: boolean;
  remotes: DependencyRemoteView[];
  status: CompatibilityStatus;
  recommendation: string;
  severity: 'info' | 'warning' | 'error';
}

/**
 * Versions are compared as caret ranges against the host version. The host is the
 * singleton provider, so a remote declaring 18.x alongside a host on 19.x cannot
 * share the host's instance and would either fail or bring its own copy.
 */
function satisfiesHost(hostVersion: string, requested: string): boolean | null {
  if (!semver.valid(hostVersion) || !semver.valid(requested)) return null;
  return semver.satisfies(hostVersion, `^${requested}`, { includePrerelease: true });
}

export function classifyDependencyVersion(
  hostVersion: string | null,
  remoteVersion: string | null,
  remoteSingleton: boolean,
  hostSingleton: boolean,
): { status: CompatibilityStatus; detail: string } {
  if (!hostVersion) {
    return {
      status: 'unshared',
      detail: 'The host does not declare this package as shared.',
    };
  }
  if (!remoteVersion) {
    return {
      status: 'missing',
      detail: 'The remote does not declare this package. At runtime it will bundle its own copy.',
    };
  }
  const result = satisfiesHost(hostVersion, remoteVersion);
  if (result === null) {
    return { status: 'unknown', detail: 'Version could not be parsed as semver.' };
  }
  if (result) {
    const singletonNote =
      remoteSingleton && hostSingleton
        ? 'shared as a singleton'
        : 'version overlap, but singleton flags differ';
    return {
      status: 'compatible',
      detail: `Compatible with host ${hostVersion} (${singletonNote}).`,
    };
  }
  return {
    status: 'incompatible',
    detail: `Host provides ${hostVersion}, remote declares ${remoteVersion}. They cannot share one instance.`,
  };
}

function worstStatus(statuses: CompatibilityStatus[]): CompatibilityStatus {
  if (statuses.includes('incompatible')) return 'incompatible';
  if (statuses.includes('missing')) return 'missing';
  if (statuses.includes('unshared')) return 'unshared';
  if (statuses.includes('unknown')) return 'unknown';
  return 'compatible';
}

function recommendationFor(
  finding: Omit<DependencyFinding, 'status' | 'recommendation' | 'severity'>,
): {
  recommendation: string;
  severity: 'info' | 'warning' | 'error';
} {
  const incompatible = finding.remotes.filter((remote) => remote.status === 'incompatible');
  const missing = finding.remotes.filter((remote) => remote.status === 'missing');
  const unshared = finding.remotes.filter((remote) => remote.status === 'unshared');

  if (incompatible.length > 0) {
    return {
      severity: 'error',
      recommendation: `Align ${incompatible.map((remote) => remote.remoteDisplayName).join(', ')} with the host's ${finding.packageName} ${finding.hostVersion ?? ''} version, or remove ${finding.packageName} from shared so the remote bundles its own copy deliberately.`,
    };
  }
  if (missing.length > 0) {
    return {
      severity: 'warning',
      recommendation: `Declare ${finding.packageName} in the sharedDependencies of ${missing.map((remote) => remote.remoteDisplayName).join(', ')} so compatibility is verifiable before deploy.`,
    };
  }
  if (unshared.length > 0) {
    return {
      severity: 'info',
      recommendation: `${unshared.map((remote) => remote.remoteDisplayName).join(', ')} shares ${finding.packageName} but the host does not. Either add it to the host shared config or stop sharing it in the remote.`,
    };
  }
  return {
    severity: 'info',
    recommendation: 'No action needed. Keep the version ranges aligned when upgrading.',
  };
}

export function analyzeDependencies(
  remotes: RemoteConfig[],
  hostShared: Record<string, { version: string; singleton: boolean }>,
): DependencyFinding[] {
  const packageNames = new Set<string>(Object.keys(hostShared));
  for (const remote of remotes) {
    for (const pkg of Object.keys(remote.sharedDependencies)) packageNames.add(pkg);
    for (const pkg of Object.keys(remote.dependencies)) packageNames.add(pkg);
  }

  const findings: DependencyFinding[] = [];
  for (const packageName of [...packageNames].sort()) {
    const host = hostShared[packageName];
    const remoteViews: DependencyRemoteView[] = remotes.map((remote) => {
      const shared = remote.sharedDependencies[packageName];
      const declared = shared ?? null;
      const requestedVersion = declared?.version ?? remote.dependencies[packageName] ?? null;
      const view = classifyDependencyVersion(
        host?.version ?? null,
        requestedVersion,
        declared?.singleton ?? false,
        host?.singleton ?? false,
      );
      return {
        remoteId: remote.id,
        remoteDisplayName: remote.displayName,
        requestedVersion,
        singleton: declared?.singleton ?? false,
        status: view.status,
        detail: view.detail,
      };
    });

    const base = {
      packageName,
      hostVersion: host?.version ?? null,
      hostSingleton: host?.singleton ?? false,
      remotes: remoteViews,
    };
    const status = worstStatus(remoteViews.map((remote) => remote.status));
    const { recommendation, severity } = recommendationFor(base);
    findings.push({ ...base, status, recommendation, severity });
  }
  return findings;
}

/**
 * Packages a remote depends on but does not share, which means they end up inside the
 * remote's own bundle. Useful for spotting duplicated React-like libraries.
 */
export function findDuplicateRisk(finding: DependencyFinding): boolean {
  return finding.remotes.some(
    (remote) =>
      (remote.status === 'missing' || remote.status === 'incompatible') &&
      (finding.packageName === 'react' ||
        finding.packageName === 'react-dom' ||
        finding.packageName === 'react-router'),
  );
}
