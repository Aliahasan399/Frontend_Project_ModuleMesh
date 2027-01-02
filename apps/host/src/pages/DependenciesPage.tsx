import { useMemo, useState } from 'react';
import { CheckCircle2, CircleAlert, CircleHelp, CircleX, PackageSearch } from 'lucide-react';
import {
  analyzeDependencies,
  HOST_SHARED_DEPENDENCIES,
  type CompatibilityStatus,
} from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { Alert, Badge, Card, EmptyState, PageHeader, Segmented } from '../components/ui';
import shared from './pages.module.css';

const STATUS_TONE: Record<CompatibilityStatus, 'accent' | 'danger' | 'warn' | 'info' | 'neutral'> =
  {
    compatible: 'accent',
    incompatible: 'danger',
    missing: 'warn',
    unshared: 'info',
    unknown: 'neutral',
  };

const STATUS_LABEL: Record<CompatibilityStatus, string> = {
  compatible: 'Compatible',
  incompatible: 'Incompatible',
  missing: 'Missing',
  unshared: 'Host not sharing',
  unknown: 'Unknown',
};

export default function DependenciesPage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const [filter, setFilter] = useState<'all' | 'issues'>('all');
  const findings = useMemo(() => analyzeDependencies(remotes, HOST_SHARED_DEPENDENCIES), [remotes]);
  const visible =
    filter === 'issues' ? findings.filter((finding) => finding.severity !== 'info') : findings;

  const incompatible = findings.filter((finding) => finding.status === 'incompatible').length;
  const missing = findings.filter((finding) => finding.status === 'missing').length;
  const compatiblePkgs = findings.filter((finding) => finding.status === 'compatible').length;

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Dependency Inspector"
        description="Compatibility analysis of shared libraries using declared metadata only. The host provides these versions; remotes declare what they need. Nothing here inspects a remote's actual bundle."
        actions={
          <Segmented
            label="Filter dependency findings"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `All (${findings.length})` },
              { value: 'issues', label: 'Issues only' },
            ]}
          />
        }
      />

      <Alert tone="info" icon={<CircleHelp size={16} />} title="How this analysis works">
        <p>
          Each package is compared as a caret range against the host's shared version. A remote
          declaring React 18.3.1 while the host provides 19.3.1 as a singleton is marked
          incompatible: it cannot share the host&apos;s instance. A package the remote does not
          declare is marked missing — at runtime it would bundle its own copy.
        </p>
      </Alert>

      <section className={shared.statGrid} aria-label="Dependency summary">
        <div className={shared.stat}>
          <span className={shared.statLabel}>Packages analysed</span>
          <span className={shared.statValue}>{findings.length}</span>
          <span className={shared.statHint}>Across {remotes.length} remotes</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Incompatible</span>
          <span
            className={shared.statValue}
            style={{ color: incompatible > 0 ? 'var(--mm-danger)' : undefined }}
          >
            {incompatible}
          </span>
          <span className={shared.statHint}>Cannot share the host instance</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Missing declarations</span>
          <span className={shared.statValue}>{missing}</span>
          <span className={shared.statHint}>Remote does not declare it as shared</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Compatible</span>
          <span className={shared.statValue}>{compatiblePkgs}</span>
          <span className={shared.statHint}>May share the host provider</span>
        </div>
      </section>

      {findings.length === 0 ? (
        <Card>
          <EmptyState
            icon={<PackageSearch size={18} />}
            title="Nothing to analyse"
            description="Register remotes with dependency declarations to see compatibility findings."
          />
        </Card>
      ) : (
        <div className={shared.stack}>
          {visible.map((finding) => (
            <Card
              key={finding.packageName}
              title={<span className={shared.mono}>{finding.packageName}</span>}
              subtitle={`Host provides ${finding.hostVersion ?? 'nothing'}${finding.hostSingleton ? ' as a singleton' : ''}`}
              actions={
                <Badge tone={STATUS_TONE[finding.status]} dot>
                  {STATUS_LABEL[finding.status]}
                </Badge>
              }
            >
              <div className={shared.tableWrap}>
                <table className={shared.table}>
                  <thead>
                    <tr>
                      <th scope="col">Remote</th>
                      <th scope="col">Requested</th>
                      <th scope="col">Singleton declared</th>
                      <th scope="col">Status</th>
                      <th scope="col">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {finding.remotes.map((remote) => (
                      <tr key={remote.remoteId}>
                        <th scope="row">
                          {remote.remoteDisplayName}{' '}
                          <span className={shared.faint}>({remote.remoteId})</span>
                        </th>
                        <td className={shared.mono}>{remote.requestedVersion ?? '—'}</td>
                        <td>{remote.singleton ? 'Yes' : 'No'}</td>
                        <td>
                          <Badge tone={STATUS_TONE[remote.status]}>
                            {STATUS_LABEL[remote.status]}
                          </Badge>
                        </td>
                        <td className={shared.muted}>{remote.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p
                className={shared.muted}
                style={{
                  marginTop: 12,
                  display: 'flex',
                  gap: 8,
                  alignItems: 'flex-start',
                  fontSize: 13,
                }}
              >
                {finding.severity === 'error' ? (
                  <CircleX
                    size={15}
                    style={{ color: 'var(--mm-danger)', flex: 'none', marginTop: 2 }}
                    aria-hidden="true"
                  />
                ) : finding.severity === 'warning' ? (
                  <CircleAlert
                    size={15}
                    style={{ color: 'var(--mm-warn)', flex: 'none', marginTop: 2 }}
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    size={15}
                    style={{ color: 'var(--mm-accent)', flex: 'none', marginTop: 2 }}
                    aria-hidden="true"
                  />
                )}
                <span>
                  <strong>Recommendation.</strong> {finding.recommendation}
                </span>
              </p>
            </Card>
          ))}
          {visible.length === 0 ? (
            <Card>
              <EmptyState
                title="No dependency issues"
                description="Every declared shared dependency is compatible with the host. Switch the filter to All to see the full matrix."
              />
            </Card>
          ) : null}
        </div>
      )}

      <Card
        title="Host shared configuration"
        subtitle="What the host actually declares in its federation config (singletons that preserve shared React context and router context)"
      >
        <div className={shared.tableWrap}>
          <table className={shared.table}>
            <thead>
              <tr>
                <th scope="col">Package</th>
                <th scope="col">Host version</th>
                <th scope="col">Singleton</th>
                <th scope="col">Why it is shared</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(HOST_SHARED_DEPENDENCIES).map(([name, config]) => (
                <tr key={name}>
                  <th scope="row" className={shared.mono}>
                    {name}
                  </th>
                  <td>{config.version}</td>
                  <td>{config.singleton ? 'Yes' : 'No'}</td>
                  <td className={shared.muted}>
                    {name === 'react-router'
                      ? 'One router context: host-owned navigation must be the same instance inside remotes.'
                      : 'A single React runtime: two copies break hooks and context.'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
          Deliberately not shared: zustand (each application keeps an isolated store), lucide-react
          (tree-shaken icons per bundle), zod (each app validates its own persisted data).
        </p>
      </Card>
    </div>
  );
}
