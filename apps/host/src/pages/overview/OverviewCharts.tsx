import { useMemo } from 'react';
import type { LoadMeasurement, RemoteConfig, RemoteSnapshot } from '@modulemesh/contracts';
import styles from './OverviewCharts.module.css';

const OUTCOME_COLOR: Record<LoadMeasurement['outcome'], string> = {
  loaded: 'var(--mm-accent)',
  failed: 'var(--mm-danger)',
  cancelled: 'var(--mm-faint)',
};

/**
 * Small measured performance section for the overview:
 *  - a bar per remote showing its most recent load duration
 *  - an outcome ring for every load attempt recorded in this browser
 * Both are drawn from `LoadMeasurement[]`, not from synthetic numbers.
 */
export function OverviewCharts({
  measurements,
  remotes,
  snapshots,
}: {
  measurements: LoadMeasurement[];
  remotes: RemoteConfig[];
  snapshots: Record<string, RemoteSnapshot>;
}) {
  const latestByRemote = useMemo(() => {
    const map = new Map<string, LoadMeasurement>();
    for (const item of measurements) {
      if (!map.has(item.remoteId) && item.outcome !== 'cancelled') map.set(item.remoteId, item);
    }
    return map;
  }, [measurements]);

  const maxDuration = Math.max(1, ...[...latestByRemote.values()].map((item) => item.durationMs));

  const outcomes = useMemo(() => {
    const counts = { loaded: 0, failed: 0, cancelled: 0 };
    for (const item of measurements) counts[item.outcome] += 1;
    return counts;
  }, [measurements]);

  const total = outcomes.loaded + outcomes.failed + outcomes.cancelled;
  const successPct = total === 0 ? 0 : Math.round((outcomes.loaded / total) * 100);

  return (
    <div className={styles.wrap}>
      <div
        className={styles.bars}
        role="img"
        aria-label="Most recent load duration per remote application in milliseconds"
      >
        {remotes.length === 0 ? (
          <p className={styles.empty}>Register a remote to see load durations.</p>
        ) : (
          remotes.map((remote) => {
            const measurement = latestByRemote.get(remote.id);
            const status = snapshots[remote.id]?.status ?? 'not-registered';
            const width = measurement
              ? Math.max(4, (measurement.durationMs / maxDuration) * 100)
              : 0;
            return (
              <div key={remote.id} className={styles.barRow}>
                <span className={styles.barLabel} title={remote.displayName}>
                  {remote.displayName}
                </span>
                <div className={styles.track}>
                  {measurement ? (
                    <div
                      className={styles.fill}
                      style={{ width: `${width}%`, background: OUTCOME_COLOR[measurement.outcome] }}
                    />
                  ) : (
                    <span className={styles.noBar}>
                      {status === 'loaded' ? 'loaded, no timing yet' : 'not loaded yet'}
                    </span>
                  )}
                </div>
                <span className={styles.barValue}>
                  {measurement ? `${Math.round(measurement.durationMs)} ms` : '—'}
                </span>
              </div>
            );
          })
        )}
      </div>

      <div className={styles.outcomes}>
        <div
          className={styles.ring}
          style={{
            background: `conic-gradient(var(--mm-accent) 0 ${successPct}%, var(--mm-danger) ${successPct}% ${successPct + (total === 0 ? 0 : Math.round((outcomes.failed / total) * 100))}%, var(--mm-surface-3) 0)`,
          }}
          role="img"
          aria-label={`${successPct}% of ${total} load attempts succeeded`}
        >
          <div className={styles.ringInner}>
            <span className={styles.ringValue}>{total === 0 ? '—' : `${successPct}%`}</span>
            <span className={styles.ringLabel}>success</span>
          </div>
        </div>
        <ul className={styles.legend}>
          <li>
            <span
              className={styles.swatch}
              style={{ background: OUTCOME_COLOR.loaded }}
              aria-hidden="true"
            />
            Loaded <strong>{outcomes.loaded}</strong>
          </li>
          <li>
            <span
              className={styles.swatch}
              style={{ background: OUTCOME_COLOR.failed }}
              aria-hidden="true"
            />
            Failed <strong>{outcomes.failed}</strong>
          </li>
          <li>
            <span
              className={styles.swatch}
              style={{ background: OUTCOME_COLOR.cancelled }}
              aria-hidden="true"
            />
            Cancelled <strong>{outcomes.cancelled}</strong>
          </li>
        </ul>
      </div>
    </div>
  );
}
