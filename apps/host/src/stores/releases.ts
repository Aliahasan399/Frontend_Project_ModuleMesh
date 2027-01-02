import { create } from 'zustand';
import type { Environment, Release, RemoteConfig } from '@modulemesh/contracts';
import { writeStored } from '../lib/storage';

const STORAGE_AREA = 'releases';
const STORAGE_VERSION = 1;

/**
 * Deterministic release history for the three demo remotes. Versions are synthetic and
 * the "publish" action only changes the locally selected version — no deployment happens.
 */
function seedReleases(): Release[] {
  const releases: Release[] = [
    {
      id: 'rel-ws-100',
      remoteId: 'workspace',
      version: '1.0.0',
      environment: 'local',
      status: 'verified',
      notes: 'Initial Workspace Hub: project overview, kanban board and local persistence.',
      publishedAt: '2026-11-04T09:30:00.000Z',
      durationMs: 310000,
    },
    {
      id: 'rel-ws-110',
      remoteId: 'workspace',
      version: '1.1.0',
      environment: 'local',
      status: 'verified',
      notes: 'Adds workload view, due-date reminders and task archiving.',
      publishedAt: '2026-11-21T13:10:00.000Z',
      durationMs: 342000,
    },
    {
      id: 'rel-ws-120',
      remoteId: 'workspace',
      version: '1.2.0',
      environment: 'staging',
      status: 'verified',
      notes: 'Board filters and task search. Shared react-router singleton declared.',
      publishedAt: '2026-12-03T10:45:00.000Z',
      durationMs: 336000,
    },
    {
      id: 'rel-ws-130',
      remoteId: 'workspace',
      version: '1.3.0',
      environment: 'local',
      status: 'verified',
      notes: 'Activity timeline, project health indicators and stat cards.',
      publishedAt: '2026-12-15T15:20:00.000Z',
      durationMs: 351000,
    },
    {
      id: 'rel-ws-140',
      remoteId: 'workspace',
      version: '1.4.0',
      environment: 'local',
      status: 'verified',
      notes: 'Publishes task.created / task.updated events to the host bus.',
      publishedAt: '2026-12-29T14:20:00.000Z',
      durationMs: 348000,
    },
    {
      id: 'rel-inc-100',
      remoteId: 'incidents',
      version: '1.0.0',
      environment: 'local',
      status: 'verified',
      notes: 'Initial Incident Desk with severity triage and timeline notes.',
      publishedAt: '2026-11-08T11:00:00.000Z',
      durationMs: 298000,
    },
    {
      id: 'rel-inc-110',
      remoteId: 'incidents',
      version: '1.1.0',
      environment: 'staging',
      status: 'verified',
      notes: 'Runbook references and resolution workflow.',
      publishedAt: '2026-12-01T09:15:00.000Z',
      durationMs: 305000,
    },
    {
      id: 'rel-inc-120',
      remoteId: 'incidents',
      version: '1.2.0',
      environment: 'local',
      status: 'verified',
      notes: 'Publishes incident lifecycle events; adds scenario presets.',
      publishedAt: '2026-12-29T15:05:00.000Z',
      durationMs: 312000,
    },
    {
      id: 'rel-ins-100',
      remoteId: 'insights',
      version: '1.0.0',
      environment: 'local',
      status: 'verified',
      notes: 'Initial Engineering Insights: release activity and build trends.',
      publishedAt: '2026-11-12T08:40:00.000Z',
      durationMs: 287000,
    },
    {
      id: 'rel-ins-110',
      remoteId: 'insights',
      version: '1.1.0',
      environment: 'local',
      status: 'verified',
      notes: 'Environment comparison, date filters and CSV export.',
      publishedAt: '2026-12-29T16:10:00.000Z',
      durationMs: 301000,
    },
  ];
  return releases;
}

