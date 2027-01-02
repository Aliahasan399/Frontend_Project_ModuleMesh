import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Minus, Plus, RotateCcw, Search, Waypoints } from 'lucide-react';
import { useRegistryStore } from '../stores/registry';
import type { RemoteConfig } from '@modulemesh/contracts';
import { useAllRemoteSnapshots } from '../federation/useRemote';
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select } from '../components/ui';
import { formatBytesKb, formatMs } from '../lib/format';
import shared from './pages.module.css';
import styles from './ArchitecturePage.module.css';

interface GraphNode {
  id: string;
  label: string;
  kind: 'host' | 'remote' | 'package' | 'bus';
  x: number;
  y: number;
  detail: string;
  remoteId?: string;
}

const COLORS = {
  host: { fill: 'var(--mm-accent-soft)', stroke: 'var(--mm-accent)', text: 'var(--mm-accent)' },
  remote: { fill: 'var(--mm-info-soft)', stroke: 'var(--mm-info)', text: 'var(--mm-info)' },
  package: { fill: 'var(--mm-violet-soft)', stroke: 'var(--mm-violet)', text: 'var(--mm-violet)' },
  bus: { fill: 'var(--mm-warn-soft)', stroke: 'var(--mm-warn)', text: 'var(--mm-warn)' },
};

