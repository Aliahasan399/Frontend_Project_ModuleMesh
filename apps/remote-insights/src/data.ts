import type { Environment, MetricRange, MetricSample } from '@modulemesh/contracts';

/**
 * Synthetic analytics dataset.
 *
 * Every number here is generated deterministically from a small formula and a fixed
 * anchor date so the charts are identical on every machine and every reload. None of it
 * is real telemetry; the UI labels it as synthetic wherever it is shown.
 */

export const METRIC_ANCHOR_DATE = '2027-01-01';

export const ENVIRONMENTS: Environment[] = ['local', 'staging', 'production'];

export const METRIC_DESCRIPTIONS: Record<string, string> = {
  builds: 'Number of remote builds produced that day. Synthetic.',
  buildMinutes: 'Total build time in minutes across all remotes. Synthetic.',
  loadMs: 'Median time from navigation to a remote application becoming interactive. Synthetic.',
  failureRate: 'Share of remote loads that ended in a failure state. Synthetic percentage (0–1).',
  usage: 'Sessions that opened at least one remote application. Synthetic.',
  incidents: 'Incidents opened on that day (from the synthetic incident seed).',
};

/** Small deterministic hash -> [0, 1). Avoids Math.random so the dataset is reproducible. */
function noise(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildSamples(): MetricSample[] {
  const samples: MetricSample[] = [];
  const anchor = new Date(`${METRIC_ANCHOR_DATE}T00:00:00.000Z`);
  for (let dayIndex = 89; dayIndex >= 0; dayIndex -= 1) {
    const date = new Date(anchor);
    date.setUTCDate(anchor.getUTCDate() - dayIndex);
    const dateString = isoDate(date);
    const dayOfWeek = date.getUTCDay();
    const weekend = dayOfWeek === 0 || dayOfWeek === 6;
    const progress = (89 - dayIndex) / 89; // 0 → 1 over the window

    for (const [envIndex, environment] of ENVIRONMENTS.entries()) {
      const base = environment === 'production' ? 1 : environment === 'staging' ? 0.62 : 0.3;
      const envSeed = envIndex * 97;
      const weekendFactor = weekend ? 0.35 : 1;
      const builds = Math.round(
        (5 + base * 13 + noise(dayIndex * 3 + envSeed) * 5 + progress * 3) * weekendFactor,
      );
      const buildMinutes = Number(
        (
          (builds * (2.1 + base * 0.8) + noise(dayIndex + envSeed + 7) * 3) *
          (0.9 + progress * 0.15)
        ).toFixed(1),
      );
      const loadBaseline = 190 - base * 35 - progress * 25;
      const loadMs = Math.round(
        loadBaseline + noise(dayIndex * 5 + envSeed) * 70 + (weekend ? 18 : 0),
      );
      const failureBase =
        environment === 'production' ? 0.012 : environment === 'staging' ? 0.026 : 0.019;
      const spike = noise(dayIndex * 11 + envSeed) > 0.9 ? 0.035 : 0;
      const failureRate = Number(
        Math.max(
          0,
          failureBase + noise(dayIndex * 7 + envSeed) * 0.015 + spike - progress * 0.004,
        ).toFixed(4),
      );
      const usage = Math.round(
        (520 + base * 2400 + noise(dayIndex * 13 + envSeed) * 280 + progress * 260) * weekendFactor,
      );
      const incidents = Math.round(
        noise(dayIndex * 17 + envSeed) *
          (environment === 'production' ? 2.2 : 1.4) *
          (weekend ? 0.4 : 1),
      );
      samples.push({
        date: dateString,
        environment,
        builds,
        buildMinutes,
        loadMs,
        failureRate,
        usage,
        incidents,
      });
    }
  }
  return samples;
}

export const samples: MetricSample[] = buildSamples();

export function filterByRange(
  range: MetricRange,
  environment: Environment | 'all',
): MetricSample[] {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const recent = samples.slice(-days * ENVIRONMENTS.length);
  return environment === 'all'
    ? recent
    : recent.filter((sample) => sample.environment === environment);
}

export interface RangeSummary {
  totalBuilds: number;
  avgBuildMinutes: number;
  avgLoadMs: number;
  avgFailureRate: number;
  totalUsage: number;
  totalIncidents: number;
  /** Change versus the previous equally-long window (0.12 = +12%). */
  deltas: Record<'builds' | 'loadMs' | 'failureRate' | 'usage', number | null>;
}

function summarize(list: MetricSample[]): RangeSummary {
  const count = Math.max(1, list.length);
  const totalBuilds = list.reduce((sum, sample) => sum + sample.builds, 0);
  const totalBuildMinutes = list.reduce((sum, sample) => sum + sample.buildMinutes, 0);
  const avgLoadMs = Math.round(list.reduce((sum, sample) => sum + sample.loadMs, 0) / count);
  const avgFailureRate = Number(
    (list.reduce((sum, sample) => sum + sample.failureRate, 0) / count).toFixed(4),
  );
  const totalUsage = list.reduce((sum, sample) => sum + sample.usage, 0);
  const totalIncidents = list.reduce((sum, sample) => sum + sample.incidents, 0);
  return {
    totalBuilds,
    avgBuildMinutes: Number((totalBuildMinutes / Math.max(1, totalBuilds)).toFixed(2)),
    avgLoadMs,
    avgFailureRate,
    totalUsage,
    totalIncidents,
    deltas: { builds: null, loadMs: null, failureRate: null, usage: null },
  };
}

export function summarizeRange(range: MetricRange, environment: Environment | 'all'): RangeSummary {
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const current = filterByRange(range, environment);
  const summary = summarize(current);
  if (current.length === 0) return summary;

  // Previous window, offset by the same number of days within the 90-day dataset.
  const perDay = 3;
  const total = samples.length;
  const end = total - (environment === 'all' ? 0 : 0);
  void end;
  const allCurrentCount = days * perDay;
  const startIndex = total - allCurrentCount;
  const prevStart = Math.max(0, startIndex - allCurrentCount);
  if (prevStart >= startIndex) return summary;
  const previous = samples
    .slice(prevStart, startIndex)
    .filter((sample) => environment === 'all' || sample.environment === environment);
  if (previous.length === 0) return summary;
  const prev = summarize(previous);

  const delta = (next: number, before: number): number | null =>
    before === 0 ? null : (next - before) / before;
  summary.deltas = {
    builds: delta(summary.totalBuilds, prev.totalBuilds),
    loadMs: delta(summary.avgLoadMs, prev.avgLoadMs),
    failureRate: delta(summary.avgFailureRate, prev.avgFailureRate),
    usage: delta(summary.totalUsage, prev.totalUsage),
  };
  return summary;
}

/** Daily aggregates for charting, independent of environment when 'all'. */
export interface DailyPoint {
  date: string;
  builds: number;
  buildMinutes: number;
  loadMs: number;
  failureRate: number;
  usage: number;
  incidents: number;
}

export function dailySeries(range: MetricRange, environment: Environment | 'all'): DailyPoint[] {
  const rows = filterByRange(range, environment);
  const byDate = new Map<string, DailyPoint>();
  for (const row of rows) {
    const existing = byDate.get(row.date);
    if (!existing) {
      byDate.set(row.date, {
        date: row.date,
        builds: row.builds,
        buildMinutes: row.buildMinutes,
        loadMs: row.loadMs,
        failureRate: row.failureRate,
        usage: row.usage,
        incidents: row.incidents,
      });
    } else {
      existing.builds += row.builds;
      existing.buildMinutes += row.buildMinutes;
      existing.loadMs = Math.round((existing.loadMs + row.loadMs) / 2);
      existing.failureRate = Number(((existing.failureRate + row.failureRate) / 2).toFixed(4));
      existing.usage += row.usage;
      existing.incidents += row.incidents;
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Per-environment comparison for the selected range. */
export function environmentComparison(
  range: MetricRange,
): Array<{ environment: Environment; summary: RangeSummary }> {
  return ENVIRONMENTS.map((environment) => ({
    environment,
    summary: summarizeRange(range, environment),
  }));
}

/* ---------------------------------------------------------------------------
 * Release activity, project completion, team workload and app usage
 * ------------------------------------------------------------------------- */

export interface InsightsRelease {
  id: string;
  application: string;
  version: string;
  environment: Environment;
  date: string;
  durationSeconds: number;
  outcome: 'succeeded' | 'failed';
  notes: string;
}

export const releaseActivity: InsightsRelease[] = [
  {
    id: 'r-1',
    application: 'Workspace Hub',
    version: '1.4.0',
    environment: 'local',
    date: '2026-12-29',
    durationSeconds: 348,
    outcome: 'succeeded',
    notes: 'Publishes task events to the host bus.',
  },
  {
    id: 'r-2',
    application: 'Incident Desk',
    version: '1.2.0',
    environment: 'local',
    date: '2026-12-29',
    durationSeconds: 312,
    outcome: 'succeeded',
    notes: 'Adds scenario presets and lifecycle events.',
  },
  {
    id: 'r-3',
    application: 'Engineering Insights',
    version: '1.1.0',
    environment: 'local',
    date: '2026-12-29',
    durationSeconds: 301,
    outcome: 'succeeded',
    notes: 'CSV export and environment comparison.',
  },
  {
    id: 'r-4',
    application: 'Workspace Hub',
    version: '1.3.0',
    environment: 'local',
    date: '2026-12-15',
    durationSeconds: 351,
    outcome: 'succeeded',
    notes: 'Activity timeline and project health.',
  },
  {
    id: 'r-5',
    application: 'Workspace Hub',
    version: '1.2.0',
    environment: 'staging',
    date: '2026-12-03',
    durationSeconds: 336,
    outcome: 'succeeded',
    notes: 'Board filters and task search.',
  },
  {
    id: 'r-6',
    application: 'Incident Desk',
    version: '1.1.0',
    environment: 'staging',
    date: '2026-12-01',
    durationSeconds: 305,
    outcome: 'succeeded',
    notes: 'Runbook references and resolution workflow.',
  },
  {
    id: 'r-7',
    application: 'Workspace Hub',
    version: '1.1.0',
    environment: 'local',
    date: '2026-11-21',
    durationSeconds: 342,
    outcome: 'succeeded',
    notes: 'Workload view, reminders and archiving.',
  },
  {
    id: 'r-8',
    application: 'Engineering Insights',
    version: '1.0.0',
    environment: 'local',
    date: '2026-11-12',
    durationSeconds: 287,
    outcome: 'succeeded',
    notes: 'Initial release: release activity and build trends.',
  },
  {
    id: 'r-9',
    application: 'Incident Desk',
    version: '1.0.0',
    environment: 'local',
    date: '2026-11-08',
    durationSeconds: 298,
    outcome: 'succeeded',
    notes: 'Initial release: severity triage and timeline.',
  },
  {
    id: 'r-10',
    application: 'Workspace Hub',
    version: '1.0.0',
    environment: 'local',
    date: '2026-11-04',
    durationSeconds: 310,
    outcome: 'succeeded',
    notes: 'Initial release: project overview and kanban board.',
  },
  {
    id: 'r-11',
    application: 'Incident Desk',
    version: '1.0.1',
    environment: 'staging',
    date: '2026-11-09',
    durationSeconds: 204,
    outcome: 'failed',
    notes: 'Build failed: missing shared dependency declaration.',
  },
  {
    id: 'r-12',
    application: 'Engineering Insights',
    version: '1.1.0-rc.1',
    environment: 'staging',
    date: '2026-12-18',
    durationSeconds: 290,
    outcome: 'failed',
    notes: 'Rejected by release check: CSV export truncated large ranges.',
  },
];

export const projectCompletion: Array<{ project: string; completed: number; total: number }> = [
  { project: 'Checkout refinement', completed: 1, total: 6 },
  { project: 'Platform migration', completed: 1, total: 5 },
  { project: 'Customer onboarding', completed: 0, total: 4 },
];

export const teamWorkload: Array<{ name: string; open: number; points: number }> = [
  { name: 'Maya Chen', open: 2, points: 5 },
  { name: 'Jonas Weber', open: 3, points: 6 },
  { name: 'Priya Nair', open: 2, points: 3 },
  { name: 'Leo Martins', open: 2, points: 3 },
  { name: 'Sofia Rahman', open: 2, points: 5 },
  { name: 'Elena Rossi', open: 2, points: 3 },
  { name: 'Tom Becker', open: 2, points: 3 },
];

export const applicationUsage: Array<{ application: string; sessions: number }> = [
  { application: 'Workspace Hub', sessions: 4820 },
  { application: 'Incident Desk', sessions: 2140 },
  { application: 'Engineering Insights', sessions: 1680 },
];

/** CSV export of the current daily series. Uses CRLF and quotes as RFC 4180 expects. */
export function toCsv(points: DailyPoint[]): string {
  const header = [
    'date',
    'builds',
    'build_minutes',
    'load_ms',
    'failure_rate',
    'usage',
    'incidents',
  ];
  const lines = [header.join(',')];
  for (const point of points) {
    lines.push(
      [
        point.date,
        point.builds,
        point.buildMinutes.toFixed(1),
        point.loadMs,
        point.failureRate.toFixed(4),
        point.usage,
        point.incidents,
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}
