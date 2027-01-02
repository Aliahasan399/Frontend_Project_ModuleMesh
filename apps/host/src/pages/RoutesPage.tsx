import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertTriangle, ArrowRight, Route as RouteIcon } from 'lucide-react';
import {
  detectRouteConflicts,
  extractNamespace,
  namespaceOfRemote,
  routeOwnership,
} from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { Alert, Badge, Button, Card, EmptyState, PageHeader } from '../components/ui';
import shared from './pages.module.css';
import styles from './RoutesPage.module.css';

/** Routes owned by the host itself. Used to demonstrate cross-type conflicts. */
const HOST_ROUTES = [
  '/',
  '/architecture',
  '/registry',
  '/playground',
  '/dependencies',
  '/events',
  '/isolation',
  '/routes',
  '/releases',
  '/diagnostics',
  '/docs',
  '/settings',
];

export default function RoutesPage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const navigate = useNavigate();
  const conflicts = useMemo(() => detectRouteConflicts(remotes), [remotes]);
  const ownership = useMemo(() => routeOwnership(remotes), [remotes]);

  const hostConflicts = useMemo(
    () =>
      ownership.filter((entry) =>
        HOST_ROUTES.some((route) => entry.path === route || entry.path.startsWith(`${route}/`)),
      ),
    [ownership],
  );

  // Walk the host's matching rules for a typed path.
  const [probe, setProbe] = useState('/workspace/projects');
  const matched = useMemo(
    () =>
      remotes
        .filter((remote) => remote.enabled)
        .find(
          (remote) =>
            remote.routes.some(
              (route) => probe === route || probe.startsWith(`${route.replace(/\/+$/, '')}/`),
            ) || extractNamespace(probe) === namespaceOfRemote(remote),
        ),
    [probe, remotes],
  );
  const probeIsHost = HOST_ROUTES.some((route) => probe === route);

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Route Sandbox"
        description="How the host maps URL namespaces to independently built applications, without multiple routers fighting over browser history."
      />

      <Alert tone="info" title="Routing boundary">
        <p>
          The host owns the single BrowserRouter and the top-level path. Each remote is mounted
          under its own namespace (e.g. /workspace) and receives the remaining path as a prop.
          Remotes never create their own router; navigation goes through the host callback. This
          keeps back/forward, refresh and direct links consistent.
        </p>
      </Alert>

      <div className={shared.grid2}>
        <Card
          title="Route lookup sandbox"
          subtitle="Type a path to see which application the host would render"
        >
          <label className={styles.srOnly} htmlFor="route-probe">
            Path to test
          </label>
          <input
            id="route-probe"
            className={styles.input}
            value={probe}
            onChange={(event) => setProbe(event.target.value)}
            placeholder="/incidents/INC-2042"
          />
          <div className={styles.result}>
            {probeIsHost ? (
              <Badge tone="accent">Host control-plane route</Badge>
            ) : matched ? (
              <>
                <Badge tone="info">Remote · {matched.displayName}</Badge>
                <span className={styles.resultPath}>{probe}</span>
                <Button size="sm" onClick={() => navigate(probe)} icon={<ArrowRight size={13} />}>
                  Open this route
                </Button>
              </>
            ) : (
              <Badge tone="neutral">Unknown path → host 404 fallback</Badge>
            )}
          </div>
          <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
            Try /workspace/projects, /incidents/INC-2042, /insights/releases, or a path you expect
            to be unknown.
          </p>
        </Card>

        <Card
          title="Direct navigation & refresh"
          subtitle="Known entry points you can open directly or reload"
        >
          <div className={styles.links}>
            {[
              '/workspace',
              '/workspace/projects',
              '/incidents',
              '/incidents/INC-2042',
              '/insights',
              '/insights/releases',
            ].map((path) => (
              <Link key={path} to={path} className={styles.link}>
                <RouteIcon size={13} aria-hidden="true" />
                {path}
              </Link>
            ))}
          </div>
          <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
            Because navigation uses the History API, the preview server must support SPA fallback
            (Vite preview does by default). On a static host, configure a rewrite to index.html.
          </p>
        </Card>
      </div>

      <Card
        title="Namespace ownership"
        subtitle={`${ownership.length} routes declared across ${remotes.length} registered applications`}
      >
        {ownership.length === 0 ? (
          <EmptyState
            icon={<RouteIcon size={18} />}
            title="No routes declared"
            description="Register remotes with routes to see ownership."
          />
        ) : (
          <div className={shared.tableWrap}>
            <table className={shared.table}>
              <thead>
                <tr>
                  <th scope="col">Path</th>
                  <th scope="col">Namespace</th>
                  <th scope="col">Owner application</th>
                  <th scope="col">Environment</th>
                  <th scope="col">Host-owned?</th>
                </tr>
              </thead>
              <tbody>
                {ownership.map((entry) => (
                  <tr key={`${entry.remoteId}-${entry.path}`}>
                    <th scope="row" className={shared.mono}>
                      {entry.path}
                    </th>
                    <td className={shared.mono}>{extractNamespace(entry.path)}</td>
                    <td>{entry.remoteDisplayName}</td>
                    <td>
                      <Badge>{entry.environment}</Badge>
                    </td>
                    <td>
                      {HOST_ROUTES.some((route) => entry.path === route) ? (
                        <Badge tone="danger">Yes — collision</Badge>
                      ) : (
                        <Badge tone="accent">No</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Conflict detection"
        subtitle="Duplicate routes, out-of-namespace routes and collisions with host paths"
        actions={
          <Badge tone={conflicts.length + hostConflicts.length === 0 ? 'accent' : 'danger'} dot>
            {conflicts.length + hostConflicts.length === 0
              ? 'No conflicts'
              : `${conflicts.length + hostConflicts.length} found`}
          </Badge>
        }
      >
        {conflicts.length === 0 && hostConflicts.length === 0 ? (
          <p className={shared.muted}>
            Every declared remote route lies in its own namespace, no two enabled remotes claim the
            same path, and nothing collides with a host route.
          </p>
        ) : (
          <ul className={shared.list}>
            {conflicts.map((conflict, index) => (
              <li key={`${conflict.kind}-${index}`} className={shared.listItem}>
                <AlertTriangle
                  size={15}
                  className={shared.faint}
                  style={{
                    marginTop: 3,
                    color: conflict.severity === 'error' ? 'var(--mm-danger)' : 'var(--mm-warn)',
                  }}
                  aria-hidden="true"
                />
                <div className={shared.listMain}>
                  <p className={shared.listTitle}>{conflict.message}</p>
                  <p className={shared.listMeta}>
                    <Badge tone={conflict.severity === 'error' ? 'danger' : 'warn'}>
                      {conflict.kind}
                    </Badge>
                    <span className={shared.mono}>{conflict.path}</span>
                  </p>
                </div>
              </li>
            ))}
            {hostConflicts.map((entry) => (
              <li key={`host-${entry.remoteId}-${entry.path}`} className={shared.listItem}>
                <AlertTriangle
                  size={15}
                  style={{ marginTop: 3, color: 'var(--mm-danger)' }}
                  aria-hidden="true"
                />
                <div className={shared.listMain}>
                  <p className={shared.listTitle}>
                    {entry.remoteDisplayName} declares {entry.path}, which the host already uses for
                    a control-plane page.
                  </p>
                  <p className={shared.listMeta}>
                    <Badge tone="danger">host-route-collision</Badge>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
