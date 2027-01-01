import type { RemoteStatus } from '@modulemesh/contracts';
import { federationManager } from './manager';
import { useEventStore } from '../stores/events';

/**
 * Watches the federation manager and publishes `remote.status.changed` on the typed
 * event bus whenever a remote's runtime status actually changes. Mounted once from the
 * host entry so the event history has a complete record of runtime transitions, and so
 * the Overview activity feed reflects real load attempts.
 */
export function bridgeRemoteStatusToEvents(): () => void {
  const lastKnown = new Map<string, RemoteStatus>();

  const sync = (): void => {
    const snapshots = federationManager.getAllSnapshots();
    for (const [remoteId, snapshot] of Object.entries(snapshots)) {
      const previous = lastKnown.get(remoteId);
      if (previous === snapshot.status) continue;
      lastKnown.set(remoteId, snapshot.status);
      // Only transitions worth recording. `not-registered` is the absence of state.
      if (snapshot.status === 'not-registered') continue;
      useEventStore.getState().tryPublish({
        type: 'remote.status.changed',
        payload: { remoteId, status: snapshot.status },
        source: 'host',
        destination: 'all',
      });
    }
  };

  sync();
  return federationManager.subscribe(sync);
}
