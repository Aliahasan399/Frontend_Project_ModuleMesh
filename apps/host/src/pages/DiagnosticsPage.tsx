import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Activity, Download, Search, Wrench } from 'lucide-react';
import {
  analyzeDependencies,
  detectRouteConflicts,
  HOST_SHARED_DEPENDENCIES,
  type DependencyFinding,
  type RemoteConfig,
  type RouteConflict,
} from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { useAllRemoteSnapshots, useLoadMeasurements } from '../federation/useRemote';
import { useEventStore } from '../stores/events';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select } from '../components/ui';
import { Input } from '../components/ui';
import { toast } from '../stores/toast';
import { formatDateTime, formatMs } from '../lib/format';
import shared from './pages.module.css';
import styles from './DiagnosticsPage.module.css';

type Severity = 'error' | 'warning' | 'info';

interface Diagnostic {
  id: string;
  severity: Severity;
  category: 'runtime' | 'dependency' | 'registry' | 'routing' | 'events' | 'performance';
  title: string;
  detail: string;
  remediation: string;
  remoteId?: string;
}

interface AssistantStep {
  question: string;
  answer: string;
  evidence: string;
}

const SEVERITY_TONE: Record<Severity, 'danger' | 'warn' | 'info'> = {
  error: 'danger',
  warning: 'warn',
  info: 'info',
};

/**
 * Rules-based diagnostics. Every finding is derived from live host state: the registry,
 * federation snapshots, load measurements, event contract failures, dependency rules and
 * route conflict detection. No external model is involved.
 */
export function buildDiagnostics(input: {
  remotes: RemoteConfig[];
  snapshots: Record<string, ReturnType<typeof useAllRemoteSnapshots>[string]>;
  measurements: ReturnType<typeof useLoadMeasurements>;
  failedEvents: number;
  dependencyFindings: DependencyFinding[];
  routeConflicts: RouteConflict[];
}): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const { remotes, snapshots, measurements, failedEvents, dependencyFindings, routeConflicts } =
    input;

  for (const remote of remotes) {
    const snapshot = snapshots[remote.id];
    if (!snapshot) continue;
    if (snapshot.status === 'failed' && snapshot.error) {
      const simulated = snapshot.error.simulated;
      diagnostics.push({
        id: `runtime-${remote.id}-${snapshot.error.code}`,
        severity: simulated ? 'warning' : 'error',
        category: 'runtime',
        title: `${remote.displayName}: ${snapshot.error.message}`,
        detail:
          `${snapshot.error.details ?? ''} ${simulated ? 'This is a simulated playground scenario, not a network failure.' : `Error code ${snapshot.error.code}.`}`.trim(),
        remediation: remediationForError(snapshot.error.code, remote.displayName),
        remoteId: remote.id,
      });
    }
    if (!remote.enabled) {
      diagnostics.push({
        id: `registry-disabled-${remote.id}`,
        severity: 'info',
        category: 'registry',
        title: `${remote.displayName} is disabled`,
        detail:
          'Disabled remotes are never registered with the federation runtime, so their routes show a disabled panel.',
        remediation: 'Enable the remote in the Application Registry if it should be loadable.',
        remoteId: remote.id,
      });
    }
    if (
      !remote.entry.startsWith('http://localhost:') &&
      !remote.entry.startsWith('http://127.0.0.1:') &&
      !remote.trusted
    ) {
      diagnostics.push({
        id: `registry-trust-${remote.id}`,
        severity: 'warning',
        category: 'registry',
        title: `${remote.displayName} uses an untrusted origin`,
        detail: `Entry ${remote.entry} is outside the local demo ports and has not been acknowledged as trusted. Loads are refused with UNTRUSTED_ORIGIN.`,
        remediation:
          'Review the origin and acknowledge it in the registry, or point the entry back at a local build.',
        remoteId: remote.id,
      });
    }
    if (!remote.exposedModules.includes(`./${remote.name}`) && remote.exposedModules.length === 0) {
      diagnostics.push({
        id: `registry-expose-${remote.id}`,
        severity: 'error',
        category: 'registry',
        title: `${remote.displayName} exposes no modules`,
        detail: 'A remote without an exposed module cannot be loaded by the host.',
        remediation: 'Add at least one exposed module in the registry.',
        remoteId: remote.id,
      });
    }
  }

  for (const finding of dependencyFindings) {
    if (finding.severity === 'info') continue;
    const affected = finding.remotes.filter(
      (item) => item.status === 'incompatible' || item.status === 'missing',
    );
    diagnostics.push({
      id: `dep-${finding.packageName}-${finding.status}`,
      severity: finding.severity === 'error' ? 'error' : 'warning',
      category: 'dependency',
      title: `Shared dependency ${finding.packageName}: ${finding.status}`,
      detail: affected.map((item) => `${item.remoteDisplayName}: ${item.detail}`).join(' '),
      remediation: finding.recommendation,
      remoteId: affected[0]?.remoteId,
    });
  }

  for (const conflict of routeConflicts) {
    diagnostics.push({
      id: `route-${conflict.kind}-${conflict.path}`,
      severity: conflict.severity === 'error' ? 'error' : 'warning',
      category: 'routing',
      title: `Route conflict on ${conflict.path}`,
      detail: conflict.message,
      remediation:
        'Open the Route Sandbox, move the newer remote into its own namespace, and save the registry entry.',
    });
  }

  if (failedEvents > 0) {
    diagnostics.push({
      id: 'events-contract-failures',
      severity: 'warning',
      category: 'events',
      title: `${failedEvents} event contract failure${failedEvents === 1 ? '' : 's'} observed`,
      detail:
        'A payload did not match its Zod contract and was rejected before any subscriber received it. See the Event Bus inspector for details.',
      remediation:
        'Open the Event Bus, review the rejected payload, and publish a payload with the expected shape.',
    });
  }

  const loaded = measurements.filter((item) => item.outcome === 'loaded' && !item.simulated);
  if (loaded.length >= 3) {
    const avg = loaded.reduce((sum, item) => sum + item.durationMs, 0) / loaded.length;
    if (avg > 4000) {
      diagnostics.push({
        id: 'performance-slow-load',
        severity: 'warning',
        category: 'performance',
        title: `Average remote load time is ${Math.round(avg)} ms`,
        detail: `Measured across ${loaded.length} successful loads in this browser.`,
        remediation:
          'Check whether the remote preview server is under load or whether the bundle grew. Compare with the measurements in the Runtime Playground.',
      });
    }
    const slowest = [...loaded].sort((a, b) => b.durationMs - a.durationMs)[0];
    if (slowest && slowest.durationMs > 5000) {
      diagnostics.push({
        id: `performance-slow-${slowest.remoteId}`,
        severity: 'info',
        category: 'performance',
        title: `${slowest.remoteId} took ${formatMs(slowest.durationMs)} to load on ${formatDateTime(slowest.startedAt)}`,
        detail: 'The slowest single successful load recorded in this browser.',
        remediation: 'Repeat the load in the Runtime Playground to check whether it is consistent.',
        remoteId: slowest.remoteId,
      });
    }
  }

  const order: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
  return diagnostics.sort((a, b) => order[a.severity] - order[b.severity]);
}

