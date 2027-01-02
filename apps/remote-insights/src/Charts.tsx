import type { DailyPoint } from './data';
import styles from './styles.module.css';

interface SeriesConfig {
  key: keyof Omit<DailyPoint, 'date'>;
  label: string;
  color: string;
  format: (value: number) => string;
}

/**
 * Lightweight SVG line chart. No charting dependency: the dataset is at most 90 points,
 * so a plain polyline is smaller and easier to reason about than a chart library. The
 * figure exposes a caption and the data table below it is the textual alternative.
 */
export function LineChart({
  data,
  series,
  height = 180,
  caption,
}: {
  data: DailyPoint[];
  series: SeriesConfig[];
  height?: number;
  caption: string;
}) {
  const width = 640;
  const padding = { top: 12, right: 12, bottom: 22, left: 44 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const values = series.flatMap((item) => data.map((point) => point[item.key]));
  if (data.length === 0 || values.length === 0) {
    return <p className={styles.chartEmpty}>No data for the selected filters.</p>;
  }
  const max = Math.max(...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;

  const x = (index: number): number =>
    padding.left + (data.length === 1 ? innerW / 2 : (index / (data.length - 1)) * innerW);
  const y = (value: number): number => padding.top + innerH - ((value - min) / span) * innerH;

  const tickIndexes = [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];
  const yTicks = [min, min + span / 2, max];

  return (
    <figure style={{ margin: 0 }}>
      <svg
        className={styles.chart}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={caption}
        preserveAspectRatio="xMidYMid meet"
      >
        {yTicks.map((tick, index) => (
          <g key={index}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--mm-border)"
              strokeWidth="1"
            />
            <text
              x={padding.left - 6}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="10"
              fill="var(--mm-faint)"
            >
              {series[0]!.format(tick)}
            </text>
          </g>
        ))}
        {tickIndexes.map((index) => {
          const point = data[index];
          if (!point) return null;
          return (
            <text
              key={index}
              x={x(index)}
              y={height - 6}
              textAnchor={index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle'}
              fontSize="10"
              fill="var(--mm-faint)"
            >
              {point.date.slice(5)}
            </text>
          );
        })}
        {series.map((item) => {
          const points = data
            .map((point, index) => `${x(index).toFixed(1)},${y(point[item.key]).toFixed(1)}`)
            .join(' ');
          return (
            <polyline
              key={item.key}
              points={points}
              fill="none"
              stroke={item.color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <figcaption className={styles.legend}>
        {series.map((item) => (
          <span key={item.key} className={styles.legendItem}>
            <span
              className={styles.legendSwatch}
              style={{ background: item.color }}
              aria-hidden="true"
            />
            {item.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** Horizontal bar list used for environment comparisons, project completion and usage. */
export function BarList({
  items,
  format = (value) => String(value),
}: {
  items: Array<{ label: string; value: number; color?: string }>;
  format?: (value: number) => string;
}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className={styles.barList}>
      {items.map((item) => (
        <div key={item.label} className={styles.barRow}>
          <span className={styles.barLabel} title={item.label}>
            {item.label}
          </span>
          <div
            className={styles.barTrack}
            role="img"
            aria-label={`${item.label}: ${format(item.value)}`}
          >
            <div
              className={styles.barFill}
              style={{ width: `${Math.max(2, (item.value / max) * 100)}%`, background: item.color }}
            />
          </div>
          <span className={styles.barValue}>{format(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Sparkline({
  values,
  color = 'var(--mm-accent)',
}: {
  values: number[];
  color?: string;
}) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values
    .map(
      (value, index) =>
        `${(index / (values.length - 1)) * 100},${24 - ((value - min) / span) * 22}`,
    )
    .join(' ');
  return (
    <svg
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      width="64"
      height="18"
      aria-hidden="true"
      focusable="false"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
