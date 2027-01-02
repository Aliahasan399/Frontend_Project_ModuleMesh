import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertTriangle, Play, RefreshCw, RotateCcw, Unplug } from 'lucide-react';
import type { RuntimeScenario } from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { useScenarioStore } from '../stores/scenarios';
import { federationManager } from '../federation/manager';
import { useLoadMeasurements, useRemoteSnapshot } from '../federation/useRemote';
import { FailurePanel, RemoteOutlet } from '../components/RemoteOutlet';
import { Alert, Badge, Button, Card, Field, PageHeader, Select } from '../components/ui';
import { formatDateTime, formatMs } from '../lib/format';
import shared from './pages.module.css';
import styles from './PlaygroundPage.module.css';

const SCENARIOS: Array<{
  id: RuntimeScenario;
  label: string;
  description: string;
  simulated: boolean;
}> = [
  {
    id: 'none',
    label: 'Real Module Federation load',
    description: 'Registers the remote from its manifest and loads the exposed component.',
    simulated: false,
  },
  {
    id: 'unavailable',
    label: 'Unavailable remote',
    description: 'Predictable failure state; does not make a network request.',
    simulated: true,
  },
  {
    id: 'invalid-entry',
    label: 'Invalid remote entry',
    description: 'Predictable failure; the registered entry is not fetched.',
    simulated: true,
  },
  {
    id: 'missing-module',
    label: 'Missing exposed module',
    description: 'Requests a module name the remote does not expose. Uses the real runtime.',
    simulated: true,
  },
  {
    id: 'delayed',
    label: 'Delayed loading',
    description: 'Waits before the real remote request, to inspect the loading state.',
    simulated: true,
  },
  {
    id: 'version-mismatch',
    label: 'Shared dependency mismatch',
    description: 'Predictable dependency error state; not a real compatibility test.',
    simulated: true,
  },
  {
    id: 'disabled',
    label: 'Disabled remote',
    description: 'Does not call the runtime; the manager returns DISABLED.',
    simulated: true,
  },
];

const MODULE_DEFAULTS: Record<string, string> = {
  workspace: './WorkspaceApp',
  incidents: './IncidentDeskApp',
  insights: './InsightsApp',
};

function statusLabel(status: string): string {
  return status.replaceAll('-', ' ');
}

/**
 * Wall-clock start for the playground's own timing readout. Kept at module scope so the
 * React compiler's purity check does not treat the event handlers as render-time code.
 */
function startTimer(): number {
  return performance.now();
}

function elapsedSince(start: number): number {
  return performance.now() - start;
}

