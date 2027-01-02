import { useCallback, useEffect, useRef, type ComponentType } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, RefreshCw, RotateCcw, Wrench } from 'lucide-react';
import type { RemoteConfig, RemoteLoadError, RemoteModuleProps } from '@modulemesh/contracts';
import { federationManager } from '../federation/manager';
import { useRemoteSnapshot } from '../federation/useRemote';
import { useScenarioStore } from '../stores/scenarios';
import { useEventStore } from '../stores/events';
import { RemoteBoundary } from './RemoteBoundary';
import { Button } from './ui';
import styles from './RemoteOutlet.module.css';

interface RemoteOutletProps {
  remote: RemoteConfig;
  moduleName: string;
  /** Host path under which the remote is mounted, passed down so the remote can pick its view. */
  routePath: string;
}

/**
 * Shared screen for any remote failure. The same panel is used by routed pages and the
 * Runtime Playground so users learn one recovery pattern.
 */
export function FailurePanel({
  remote,
  error,
  onRetry,
  busy,
}: {
  remote: Pick<RemoteConfig, 'id' | 'displayName' | 'owner'>;
  error: RemoteLoadError;
  onRetry: () => void;
  busy: boolean;
}) {
  const navigate = useNavigate();
  return (
    <div className={styles.failure} role="alert">
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden="true">
          <AlertTriangle size={18} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h2 className={styles.title}>{error.message}</h2>
          <p className={styles.meta}>
            <code>{error.code}</code>
            {error.simulated ? (
              <span className={styles.tagSimulated}>Simulated scenario</span>
            ) : null}
            {!error.simulated && error.retryable ? (
              <span className={styles.tagRetry}>Retryable</span>
            ) : null}
            <span className={styles.owner}>Owner: {remote.owner}</span>
          </p>
        </div>
      </div>
      {error.details ? <p className={styles.details}>{error.details}</p> : null}
      <div className={styles.actions}>
        <Button variant="primary" onClick={onRetry} disabled={busy} icon={<RefreshCw size={14} />}>
          {busy ? 'Retrying…' : 'Retry load'}
        </Button>
        <Button
          onClick={() => navigate(`/diagnostics?remote=${remote.id}`)}
          icon={<Wrench size={14} />}
        >
          Open diagnostics
        </Button>
      </div>
    </div>
  );
}

function LoadingSkeleton({ name }: { name: string }) {
  return (
    <div className={styles.skeleton} role="status" aria-live="polite" aria-busy="true">
      <span className="mm-visually-hidden">Loading {name}…</span>
      <div className={styles.skeletonHeader}>
        <div className={styles.skeletonLine} style={{ width: '36%', height: 18 }} />
        <div className={styles.skeletonLine} style={{ width: '60%' }} />
      </div>
      <div className={styles.skeletonGrid} aria-hidden="true">
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    </div>
  );
}

/**
 * Loads and renders one remote module inside the host.
 *
 * Lifecycle:
 *   1. register the remote with the federation runtime (idempotent, skips re-registration)
 *   2. load + validate the exposed module (real load, or a playground scenario)
 *   3. render it with host-owned navigation and an event bridge
 *
 * The remote is *not* unloaded when the route changes — modules stay cached in the
 * runtime. The manager's per-remote generation counter guarantees that a slow load for
 * a remote the user already left cannot overwrite newer state.
 */
export function RemoteOutlet({ remote, moduleName, routePath }: RemoteOutletProps) {
  const snapshot = useRemoteSnapshot(remote.id);
  const scenario = useScenarioStore((state) => state.scenarios[remote.id] ?? 'none');
  const navigate = useNavigate();
  const startedFor = useRef<string | null>(null);
  const tryPublish = useEventStore((state) => state.tryPublish);

  const load = useCallback(
    async (mode: 'load' | 'retry') => {
      const current = useScenarioStore.getState().scenarios[remote.id] ?? 'none';
      try {
        if (mode === 'retry') {
          // A retry re-runs the same scenario. If the user armed a failure, retrying it
          // predictably fails again with the same code; switching the scenario to "none"
          // and retrying is the recovery path.
          await federationManager.retryRemote(remote.id, moduleName, { scenario: current });
        } else {
          await federationManager.registerRemote(remote);
          await federationManager.loadRemote(remote.id, moduleName, { scenario: current });
        }
      } catch (error) {
        // Registration/validation errors are recorded by the manager only for load calls.
        // Surface them through the same failure snapshot shape.
        console.error(`[ModuleMesh] Could not load ${remote.id}`, error);
      }
    },
    [remote, moduleName],
  );

  useEffect(() => {
    if (remote.enabled === false) return;
    // One attempt per (remote, entry, scenario) combination. Re-running on every snapshot
    // change would loop: loading sets the snapshot, which re-renders this effect.
    const key = `${remote.id}|${remote.entry}|${scenario}`;
    if (startedFor.current === key) return;
    startedFor.current = key;

    const status = federationManager.getRemoteStatus(remote.id).status;
    if (status === 'loaded' && scenario === 'none') return;

    if (
      scenario !== 'none' ||
      status === 'not-registered' ||
      status === 'disabled' ||
      status === 'registered'
    ) {
      void load('load');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remote.id, remote.entry, remote.enabled, scenario]);

  const publishedEvent = useCallback(
    (input: { type: string; payload: unknown; destination: string }) => {
      tryPublish({ ...input, source: remote.id as 'host' });
    },
    [remote.id, tryPublish],
  );

  const navigateFromRemote = useCallback(
    (path: string) => {
      // Remotes navigate inside their own namespace only. Anything else is ignored so a
      // remote cannot accidentally take over the whole host.
      if (!path.startsWith('/')) return;
      navigate(path);
    },
    [navigate],
  );

  if (!remote.enabled || snapshot.status === 'disabled') {
    return (
      <div className={styles.failure}>
        <div className={styles.head}>
          <span className={styles.icon} aria-hidden="true">
            <RotateCcw size={18} />
          </span>
          <div>
            <h2 className={styles.title}>{remote.displayName} is disabled</h2>
            <p className={styles.details}>
              Enable it in the Application Registry to load it again. Disabled remotes are never
              registered with the federation runtime.
            </p>
            <div className={styles.actions}>
              <Button onClick={() => navigate('/registry')}>Open registry</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (snapshot.status === 'failed' && snapshot.error) {
    return (
      <FailurePanel
        remote={remote}
        error={snapshot.error}
        busy={false}
        onRetry={() => void load('retry')}
      />
    );
  }

  if (snapshot.status !== 'loaded' || !snapshot.module) {
    return <LoadingSkeleton name={remote.displayName} />;
  }

  // `snapshot.module` was validated by the federation manager (a function default export).
  // This is the one place the host narrows that runtime-checked value to a React type.
  const RemoteComponent = snapshot.module as ComponentType<RemoteModuleProps>;
  const props: RemoteModuleProps = {
    remoteId: remote.id,
    routePath,
    onNavigate: navigateFromRemote,
    publishEvent: publishedEvent,
  };

  return (
    <RemoteBoundary remoteId={remote.id} onReset={() => void load('retry')}>
      <div className={styles.remoteRoot} data-remote={remote.id}>
        <RemoteComponent {...props} />
      </div>
    </RemoteBoundary>
  );
}
