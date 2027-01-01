import { useLocation } from 'react-router';
import { useRegistryStore } from '../stores/registry';
import { RemoteOutlet } from '../components/RemoteOutlet';
import { Card, EmptyState, PageHeader } from '../components/ui';
import { Boxes } from 'lucide-react';

/**
 * Host-owned page wrapper for a routed remote application. The remote component
 * supplies everything inside the page; the host only chooses which remote owns the
 * current URL namespace and passes the remaining path down.
 *
 * Routing boundary: the host owns the single BrowserRouter and the top-level pathname.
 * Remotes never create their own router; they read `routePath` and call `onNavigate`.
 */
export default function RemoteRoutePage({ remoteId }: { remoteId: string }) {
  const location = useLocation();
  const remote = useRegistryStore((state) => state.remotes.find((item) => item.id === remoteId));

  if (!remote) {
    return (
      <>
        <PageHeader title="Application not registered" />
        <Card>
          <EmptyState
            icon={<Boxes size={18} />}
            title={`No remote with id "${remoteId}" is in the registry`}
            description="It may have been removed. Register it again from the Application Registry or reset the demo environment in Settings."
          />
        </Card>
      </>
    );
  }

  const moduleName = remote.exposedModules[0] ?? './App';

  return (
    <div key={remote.id}>
      <RemoteOutlet remote={remote} moduleName={moduleName} routePath={location.pathname} />
    </div>
  );
}