export default function ArchitecturePage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const snapshots = useAllRemoteSnapshots();
  const [selectedId, setSelectedId] = useState('host');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | GraphNode['kind']>('all');
  const [scale, setScale] = useState(1);
  const [showPackages, setShowPackages] = useState(true);
  const [showEvents, setShowEvents] = useState(true);

  const nodes = useMemo<GraphNode[]>(() => {
    const result: GraphNode[] = [
      {
        id: 'host',
        label: 'ModuleMesh host',
        kind: 'host',
        x: 340,
        y: 220,
        detail:
          'Host shell · React 19 · Vite 8 · owns routing, registry, federation runtime and event boundary',
      },
    ];
    remotes.forEach((remote, index) => {
      result.push({
        id: remote.id,
        label: remote.displayName,
        kind: 'remote',
        x: 90 + index * 250,
        y: 55,
        remoteId: remote.id,
        detail: `${remote.buildTool} · v${remote.version} · ${remote.owner} · ${remote.enabled ? 'enabled' : 'disabled'} · ${snapshots[remote.id]?.status ?? 'not registered'}`,
      });
    });
    if (showPackages) {
      result.push(
        {
          id: 'react',
          label: 'React 19',
          kind: 'package',
          x: 70,
          y: 370,
          detail: 'Shared singleton · react + react-dom · version provided by host',
        },
        {
          id: 'router',
          label: 'React Router',
          kind: 'package',
          x: 300,
          y: 370,
          detail: 'Shared singleton · one router context for host-owned navigation',
        },
        {
          id: 'tokens',
          label: 'Design tokens',
          kind: 'package',
          x: 530,
          y: 370,
          detail: 'CSS custom properties · the only intentional global styling surface',
        },
      );
    }
    if (showEvents) {
      result.push({
        id: 'event-bus',
        label: 'Typed event bus',
        kind: 'bus',
        x: 720,
        y: 220,
        detail:
          'Zod-validated messages · host owns publication and persistence · no direct remote imports',
      });
    }
    return result;
  }, [remotes, snapshots, showPackages, showEvents]);

  const filteredNodes = nodes.filter((node) => {
    if (filter !== 'all' && node.kind !== filter) return false;
    return !query || `${node.label} ${node.detail}`.toLowerCase().includes(query.toLowerCase());
  });
  const selected = nodes.find((node) => node.id === selectedId) ?? nodes[0];

  const remoteNodes = nodes.filter((node) => node.kind === 'remote');
  const packageNodes = nodes.filter((node) => node.kind === 'package');
  const busNode = nodes.find((node) => node.kind === 'bus');

  const resetView = (): void => {
    setScale(1);
    setQuery('');
    setFilter('all');
    setSelectedId('host');
  };

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Architecture Map"
        description="A live view of the registry, runtime loading relationships, shared dependencies and communication boundary."
        actions={
          <Badge tone="info" dot>
            {remotes.length} remotes from registry
          </Badge>
        }
      />

      {remotes.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Waypoints size={18} />}
            title="No applications registered"
            description="Register a remote to populate the architecture map."
          />
        </Card>
      ) : (
        <div className={styles.layout}>
          <Card
            title="System graph"
            subtitle="Select a node to inspect its current metadata. Use the controls to explore the map."
            actions={
              <>
                <Button
                  size="sm"
                  onClick={() => setScale((value) => Math.min(1.6, value + 0.1))}
                  aria-label="Zoom in"
                >
                  <Plus size={13} />
                </Button>
                <Button
                  size="sm"
                  onClick={() => setScale((value) => Math.max(0.65, value - 0.1))}
                  aria-label="Zoom out"
                >
                  <Minus size={13} />
                </Button>
                <Button size="sm" onClick={resetView} icon={<RotateCcw size={12} />}>
                  Reset
                </Button>
              </>
            }
          >
            <div className={styles.toolbar}>
              <div className={styles.search}>
                <Search size={14} aria-hidden="true" />
                <Input
                  aria-label="Search architecture nodes"
                  placeholder="Search nodes…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <Select
                aria-label="Filter node type"
                value={filter}
                onChange={(event) => setFilter(event.target.value as typeof filter)}
              >
                <option value="all">All layers</option>
                <option value="remote">Applications</option>
                <option value="package">Shared packages</option>
                <option value="bus">Communication</option>
                <option value="host">Host</option>
              </Select>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={showPackages}
                  onChange={(event) => setShowPackages(event.target.checked)}
                />{' '}
                Packages
              </label>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={showEvents}
                  onChange={(event) => setShowEvents(event.target.checked)}
                />{' '}
                Events
              </label>
            </div>
            <div
              className={styles.canvas}
              aria-label="Architecture diagram. Use tab to focus nodes."
            >
              <svg
                viewBox="0 0 850 470"
                role="img"
                aria-label="ModuleMesh host and remote application architecture"
                style={{ transform: `scale(${scale})`, transformOrigin: 'center', minWidth: 650 }}
              >
                <defs>
                  <marker
                    id="arrow"
                    markerWidth="8"
                    markerHeight="8"
                    refX="7"
                    refY="3"
                    orient="auto"
                  >
                    <path d="M0,0 L0,6 L7,3 z" fill="var(--mm-border-strong)" />
                  </marker>
                </defs>
                {remoteNodes.map((node) => (
                  <line
                    key={`edge-${node.id}`}
                    x1={node.x + 58}
                    y1={node.y + 48}
                    x2={398}
                    y2={220}
                    stroke="var(--mm-info)"
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                    markerEnd="url(#arrow)"
                  />
                ))}
                {packageNodes.map((node) => (
                  <line
                    key={`edge-${node.id}`}
                    x1={398}
                    y1={262}
                    x2={node.x + 58}
                    y2={node.y}
                    stroke="var(--mm-violet)"
                    strokeOpacity="0.45"
                    strokeDasharray="4 4"
                    strokeWidth="1.5"
                  />
                ))}
                {busNode ? (
                  <>
                    <line
                      x1={455}
                      y1={241}
                      x2={busNode.x}
                      y2={busNode.y + 22}
                      stroke="var(--mm-warn)"
                      strokeWidth="1.5"
                      strokeDasharray="5 4"
                    />
                    <line
                      x1={remoteNodes[0]?.x ?? 0}
                      y1={(remoteNodes[0]?.y ?? 0) + 70}
                      x2={busNode.x}
                      y2={busNode.y + 22}
                      stroke="var(--mm-warn)"
                      strokeOpacity="0.35"
                      strokeWidth="1"
                      strokeDasharray="3 4"
                    />
                  </>
                ) : null}
                {filteredNodes.map((node) => {
                  const color = COLORS[node.kind];
                  const width = node.kind === 'host' ? 170 : node.kind === 'bus' ? 150 : 150;
                  const height = node.kind === 'host' ? 62 : 54;
                  const x = node.kind === 'host' ? node.x - 85 : node.x;
                  const y = node.kind === 'host' ? node.y - 31 : node.y;
                  const active = selectedId === node.id;
                  return (
                    <g
                      key={node.id}
                      tabIndex={0}
                      role="button"
                      aria-label={`${node.label}: ${node.detail}`}
                      aria-pressed={active}
                      onClick={() => setSelectedId(node.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setSelectedId(node.id);
                        }
                      }}
                      className={styles.node}
                    >
                      <rect
                        x={x}
                        y={y}
                        width={width}
                        height={height}
                        rx="10"
                        fill={color.fill}
                        stroke={active ? color.stroke : 'var(--mm-border-strong)'}
                        strokeWidth={active ? 2 : 1}
                      />
                      <text
                        x={x + width / 2}
                        y={y + 23}
                        textAnchor="middle"
                        fill="var(--mm-text)"
                        fontSize="12"
                        fontWeight="600"
                      >
                        {node.label.slice(0, 22)}
                      </text>
                      <text
                        x={x + width / 2}
                        y={y + 40}
                        textAnchor="middle"
                        fill={color.text}
                        fontSize="10"
                      >
                        {node.kind === 'remote'
                          ? (snapshots[node.remoteId ?? '']?.status ?? 'not loaded')
                          : node.kind}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className={styles.legend}>
              <span>
                <i className={styles.legendHost} /> Host / orchestration
              </span>
              <span>
                <i className={styles.legendRemote} /> Independent remotes
              </span>
              <span>
                <i className={styles.legendPackage} /> Shared package
              </span>
              <span>
                <i className={styles.legendBus} /> Typed event boundary
              </span>
            </div>
          </Card>

          <Card title="Node details" subtitle={selected?.label ?? 'Select a node'}>
            {selected ? (
              <NodeDetails
                node={selected}
                remote={remotes.find((remote) => remote.id === selected.remoteId)}
                snapshot={selected.remoteId ? snapshots[selected.remoteId] : undefined}
              />
            ) : (
              <p className={shared.muted}>No node selected.</p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

function NodeDetails({
  node,
  remote,
  snapshot,
}: {
  node: GraphNode;
  remote?: RemoteConfig;
  snapshot?: ReturnType<typeof useAllRemoteSnapshots>[string];
}) {
  if (!remote)
    return (
      <>
        <Badge tone={node.kind === 'host' ? 'accent' : node.kind === 'bus' ? 'warn' : 'violet'}>
          {node.kind}
        </Badge>
        <p className={styles.details}>{node.detail}</p>
        {node.kind === 'host' ? (
          <dl className={shared.dl}>
            <div className={shared.dlRow}>
              <dt>Build tool</dt>
              <dd>Vite 8</dd>
            </div>
            <div className={shared.dlRow}>
              <dt>Routing</dt>
              <dd>Single host BrowserRouter</dd>
            </div>
            <div className={shared.dlRow}>
              <dt>Runtime</dt>
              <dd>Module Federation enhanced runtime</dd>
            </div>
          </dl>
        ) : null}
      </>
    );
  return (
    <>
      <div className={styles.detailHead}>
        <Badge
          tone={
            snapshot?.status === 'loaded'
              ? 'accent'
              : snapshot?.status === 'failed'
                ? 'danger'
                : 'info'
          }
          dot
        >
          {snapshot?.status ?? 'not loaded'}
        </Badge>
        <Badge>{remote.environment}</Badge>
      </div>
      <p className={styles.details}>{remote.description}</p>
      <dl className={shared.dl}>
        <div className={shared.dlRow}>
          <dt>Owner</dt>
          <dd>{remote.owner}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Build tool</dt>
          <dd>{remote.buildTool}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Version</dt>
          <dd>{remote.version}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Entry</dt>
          <dd className={shared.mono}>{remote.entry}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Exposed modules</dt>
          <dd>{remote.exposedModules.join(', ')}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Routes</dt>
          <dd>{remote.routes.join(', ') || '—'}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Dependencies</dt>
          <dd>
            {Object.entries(remote.dependencies)
              .map(([name, version]) => `${name}@${version}`)
              .join(', ') || 'Not declared'}
          </dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Bundle size</dt>
          <dd>{formatBytesKb(remote.bundleSizeKb)}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Build duration</dt>
          <dd>{formatMs(remote.buildDurationMs)}</dd>
        </div>
        <div className={shared.dlRow}>
          <dt>Load duration</dt>
          <dd>{snapshot?.durationMs ? formatMs(snapshot.durationMs) : '—'}</dd>
        </div>
      </dl>
      <Link to={`/playground?remote=${remote.id}`}>Open in Runtime Playground →</Link>
    </>
  );
}
