import { useMemo } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  Clock,
  GitBranch,
  PackageSearch,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { analyzeDependencies } from '@modulemesh/contracts';
import { HOST_SHARED_DEPENDENCIES } from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { useAllRemoteSnapshots, useLoadMeasurements } from '../federation/useRemote';
import { useEventStore } from '../stores/events';
import { useReleaseStore } from '../stores/releases';
import { federationManager } from '../federation/manager';
import { Badge, Button, Card, PageHeader } from '../components/ui';
import { OverviewCharts } from './overview/OverviewCharts';
import { formatDateTime, formatMs, relativeTime } from '../lib/format';
import styles from './HomePage.module.css';
import shared from './pages.module.css';
import type { ModuleMeshEvent } from '@modulemesh/event-contracts';
import type { RemoteStatus } from '@modulemesh/contracts';

const STATUS_TONE: Record<RemoteStatus, 'accent' | 'info' | 'warn' | 'danger' | 'neutral'> = {
  'not-registered': 'neutral',
  registered: 'info',
  loading: 'info',
  loaded: 'accent',
  failed: 'danger',
  unavailable: 'warn',
  disabled: 'neutral',
};

const STATUS_LABEL: Record<RemoteStatus, string> = {
  'not-registered': 'Not registered',
  registered: 'Registered',
  loading: 'Loading',
  loaded: 'Loaded',
  failed: 'Failed',
  unavailable: 'Unavailable',
  disabled: 'Disabled',
};

/**
 * Overview dashboard. Every number is derived from live host state: the registry, the
 * federation manager's snapshots and load measurements, the typed event bus history and
 * the local release store. Nothing here is a static illustration.
 */
