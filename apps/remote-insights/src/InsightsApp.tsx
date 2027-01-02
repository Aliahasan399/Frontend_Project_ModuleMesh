import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Download, Info } from 'lucide-react';
import type { Environment, MetricRange, RemoteModuleProps } from '@modulemesh/contracts';
import {
  ENVIRONMENTS,
  METRIC_DESCRIPTIONS,
  applicationUsage,
  dailySeries,
  environmentComparison,
  projectCompletion,
  releaseActivity,
  summarizeRange,
  teamWorkload,
  toCsv,
} from './data';
import { BarList, LineChart } from './Charts';
import styles from './styles.module.css';

type Tab = 'overview' | 'releases' | 'workload';

const RANGES: MetricRange[] = ['7d', '30d', '90d'];
const RANGE_LABEL: Record<MetricRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
};
function formatPercent(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

function formatDelta(
  value: number | null,
  goodWhenNegative: boolean,
): { text: string; tone: 'good' | 'bad' | 'flat' } {
  if (value === null) return { text: 'No previous window to compare', tone: 'flat' };
  const pct = Math.round(value * 100);
  if (pct === 0) return { text: 'Flat vs previous window', tone: 'flat' };
  const improved = goodWhenNegative ? pct < 0 : pct > 0;
  return {
    text: `${pct > 0 ? '+' : ''}${pct}% vs previous window`,
    tone: improved ? 'good' : 'bad',
  };
}

function tabFromRoute(routePath: string | undefined): Tab {
  if (routePath?.includes('/releases')) return 'releases';
  if (routePath?.includes('/performance')) return 'workload';
  return 'overview';
}

export default function InsightsApp({
  standalone = false,
  routePath,
  onNavigate,
  publishEvent,
}: RemoteModuleProps) {
  const [tabChoice, setTabChoice] = useState<{ route: string | undefined; tab: Tab } | null>(null);
  const tab: Tab =
    tabChoice && tabChoice.route === routePath ? tabChoice.tab : tabFromRoute(routePath);
  const setTab = (next: Tab): void => setTabChoice({ route: routePath, tab: next });
  const [range, setRange] = useState<MetricRange>('30d');
  const [environment, setEnvironment] = useState<Environment | 'all'>('all');
  const [showTable, setShowTable] = useState(false);
  const [releaseFilter, setReleaseFilter] = useState<'all' | 'succeeded' | 'failed'>('all');

  const series = useMemo(() => dailySeries(range, environment), [range, environment]);
  const summary = useMemo(() => summarizeRange(range, environment), [range, environment]);
  const comparison = useMemo(() => environmentComparison(range), [range]);
  const buildSpark = useMemo(() => series.slice(-14).map((point) => point.builds), [series]);
  const loadSpark = useMemo(() => series.slice(-14).map((point) => point.loadMs), [series]);
  const failureSpark = useMemo(() => series.slice(-14).map((point) => point.failureRate), [series]);

  const releases = useMemo(
    () =>
      releaseActivity.filter((release) => {
        if (releaseFilter !== 'all' && release.outcome !== releaseFilter) return false;
        return environment === 'all' || release.environment === environment;
      }),
    [releaseFilter, environment],
  );

  // Publish a small summary for the host's overview when it changes.
  useEffect(() => {
    publishEvent?.({
      type: 'insights.summary',
      payload: { releases: releases.length, avgLoadMs: summary.avgLoadMs },
      destination: 'all',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [releases.length, summary.avgLoadMs]);

  // CSV export downloads exactly the daily series the chart is showing.
  const exportCsv = (): void => {
    const csv = toCsv(series);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `modulemesh-synthetic-metrics-${range}-${environment}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    publishEvent?.({
      type: 'insights.exported',
      payload: { format: 'csv', rows: series.length, range },
      destination: 'all',
    });
  };

  const buildDelta = formatDelta(summary.deltas.builds, false);
  const loadDelta = formatDelta(summary.deltas.loadMs, true);
  const failureDelta = formatDelta(summary.deltas.failureRate, true);

  return (
    <div className={styles.root} data-standalone={standalone ? 'true' : undefined}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {standalone
              ? 'Engineering Insights · standalone build'
              : 'Remote application · Engineering Insights'}
          </p>
          <h1 className={styles.title}>Delivery &amp; runtime analytics</h1>
          <p className={styles.subtitle}>
            Explore release activity, build duration, remote load performance and failure trends.
            Changing the filters updates every chart and the export.
          </p>
          <p className={styles.synthetic}>
            <Info size={12} aria-hidden="true" /> Synthetic demonstration dataset — not real company
            telemetry
          </p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={exportCsv}
          >
            <Download size={13} aria-hidden="true" /> Export CSV
          </button>
        </div>
      </header>

      <div className={styles.filters} role="group" aria-label="Analytics filters">
        <span className={styles.filterLabel}>Range</span>
        <div className={styles.segmented}>
          {RANGES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={range === item}
              className={`${styles.segment} ${range === item ? styles.segmentActive : ''}`.trim()}
              onClick={() => setRange(item)}
            >
              {RANGE_LABEL[item]}
            </button>
          ))}
        </div>
        <span className={styles.filterLabel}>Environment</span>
        <div className={styles.segmented}>
          {(['all', ...ENVIRONMENTS] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={environment === item}
              className={`${styles.segment} ${environment === item ? styles.segmentActive : ''}`.trim()}
              onClick={() => setEnvironment(item)}
            >
              {item === 'all' ? 'All' : item[0]!.toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
        <span className={styles.filterLabel} style={{ marginLeft: 'auto' }}>
          {series.length} day{series.length === 1 ? '' : 's'} in view
        </span>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Insights views">
        {(
          [
            { id: 'overview', label: 'Performance overview' },
            { id: 'releases', label: 'Release activity' },
            { id: 'workload', label: 'Workload & usage' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`${styles.tab} ${tab === item.id ? styles.tabActive : ''}`.trim()}
            onClick={() => {
              setTab(item.id);
              if (onNavigate && !standalone) {
                onNavigate(
                  item.id === 'releases'
                    ? '/insights/releases'
                    : item.id === 'workload'
                      ? '/insights/performance'
                      : '/insights',
                );
              }
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <>
          <section className={styles.stats} aria-label="Summary for the selected filters">
            <div className={styles.stat}>
              <p className={styles.statLabel}>Builds</p>
              <p className={styles.statValue}>{formatNumber(summary.totalBuilds)}</p>
              <p
                className={`${styles.statDelta} ${buildDelta.tone === 'good' ? styles.deltaGood : buildDelta.tone === 'bad' ? styles.deltaBad : ''}`.trim()}
              >
                {buildDelta.text}
              </p>
            </div>
            <div className={styles.stat}>
              <p className={styles.statLabel}>Avg build time</p>
              <p className={styles.statValue}>{summary.avgBuildMinutes} min</p>
              <p className={styles.statDelta}>per build, {RANGE_LABEL[range].toLowerCase()}</p>
            </div>
            <div className={styles.stat}>
              <p className={styles.statLabel}>Median remote load</p>
              <p className={styles.statValue}>{summary.avgLoadMs} ms</p>
              <p
                className={`${styles.statDelta} ${loadDelta.tone === 'good' ? styles.deltaGood : loadDelta.tone === 'bad' ? styles.deltaBad : ''}`.trim()}
              >
                {loadDelta.text}
              </p>
            </div>
            <div className={styles.stat}>
              <p className={styles.statLabel}>Failure rate</p>
              <p className={styles.statValue}>{formatPercent(summary.avgFailureRate)}</p>
              <p
                className={`${styles.statDelta} ${failureDelta.tone === 'good' ? styles.deltaGood : failureDelta.tone === 'bad' ? styles.deltaBad : ''}`.trim()}
              >
                {failureDelta.text}
              </p>
            </div>
          </section>

          <div className={styles.grid2}>
            <Panel
              title="Build duration trend"
              hint="minutes per build"
              description={METRIC_DESCRIPTIONS.buildMinutes}
            >
              <LineChart
                data={series}
                caption={`Average build minutes per day over ${RANGE_LABEL[range].toLowerCase()}`}
                series={[
                  {
                    key: 'buildMinutes',
                    label: 'Build minutes',
                    color: 'var(--mm-accent)',
                    format: (value) => value.toFixed(0),
                  },
                ]}
              />
            </Panel>
            <Panel
              title="Remote load performance"
              hint="milliseconds"
              description={METRIC_DESCRIPTIONS.loadMs}
            >
              <LineChart
                data={series}
                caption={`Median remote load time in milliseconds per day over ${RANGE_LABEL[range].toLowerCase()}`}
                series={[
                  {
                    key: 'loadMs',
                    label: 'Load ms',
                    color: 'var(--mm-info)',
                    format: (value) => `${Math.round(value)}ms`,
                  },
                ]}
              />
            </Panel>
            <Panel
              title="Failure-rate trend"
              hint="percent of loads"
              description={METRIC_DESCRIPTIONS.failureRate}
            >
              <LineChart
                data={series}
                caption={`Remote load failure rate per day over ${RANGE_LABEL[range].toLowerCase()}`}
                series={[
                  {
                    key: 'failureRate',
                    label: 'Failure rate',
                    color: 'var(--mm-danger)',
                    format: (value) => `${(value * 100).toFixed(1)}%`,
                  },
                ]}
              />
            </Panel>
            <Panel
              title="Application usage"
              hint="synthetic sessions"
              description={METRIC_DESCRIPTIONS.usage}
            >
              <LineChart
                data={series}
                caption={`Synthetic session usage per day over ${RANGE_LABEL[range].toLowerCase()}`}
                series={[
                  {
                    key: 'usage',
                    label: 'Sessions',
                    color: 'var(--mm-violet)',
                    format: (value) => formatNumber(Math.round(value)),
                  },
                ]}
              />
            </Panel>
          </div>

          <Panel
            title="Environment comparison"
            hint={RANGE_LABEL[range]}
            description="Each environment uses the same formula with a different base multiplier, so the comparison is stable and reproducible."
          >
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className="sr-only" style={{ position: 'absolute', left: -9999 }}>
                  Synthetic metrics by environment for {RANGE_LABEL[range]}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Environment</th>
                    <th scope="col" className={styles.num}>
                      Builds
                    </th>
                    <th scope="col" className={styles.num}>
                      Avg build (min)
                    </th>
                    <th scope="col" className={styles.num}>
                      Load (ms)
                    </th>
                    <th scope="col" className={styles.num}>
                      Failure rate
                    </th>
                    <th scope="col" className={styles.num}>
                      Sessions
                    </th>
                    <th scope="col" className={styles.num}>
                      Incidents
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map(({ environment: env, summary: row }) => (
                    <tr key={env}>
                      <th scope="row">
                        <span
                          className={`${styles.badge} ${env === 'local' ? styles.envLocal : env === 'staging' ? styles.envStaging : styles.envProduction}`}
                        >
                          {env}
                        </span>
                      </th>
                      <td className={styles.num}>{formatNumber(row.totalBuilds)}</td>
                      <td className={styles.num}>{row.avgBuildMinutes}</td>
                      <td className={styles.num}>{row.avgLoadMs}</td>
                      <td className={styles.num}>{formatPercent(row.avgFailureRate)}</td>
                      <td className={styles.num}>{formatNumber(row.totalUsage)}</td>
                      <td className={styles.num}>{row.totalIncidents}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <Panel
            title="Data table"
            hint="text alternative to the charts"
            actions={
              <button
                type="button"
                className={styles.btn}
                onClick={() => setShowTable((value) => !value)}
                aria-expanded={showTable}
              >
                {showTable ? 'Hide table' : 'Show table'}
              </button>
            }
          >
            {comparison.length === 0 ? null : (
              <div className={styles.note}>
                Builds sparkline ({buildSpark.length} days) and load sparkline ({loadSpark.length}{' '}
                days, {failureSpark.length} failure points) are summarised above.
              </div>
            )}
            {showTable ? (
              <div className={styles.tableWrap} style={{ marginTop: 10 }}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col" className={styles.num}>
                        Builds
                      </th>
                      <th scope="col" className={styles.num}>
                        Build minutes
                      </th>
                      <th scope="col" className={styles.num}>
                        Load ms
                      </th>
                      <th scope="col" className={styles.num}>
                        Failure rate
                      </th>
                      <th scope="col" className={styles.num}>
                        Sessions
                      </th>
                      <th scope="col" className={styles.num}>
                        Incidents
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {series.map((point) => (
                      <tr key={point.date}>
                        <th scope="row">{point.date}</th>
                        <td className={styles.num}>{point.builds}</td>
                        <td className={styles.num}>{point.buildMinutes.toFixed(1)}</td>
                        <td className={styles.num}>{point.loadMs}</td>
                        <td className={styles.num}>{formatPercent(point.failureRate)}</td>
                        <td className={styles.num}>{formatNumber(point.usage)}</td>
                        <td className={styles.num}>{point.incidents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={styles.note} style={{ marginTop: 8 }}>
                The table lists every daily sample behind the charts so the data is available
                without reading the graphics.
              </p>
            )}
          </Panel>
        </>
      ) : null}

      {tab === 'releases' ? (
        <>
          <div className={styles.filters} role="group" aria-label="Release filters">
            <span className={styles.filterLabel}>Outcome</span>
            <div className={styles.segmented}>
              {(['all', 'succeeded', 'failed'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={releaseFilter === item}
                  className={`${styles.segment} ${releaseFilter === item ? styles.segmentActive : ''}`.trim()}
                  onClick={() => setReleaseFilter(item)}
                >
                  {item === 'all' ? 'All' : item[0]!.toUpperCase() + item.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <Panel
            title="Release activity"
            hint={`${releases.length} of ${releaseActivity.length} releases`}
            description="Synthetic build and release ledger. Dates are fixed samples; the environment filter at the top also applies."
          >
            {releases.length === 0 ? (
              <p className={styles.note}>No releases match the selected filters.</p>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Application</th>
                      <th scope="col">Version</th>
                      <th scope="col">Environment</th>
                      <th scope="col">Outcome</th>
                      <th scope="col" className={styles.num}>
                        Duration
                      </th>
                      <th scope="col">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {releases.map((release) => (
                      <tr key={release.id}>
                        <th scope="row">{release.date}</th>
                        <td>{release.application}</td>
                        <td>{release.version}</td>
                        <td>
                          <span
                            className={`${styles.badge} ${release.environment === 'local' ? styles.envLocal : release.environment === 'staging' ? styles.envStaging : styles.envProduction}`}
                          >
                            {release.environment}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`${styles.badge} ${release.outcome === 'succeeded' ? styles.ok : styles.fail}`}
                          >
                            {release.outcome}
                          </span>
                        </td>
                        <td className={styles.num}>
                          {Math.floor(release.durationSeconds / 60)}m {release.durationSeconds % 60}
                          s
                        </td>
                        <td style={{ whiteSpace: 'normal', minWidth: 220 }}>{release.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <div className={styles.grid2}>
            <Panel
              title="Build durations by release"
              description="Longer bars mean slower builds. Failed releases are shown with the successful ones."
            >
              <BarList
                items={releaseActivity.slice(0, 8).map((release) => ({
                  label: `${release.application.split(' ')[0]} ${release.version}`,
                  value: release.durationSeconds,
                  color: release.outcome === 'failed' ? 'var(--mm-danger)' : 'var(--mm-accent)',
                }))}
                format={(value) => `${Math.floor(value / 60)}m`}
              />
            </Panel>
            <Panel
              title="Incident frequency"
              description="Synthetic incidents per day across the selected range."
            >
              <LineChart
                data={series}
                caption={`Synthetic incident count per day over ${RANGE_LABEL[range].toLowerCase()}`}
                series={[
                  {
                    key: 'incidents',
                    label: 'Incidents',
                    color: 'var(--mm-warn)',
                    format: (value) => value.toFixed(0),
                  },
                ]}
              />
            </Panel>
          </div>
        </>
      ) : null}

      {tab === 'workload' ? (
        <div className={styles.grid2}>
          <Panel
            title="Application usage"
            description="Synthetic sessions that opened each remote over the full sample window."
          >
            <BarList
              items={applicationUsage.map((item, index) => ({
                label: item.application,
                value: item.sessions,
                color: ['var(--mm-accent)', 'var(--mm-info)', 'var(--mm-violet)'][index % 3],
              }))}
              format={(value) => formatNumber(value)}
            />
          </Panel>

          <Panel
            title="Project completion"
            description="Mirrors the Workspace Hub sample projects. Counts are static sample values, not read from the Workspace store."
          >
            <BarList
              items={projectCompletion.map((item) => ({
                label: item.project,
                value: item.total === 0 ? 0 : Math.round((item.completed / item.total) * 100),
                color: 'var(--mm-info)',
              }))}
              format={(value) => `${value}%`}
            />
            <p className={styles.note} style={{ marginTop: 10 }}>
              {projectCompletion
                .map((item) => `${item.project}: ${item.completed}/${item.total}`)
                .join(' · ')}
            </p>
          </Panel>

          <Panel
            title="Team workload"
            description="Open task count and priority-weighted points per assignee (sample)."
          >
            <BarList
              items={teamWorkload.map((item, index) => ({
                label: item.name,
                value: item.points,
                color: ['var(--mm-accent)', 'var(--mm-info)', 'var(--mm-violet)', 'var(--mm-warn)'][
                  index % 4
                ],
              }))}
              format={(value) => `${value} pts`}
            />
          </Panel>

          <Panel title="Session trend" description={METRIC_DESCRIPTIONS.usage}>
            <LineChart
              data={series}
              caption={`Synthetic session usage per day over ${RANGE_LABEL[range].toLowerCase()}`}
              series={[
                {
                  key: 'usage',
                  label: 'Sessions',
                  color: 'var(--mm-violet)',
                  format: (value) => formatNumber(Math.round(value)),
                },
              ]}
            />
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  hint,
  description,
  actions,
  children,
}: {
  title: string;
  hint?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={styles.panel} aria-label={title}>
      <div className={styles.panelHead}>
        <h2 className={styles.panelTitle}>{title}</h2>
        <span className={styles.panelHint}>{hint}</span>
      </div>
      {description ? <p className={styles.panelDesc}>{description}</p> : null}
      {actions ? <div style={{ marginBottom: 8 }}>{actions}</div> : null}
      {children}
    </section>
  );
}