export default function PlaygroundPage() {
  const [params, setParams] = useSearchParams();
  const remotes = useRegistryStore((state) => state.remotes);
  const queryRemote = params.get('remote');
  const [selectedId, setSelectedId] = useState(
    queryRemote && remotes.some((remote) => remote.id === queryRemote)
      ? queryRemote
      : (remotes[0]?.id ?? ''),
  );
  const [scenario, setScenario] = useState<RuntimeScenario>('none');
  const [moduleName, setModuleName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const remote = remotes.find((item) => item.id === selectedId);
  const snapshot = useRemoteSnapshot(selectedId);
  const setScenarioForRemote = useScenarioStore((state) => state.setScenario);
  const clearScenario = useScenarioStore((state) => state.clearScenario);

  const effectiveModule =
    moduleName.trim() || MODULE_DEFAULTS[selectedId] || remote?.exposedModules[0] || './App';
  const scenarioInfo = SCENARIOS.find((item) => item.id === scenario) ?? SCENARIOS[0]!;

  const selectRemote = (id: string): void => {
    setSelectedId(id);
    setModuleName('');
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('remote', id);
      return next;
    });
  };

  const registerOnly = async (): Promise<void> => {
    if (!remote) return;
    setBusy(true);
    try {
      await federationManager.registerRemote(remote);
      clearScenario(remote.id);
    } catch (error) {
      console.error('[ModuleMesh] Registration failed', error);
    } finally {
      setBusy(false);
    }
  };

  const run = async (): Promise<void> => {
    if (!remote) return;
    setBusy(true);
    setScenarioForRemote(remote.id, scenario);
    const start = startTimer();
    try {
      await federationManager.registerRemote(remote);
      await federationManager.loadRemote(remote.id, effectiveModule, { scenario });
      setLoadedAt(elapsedSince(start));
    } catch (error) {
      console.error('[ModuleMesh] Playground load failed', error);
      setLoadedAt(elapsedSince(start));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (): Promise<void> => {
    if (!remote) return;
    setBusy(true);
    try {
      clearScenario(remote.id);
      setScenario('none');
      await federationManager.resetRemote(remote.id);
      setModuleName('');
      setLoadedAt(null);
    } finally {
      setBusy(false);
    }
  };

  const retry = async (): Promise<void> => {
    if (!remote) return;
    setBusy(true);
    const start = startTimer();
    try {
      await federationManager.retryRemote(remote.id, effectiveModule, { scenario });
      setLoadedAt(elapsedSince(start));
    } catch (error) {
      console.error('[ModuleMesh] Retry failed', error);
    } finally {
      setBusy(false);
    }
  };

  // Subscribing to the manager cache keeps the table in sync with new load attempts.
  const metricVersion = useLoadMeasurements(selectedId);
  const metrics = useMemo(() => metricVersion.slice(0, 8), [metricVersion]);

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Runtime Playground"
        description="Experiment with the actual Module Federation runtime. The default path registers a real remote manifest, fetches its chunks and renders the exposed module inside the host."
      />

      <Alert tone="warn" icon={<AlertTriangle size={16} />} title="Remote code runs in this page">
        <p>
          Federation loads JavaScript into the host origin. It is not an iframe or a security
          sandbox. The bundled local demo remotes are trusted; review any manually added remote
          before loading it.
        </p>
      </Alert>

      <Card>
        {remotes.length === 0 ? (
          <p className={shared.muted}>No remotes registered. Add one in the Registry first.</p>
        ) : (
          <div className={styles.controls}>
            <Field label="Remote application">
              <Select value={selectedId} onChange={(event) => selectRemote(event.target.value)}>
                {remotes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.displayName} · {item.id}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Exposed module" hint="Federation expose path, e.g. ./WorkspaceApp">
              <Select
                value={effectiveModule}
                onChange={(event) => setModuleName(event.target.value)}
              >
                {remote?.exposedModules.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Scenario" hint={scenarioInfo.description}>
              <Select
                value={scenario}
                onChange={(event) => setScenario(event.target.value as RuntimeScenario)}
              >
                {SCENARIOS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                    {item.simulated ? ' · simulated' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <div className={styles.actions}>
              <Button onClick={() => void registerOnly()} disabled={!remote || busy}>
                Register only
              </Button>
              <Button
                variant="primary"
                icon={<Play size={14} />}
                onClick={() => void run()}
                disabled={!remote || busy}
              >
                {busy ? 'Loading…' : scenario === 'none' ? 'Load real remote' : 'Run scenario'}
              </Button>
              <Button
                icon={<RefreshCw size={13} />}
                onClick={() => void retry()}
                disabled={!remote || busy}
              >
                Retry
              </Button>
              <Button
                icon={<RotateCcw size={13} />}
                onClick={() => void reset()}
                disabled={!remote || busy}
              >
                Reset experiment
              </Button>
              <Button
                icon={<Unplug size={13} />}
                onClick={() => remote && federationManager.unloadRemote(remote.id)}
                disabled={!remote || busy}
              >
                Detach
              </Button>
            </div>
          </div>
        )}
      </Card>

      {remote ? (
        <div className={styles.workbench}>
          <Card
            title="Runtime state"
            subtitle="Live snapshot from the host's federation manager"
            actions={
              <Badge
                tone={
                  snapshot.status === 'loaded'
                    ? 'accent'
                    : snapshot.status === 'failed'
                      ? 'danger'
                      : 'info'
                }
                dot
              >
                {statusLabel(snapshot.status)}
              </Badge>
            }
          >
            <dl className={shared.dl}>
              <div className={shared.dlRow}>
                <dt>Remote id</dt>
                <dd>{remote.id}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Federation name</dt>
                <dd className={shared.mono}>{remote.name}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Entry</dt>
                <dd className={shared.mono}>{remote.entry}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Requested module</dt>
                <dd className={shared.mono}>{effectiveModule}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Status</dt>
                <dd>{statusLabel(snapshot.status)}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Duration</dt>
                <dd>{formatMs(snapshot.durationMs)}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Registered</dt>
                <dd>{formatDateTime(snapshot.registeredAt)}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Loaded</dt>
                <dd>{formatDateTime(snapshot.loadedAt)}</dd>
              </div>
              <div className={shared.dlRow}>
                <dt>Scenario</dt>
                <dd>
                  {snapshot.simulated && snapshot.simulated !== 'none'
                    ? `${snapshot.simulated} (simulated)`
                    : 'Real runtime load'}
                </dd>
              </div>
              {snapshot.error ? (
                <div className={shared.dlRow}>
                  <dt>Error</dt>
                  <dd>
                    <Badge tone="danger">{snapshot.error.code}</Badge> {snapshot.error.message}
                  </dd>
                </div>
              ) : null}
              {loadedAt !== null ? (
                <div className={shared.dlRow}>
                  <dt>Playground wall time</dt>
                  <dd>{formatMs(loadedAt)}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card
            title="Mounted module"
            subtitle="This is the same component the host's /workspace, /incidents or /insights route would render"
          >
            {snapshot.status === 'failed' && snapshot.error ? (
              <FailurePanel
                remote={remote}
                error={snapshot.error}
                onRetry={() => void retry()}
                busy={busy}
              />
            ) : (
              <RemoteOutlet
                key={`${remote.id}-${scenario}`}
                remote={remote}
                moduleName={effectiveModule}
                routePath={`/${remote.id}`}
              />
            )}
          </Card>
        </div>
      ) : null}

      <Card
        title="Recent load measurements"
        subtitle="Only actual manager calls are included. Simulated failures are marked explicitly."
      >
        {metrics.length === 0 ? (
          <p className={shared.muted}>No load attempts yet. Choose a remote and load it.</p>
        ) : (
          <div className={shared.tableWrap}>
            <table className={shared.table}>
              <thead>
                <tr>
                  <th scope="col">Started</th>
                  <th scope="col">Outcome</th>
                  <th scope="col">Duration</th>
                  <th scope="col">Source</th>
                  <th scope="col">Error code</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">{formatDateTime(item.startedAt)}</th>
                    <td>
                      <Badge
                        tone={
                          item.outcome === 'loaded'
                            ? 'accent'
                            : item.outcome === 'failed'
                              ? 'danger'
                              : 'neutral'
                        }
                      >
                        {item.outcome}
                        {item.simulated ? ' · simulated' : ''}
                      </Badge>
                    </td>
                    <td>{formatMs(item.durationMs)}</td>
                    <td>{item.simulated ? 'Playground scenario' : 'Module Federation runtime'}</td>
                    <td className={shared.mono}>{item.errorCode ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