export default function HomePage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const snapshots = useAllRemoteSnapshots();
  const measurements = useLoadMeasurements();
  const events = useEventStore((state) => state.history);
  const releases = useReleaseStore((state) => state.releases);
  const selectedVersions = useReleaseStore((state) => state.selected);

  const dependencyFindings = useMemo(
    () => analyzeDependencies(remotes, HOST_SHARED_DEPENDENCIES),
    [remotes],
  );

  const loadedCount = remotes.filter((remote) => snapshots[remote.id]?.status === 'loaded').length;
  const failedCount = remotes.filter((remote) => snapshots[remote.id]?.status === 'failed').length;
  const enabledRemotes = remotes.filter((remote) => remote.enabled);

  const successful = measurements.filter((item) => item.outcome === 'loaded').length;
  const attempted = measurements.filter((item) => item.outcome !== 'cancelled').length;
  const successRate = attempted === 0 ? null : Math.round((successful / attempted) * 100);
  const avgLoad = useMemo(() => {
    const loaded = measurements.filter((item) => item.outcome === 'loaded');
    if (loaded.length === 0) return null;
    return Math.round(loaded.reduce((sum, item) => sum + item.durationMs, 0) / loaded.length);
  }, [measurements]);

  const latestSummary = (type: ModuleMeshEvent['type']): ModuleMeshEvent | undefined =>
    events.find((event) => event.type === type);

  const incidentSummaryEvent = latestSummary('incidents.summary');
  const workspaceSummaryEvent = latestSummary('workspace.summary');
  const incidentPayload = incidentSummaryEvent?.payload as
    { open?: number; critical?: number; resolved?: number } | undefined;
  const workspacePayload = workspaceSummaryEvent?.payload as
    { active?: number; done?: number; overdue?: number } | undefined;

  const criticalDependencies = dependencyFindings.filter(
    (finding) => finding.severity === 'error',
  ).length;
  const warningDependencies = dependencyFindings.filter(
    (finding) => finding.severity === 'warning',
  ).length;
  const recentReleases = [...releases]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 5);
  const recentEvents = events.slice(0, 6);

  // Trigger a real load of every enabled remote that has not been loaded yet, so the
  // dashboard reflects the actual runtime instead of just configuration.
  const loadAllEnabled = (): void => {
    for (const remote of enabledRemotes) {
      const status = federationManager.getRemoteStatus(remote.id).status;
      if (
        status === 'not-registered' ||
        status === 'registered' ||
        status === 'failed' ||
        status === 'disabled'
      ) {
        void federationManager
          .registerRemote(remote)
          .then(() => federationManager.loadRemote(remote.id, remote.exposedModules[0] ?? './App'))
          .catch((error: unknown) =>
            console.error(`[ModuleMesh] Could not load ${remote.id}`, error),
          );
      }
    }
  };

  const currentEnvironment = remotes[0]?.environment ?? 'local';

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Overview"
        description="One platform. Independent applications. Zero architectural chaos. This dashboard is derived from the live registry, the Module Federation runtime and the typed event bus."
        actions={
          <>
            <Badge tone="info" dot>
              Environment: {currentEnvironment}
            </Badge>
            <Button onClick={loadAllEnabled} icon={<RefreshCw size={14} />}>
              Load all enabled remotes
            </Button>
          </>
        }
      />

      <section className={shared.statGrid} aria-label="Key metrics">
        <Link to="/registry" className={shared.stat}>
          <span className={shared.statLabel}>
            <Boxes size={13} aria-hidden="true" /> Registered applications
          </span>
          <span className={shared.statValue}>{remotes.length}</span>
          <span className={shared.statHint}>{enabledRemotes.length} enabled in registry</span>
        </Link>
        <Link to="/playground" className={shared.stat}>
          <span className={shared.statLabel}>
            <CheckCircle2 size={13} aria-hidden="true" /> Loaded remotes
          </span>
          <span className={shared.statValue}>{loadedCount}</span>
          <span className={shared.statHint}>
            {failedCount > 0 ? (
              <span className={styles.dangerText}>{failedCount} failed</span>
            ) : (
              'No failures in this session'
            )}
          </span>
        </Link>
        <div className={shared.stat}>
          <span className={shared.statLabel}>
            <Activity size={13} aria-hidden="true" /> Load success rate
          </span>
          <span className={shared.statValue}>{successRate === null ? '—' : `${successRate}%`}</span>
          <span className={shared.statHint}>
            {attempted === 0
              ? 'No load attempts yet'
              : `${successful} of ${attempted} attempts succeeded`}
          </span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>
            <Clock size={13} aria-hidden="true" /> Average load duration
          </span>
          <span className={shared.statValue}>{avgLoad === null ? '—' : formatMs(avgLoad)}</span>
          <span className={shared.statHint}>Measured by the federation manager</span>
        </div>
      </section>

      <section className={shared.statGrid} aria-label="Secondary metrics">
        <Link to="/incidents" className={shared.stat}>
          <span className={shared.statLabel}>
            <AlertTriangle size={13} aria-hidden="true" /> Active incidents
          </span>
          <span className={shared.statValue}>{incidentPayload?.open ?? '—'}</span>
          <span className={shared.statHint}>
            {incidentSummaryEvent
              ? `From Incident Desk · ${incidentPayload?.critical ?? 0} critical · ${relativeTime(incidentSummaryEvent.timestamp)}`
              : 'Open Incident Desk to receive its summary'}
          </span>
        </Link>
        <Link to="/workspace" className={shared.stat}>
          <span className={shared.statLabel}>
            <CheckCircle2 size={13} aria-hidden="true" /> Workspace tasks
          </span>
          <span className={shared.statValue}>
            {workspacePayload ? (workspacePayload.active ?? 0) + (workspacePayload.done ?? 0) : '—'}
          </span>
          <span className={shared.statHint}>
            {workspaceSummaryEvent
              ? `${workspacePayload?.done ?? 0} done · ${workspacePayload?.overdue ?? 0} overdue`
              : 'Open Workspace Hub to receive its summary'}
          </span>
        </Link>
        <Link to="/dependencies" className={shared.stat}>
          <span className={shared.statLabel}>
            <PackageSearch size={13} aria-hidden="true" /> Dependency health
          </span>
          <span className={shared.statValue}>
            {criticalDependencies > 0 ? (
              <span className={styles.dangerText}>{criticalDependencies} errors</span>
            ) : warningDependencies > 0 ? (
              `${warningDependencies} warnings`
            ) : (
              'Healthy'
            )}
          </span>
          <span className={shared.statHint}>
            {dependencyFindings.length} shared packages analysed
          </span>
        </Link>
        <Link to="/releases" className={shared.stat}>
          <span className={shared.statLabel}>
            <GitBranch size={13} aria-hidden="true" /> Selected releases
          </span>
          <span className={`${shared.statValue} ${shared.statValueSmall}`}>
            {enabledRemotes
              .map((remote) => selectedVersions[remote.id] ?? remote.version)
              .join(' · ') || '—'}
          </span>
          <span className={shared.statHint}>Local configuration, not a deployment</span>
        </Link>
      </section>

      <div className={shared.grid2}>
        <Card
          title="Remote load measurements"
          subtitle="Every load attempt recorded by the federation manager in this browser"
          actions={
            <Link to="/playground" className={styles.cardLink}>
              Open playground <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          <OverviewCharts measurements={measurements} remotes={remotes} snapshots={snapshots} />
        </Card>

        <Card
          title="Application status"
          subtitle="Runtime snapshot for each registered remote"
          actions={
            <Link to="/registry" className={styles.cardLink}>
              Registry <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          <ul className={shared.list}>
            {remotes.map((remote) => {
              const status = snapshots[remote.id]?.status ?? 'not-registered';
              return (
                <li key={remote.id} className={shared.listItem}>
                  <span
                    className={shared.dot}
                    style={{ background: statusColor(status) }}
                    aria-hidden="true"
                  />
                  <div className={shared.listMain}>
                    <p className={shared.listTitle}>{remote.displayName}</p>
                    <p className={shared.listMeta}>
                      <span>{remote.owner}</span>
                      <span>v{selectedVersions[remote.id] ?? remote.version}</span>
                      <span>{remote.exposedModules.join(', ')}</span>
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[status]} dot>
                    {STATUS_LABEL[status]}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className={shared.grid2}>
        <Card
          title="Recent deployments"
          subtitle="Synthetic release history — local simulation only"
          actions={
            <Link to="/releases" className={styles.cardLink}>
              Release manager <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          <ul className={shared.list}>
            {recentReleases.map((release) => {
              const remote = remotes.find((item) => item.id === release.remoteId);
              return (
                <li key={release.id} className={shared.listItem}>
                  <div className={shared.listMain}>
                    <p className={shared.listTitle}>
                      {remote?.displayName ?? release.remoteId}{' '}
                      <span className={styles.version}>v{release.version}</span>
                    </p>
                    <p className={shared.listMeta}>
                      <span>{release.environment}</span>
                      <span>{formatDateTime(release.publishedAt)}</span>
                    </p>
                  </div>
                  <Badge
                    tone={
                      release.status === 'verified'
                        ? 'accent'
                        : release.status === 'rolled-back'
                          ? 'warn'
                          : 'info'
                    }
                  >
                    {release.status}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card
          title="Recent architecture events"
          subtitle="Last messages observed on the typed event bus"
          actions={
            <Link to="/events" className={styles.cardLink}>
              Event bus <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          }
        >
          {recentEvents.length === 0 ? (
            <p className={shared.muted} style={{ fontSize: 13 }}>
              No events yet. Open a remote application or publish one from the Event Bus page.
            </p>
          ) : (
            <ul className={shared.list}>
              {recentEvents.map((event) => (
                <li key={event.id} className={shared.listItem}>
                  <span
                    className={shared.dot}
                    style={{ background: sourceColor(event.source) }}
                    aria-hidden="true"
                  />
                  <div className={shared.listMain}>
                    <p className={shared.listTitle}>
                      <span className={styles.eventType}>{event.type}</span>
                    </p>
                    <p className={shared.listMeta}>
                      <span>from {event.source}</span>
                      <span>to {event.destination}</span>
                      <span>{relativeTime(event.timestamp)}</span>
                    </p>
                  </div>
                  <Radio size={13} className={shared.faint} aria-hidden="true" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function statusColor(status: RemoteStatus): string {
  switch (status) {
    case 'loaded':
      return 'var(--mm-accent)';
    case 'failed':
      return 'var(--mm-danger)';
    case 'loading':
    case 'registered':
      return 'var(--mm-info)';
    case 'unavailable':
      return 'var(--mm-warn)';
    default:
      return 'var(--mm-faint)';
  }
}

function sourceColor(source: string): string {
  switch (source) {
    case 'workspace':
      return 'var(--mm-accent)';
    case 'incidents':
      return 'var(--mm-warn)';
    case 'insights':
      return 'var(--mm-violet)';
    case 'host':
      return 'var(--mm-info)';
    default:
      return 'var(--mm-faint)';
  }
}