/** The next candidate version for a remote: bumped minor from the currently selected one. */
export function nextVersion(version: string): string {
  const parts = version.split('.').map((part) => Number.parseInt(part, 10));
  const [major = 1, minor = 0] = parts;
  return `${major}.${minor + 1}.0`;
}

function previousVersion(version: string): string | null {
  const parts = version.split('.').map((part) => Number.parseInt(part, 10));
  const [major = 1, minor = 0] = parts;
  if (minor <= 0) return null;
  return `${major}.${minor - 1}.0`;
}

export type RollbackResult = { ok: true; toVersion: string } | { ok: false; error: string };

interface ReleaseStore {
  releases: Release[];
  /** Locally selected version per remote. Changing it re-points the registry entry at that version. */
  selected: Record<string, string>;
  selectVersion: (remoteId: string, version: string, environment: Environment) => void;
  rollback: (remoteId: string, environment: Environment) => RollbackResult;
  addCandidate: (
    remoteId: string,
    version: string,
    environment: Environment,
    notes: string,
  ) => void;
  reset: () => void;
}

function persist(state: Pick<ReleaseStore, 'releases' | 'selected'>): void {
  writeStored(STORAGE_AREA, STORAGE_VERSION, state);
}

export const useReleaseStore = create<ReleaseStore>((set, get) => ({
  releases: seedReleases(),
  selected: { workspace: '1.4.0', incidents: '1.2.0', insights: '1.1.0' },

  selectVersion(remoteId, version, environment) {
    const state = get();
    const nextSelected = { ...state.selected, [remoteId]: version };
    set({ selected: nextSelected });
    persist({ releases: state.releases, selected: nextSelected });
    void environment;
  },

  rollback(remoteId, environment) {
    const state = get();
    const current = state.selected[remoteId];
    if (!current) return { ok: false, error: 'No version is currently selected for this remote.' };
    const target = previousVersion(current);
    if (!target) return { ok: false, error: `There is no earlier version below ${current}.` };

    const now = new Date().toISOString();
    const nextReleases = state.releases.map((release) =>
      release.remoteId === remoteId && release.version === current && release.status === 'verified'
        ? { ...release, status: 'rolled-back' as const }
        : release,
    );
    const alreadyRecorded = nextReleases.some(
      (release) =>
        release.remoteId === remoteId &&
        release.version === target &&
        release.environment === environment,
    );
    if (!alreadyRecorded) {
      nextReleases.push({
        id: `rel-rollback-${remoteId}-${target}-${state.releases.length}`,
        remoteId,
        version: target,
        environment,
        status: 'candidate',
        notes: `Rollback simulation from ${current} to ${target}. Local configuration only — nothing was deployed.`,
        publishedAt: now,
        durationMs: 0,
      });
    }
    const nextSelected = { ...state.selected, [remoteId]: target };
    set({ releases: nextReleases, selected: nextSelected });
    persist({ releases: nextReleases, selected: nextSelected });
    return { ok: true, toVersion: target };
  },

  addCandidate(remoteId, version, environment, notes) {
    const state = get();
    const release: Release = {
      id: `rel-${remoteId}-${version}-${state.releases.length}`,
      remoteId,
      version,
      environment,
      status: 'candidate',
      notes,
      publishedAt: new Date().toISOString(),
      durationMs: 0,
    };
    const nextReleases = [release, ...state.releases];
    set({ releases: nextReleases });
    persist({ releases: nextReleases, selected: state.selected });
  },

  reset() {
    const releases = seedReleases();
    const selected = { workspace: '1.4.0', incidents: '1.2.0', insights: '1.1.0' };
    set({ releases, selected });
    persist({ releases, selected });
  },
}));

/**
 * Apply the locally selected release version to a registry entry. The registry `entry`
 * URL is not changed by release simulation (the demo servers host a single built
 * version); only the metadata version is updated, which is what the dependency
 * inspector and dashboards read. This is intentionally documented as a simulation.
 */
export function applySelectedVersion(remote: RemoteConfig, version: string): RemoteConfig {
  return { ...remote, version };
}