function remediationForError(code: string, name: string): string {
  switch (code) {
    case 'DISABLED':
      return `Enable ${name} in the Application Registry, then retry from the Runtime Playground.`;
    case 'SIMULATED_UNAVAILABLE':
    case 'SIMULATED_INVALID':
    case 'VERSION_MISMATCH':
      return 'Switch the Runtime Playground scenario to "Real Module Federation load" and retry. This failure was intentionally simulated.';
    case 'MISSING_MODULE':
      return `Confirm the expose name in ${name}'s federation config matches the module the host requests, then reload.`;
    case 'INVALID_EXPORT':
      return 'The exposed module must have a default export that is a React component. Check the remote entry file.';
    case 'UNTRUSTED_ORIGIN':
      return 'Acknowledge the origin in the registry after reviewing where the remote code is served from.';
    case 'TIMEOUT':
      return 'Check the remote server is reachable, then retry. If it is consistently slow, inspect the remote standalone.';
    case 'INVALID_CONFIG':
      return 'Fix the remote configuration in the registry and save it again.';
    default:
      return 'Start the remote preview server on the port in the registry entry, confirm the entry URL responds, then retry the load.';
  }
}

export default function DiagnosticsPage() {
  const [params] = useSearchParams();
  const remotes = useRegistryStore((state) => state.remotes);
  const snapshots = useAllRemoteSnapshots();
  const measurements = useLoadMeasurements();
  const failures = useEventStore((state) => state.failures);
  const [severity, setSeverity] = useState<Severity | 'all'>('all');
  const [category, setCategory] = useState<'all' | Diagnostic['category']>('all');
  const [query, setQuery] = useState('');
  const targetedRemote = params.get('remote');

  const dependencyFindings = useMemo(
    () => analyzeDependencies(remotes, HOST_SHARED_DEPENDENCIES),
    [remotes],
  );
  const routeConflicts = useMemo(() => detectRouteConflicts(remotes), [remotes]);

  const diagnostics = useMemo(
    () =>
      buildDiagnostics({
        remotes,
        snapshots,
        measurements,
        failedEvents: failures.length,
        dependencyFindings,
        routeConflicts,
      }),
    [remotes, snapshots, measurements, failures.length, dependencyFindings, routeConflicts],
  );

  const visible = useMemo(
    () =>
      diagnostics
        .filter((item) => severity === 'all' || item.severity === severity)
        .filter((item) => category === 'all' || item.category === category)
        .filter((item) => !targetedRemote || item.remoteId === targetedRemote)
        .filter(
          (item) =>
            !query ||
            `${item.title} ${item.detail} ${item.remediation}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        ),
    [diagnostics, severity, category, query, targetedRemote],
  );

  const assistant = useMemo(
    () => buildAssistant(diagnostics, measurementSummary(measurements), snapshots),
    [diagnostics, measurements, snapshots],
  );

  const exportReport = (): void => {
    const report = {
      generatedAt: new Date().toISOString(),
      environment: 'browser · frontend only',
      diagnostics: visible,
      measurements: measurements.slice(0, 50),
      snapshots: Object.fromEntries(
        Object.entries(snapshots).map(([id, snapshot]) => [
          id,
          {
            status: snapshot.status,
            error: snapshot.error?.code,
            durationMs: snapshot.durationMs,
            simulated: snapshot.simulated,
          },
        ]),
      ),
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'modulemesh-diagnostics-report.json';
    anchor.click();
    URL.revokeObjectURL(url);
    toast(
      'success',
      'Diagnostic report exported',
      `${visible.length} findings written to modulemesh-diagnostics-report.json`,
    );
  };

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Operations"
        title="Diagnostics Center"
        description="Runtime failures, shared dependency warnings, route conflicts and performance signals, each with a recommended remediation. Conditions are evaluated by deterministic rules."
        actions={
          <Button variant="primary" icon={<Download size={14} />} onClick={exportReport}>
            Export report
          </Button>
        }
      />

      <section className={shared.statGrid} aria-label="Diagnostic summary">
        <div className={shared.stat}>
          <span className={shared.statLabel}>Errors</span>
          <span
            className={shared.statValue}
            style={{
              color: diagnostics.some((item) => item.severity === 'error')
                ? 'var(--mm-danger)'
                : undefined,
            }}
          >
            {diagnostics.filter((item) => item.severity === 'error').length}
          </span>
          <span className={shared.statHint}>Need action</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Warnings</span>
          <span className={shared.statValue}>
            {diagnostics.filter((item) => item.severity === 'warning').length}
          </span>
          <span className={shared.statHint}>Review recommended</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Informational</span>
          <span className={shared.statValue}>
            {diagnostics.filter((item) => item.severity === 'info').length}
          </span>
          <span className={shared.statHint}>Context for the operator</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Load attempts measured</span>
          <span className={shared.statValue}>{measurements.length}</span>
          <span className={shared.statHint}>
            {measurements.filter((item) => item.outcome === 'failed').length} failed ·{' '}
            {measurements.filter((item) => item.simulated).length} simulated
          </span>
        </div>
      </section>

      {targetedRemote ? (
        <Alert tone="info" title={`Filtered to ${targetedRemote}`}>
          <p>
            Showing diagnostics related to {targetedRemote}. Clear the query string (?remote=) to
            see everything.
          </p>
        </Alert>
      ) : null}

      <Card
        title="Troubleshooting assistant"
        subtitle="Rules-based: these conclusions are computed from the diagnostics above, not generated by an external model."
      >
        <ul className={styles.assistant}>
          {assistant.map((step) => (
            <li key={step.question} className={styles.assistantItem}>
              <p className={styles.question}>{step.question}</p>
              <p className={styles.answer}>{step.answer}</p>
              <p className={styles.evidence}>{step.evidence}</p>
            </li>
          ))}
        </ul>
      </Card>

      <div className={shared.toolbar}>
        <div className={shared.searchBox}>
          <Search size={14} aria-hidden="true" />
          <Input
            className={shared.searchInput}
            placeholder="Search diagnostics…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search diagnostics"
          />
        </div>
        <Select
          value={severity}
          onChange={(event) => setSeverity(event.target.value as Severity | 'all')}
          aria-label="Severity filter"
        >
          <option value="all">All severities</option>
          <option value="error">Errors</option>
          <option value="warning">Warnings</option>
          <option value="info">Info</option>
        </Select>
        <Select
          value={category}
          onChange={(event) => setCategory(event.target.value as typeof category)}
          aria-label="Category filter"
        >
          <option value="all">All categories</option>
          <option value="runtime">Runtime</option>
          <option value="dependency">Dependency</option>
          <option value="registry">Registry</option>
          <option value="routing">Routing</option>
          <option value="events">Events</option>
          <option value="performance">Performance</option>
        </Select>
      </div>

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Activity size={18} />}
            title="No diagnostics match"
            description="No errors, warnings or informational findings match the current filters. Try clearing the filters or load a remote with a failure scenario."
          />
        </Card>
      ) : (
        <div className={shared.stack}>
          {visible.map((item) => (
            <article
              key={item.id}
              className={[styles.finding, styles[`finding-${item.severity}`]].join(' ')}
            >
              <div className={styles.findingHead}>
                <Badge tone={SEVERITY_TONE[item.severity]}>{item.severity}</Badge>
                <Badge>{item.category}</Badge>
                {item.remoteId ? <Badge tone="info">{item.remoteId}</Badge> : null}
              </div>
              <h2 className={styles.findingTitle}>{item.title}</h2>
              <p className={styles.findingDetail}>{item.detail}</p>
              <div className={styles.remediation}>
                <Wrench size={14} aria-hidden="true" />
                <p>
                  <strong>Recommended remediation.</strong> {item.remediation}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function measurementSummary(measurements: ReturnType<typeof useLoadMeasurements>): string {
  if (measurements.length === 0) return 'No load attempts have been recorded in this browser yet.';
  const loaded = measurements.filter((item) => item.outcome === 'loaded').length;
  const failed = measurements.filter((item) => item.outcome === 'failed').length;
  return `${measurements.length} attempts: ${loaded} loaded, ${failed} failed.`;
}

function buildAssistant(
  diagnostics: Diagnostic[],
  summary: string,
  snapshots: Record<string, ReturnType<typeof useAllRemoteSnapshots>[string]>,
): AssistantStep[] {
  const steps: AssistantStep[] = [];
  steps.push({
    question: 'What is the current runtime picture?',
    answer:
      Object.keys(snapshots).length === 0
        ? 'No remote has been registered with the federation runtime yet.'
        : `The runtime knows ${Object.keys(snapshots).length} remote(s): ${Object.entries(snapshots)
            .map(([id, snapshot]) => `${id} is ${snapshot.status}`)
            .join('; ')}.`,
    evidence: summary,
  });

  const errors = diagnostics.filter((item) => item.severity === 'error');
  steps.push({
    question: 'Is anything broken right now?',
    answer:
      errors.length === 0
        ? 'No error-severity findings. Warnings and informational items may still be worth reviewing.'
        : `${errors.length} error-severity finding(s): ${errors.map((item) => item.title).join(' | ')}`,
    evidence: `Evaluated ${diagnostics.length} findings from registry, runtime, dependency, routing, event and performance rules.`,
  });

  const simulated = diagnostics.filter(
    (item) => item.title.toLowerCase().includes('simulated') || item.detail.includes('simulated'),
  );
  if (simulated.length > 0) {
    steps.push({
      question: 'Are these real production failures?',
      answer:
        'No. Some findings came from Runtime Playground scenarios. They are labelled simulated and disappear once the scenario is switched back to the real load.',
      evidence: simulated.map((item) => item.title).join(' | '),
    });
  }

  const runtime = diagnostics.filter((item) => item.category === 'runtime');
  if (runtime.length > 0) {
    steps.push({
      question: 'What should I try first for the runtime failures?',
      answer: runtime[0]!.remediation,
      evidence: `Driven by: ${runtime[0]!.title}`,
    });
  }

  const dependency = diagnostics.filter((item) => item.category === 'dependency');
  if (dependency.length > 0) {
    steps.push({
      question: 'Are shared dependencies healthy?',
      answer: `${dependency.length} dependency finding(s). ${dependency[0]!.remediation}`,
      evidence: dependency.map((item) => item.title).join(' | '),
    });
  }

  return steps;
}
