import { useSyncExternalStore } from 'react';
import type { RemoteSnapshot } from '@modulemesh/contracts';
import { federationManager } from './manager';

const NOT_REGISTERED: RemoteSnapshot = { status: 'not-registered', generation: 0 };

/**
 * Subscribe to one remote's runtime snapshot. `getSnapshot` returns the manager's own
 * immutable snapshot object, so React's referential equality check is stable.
 */
export function useRemoteSnapshot(remoteId: string): RemoteSnapshot {
  return useSyncExternalStore(
    federationManager.subscribe,
    () => federationManager.getRemoteStatus(remoteId),
    () => NOT_REGISTERED,
  );
}

/** Subscribe to all remote snapshots (for dashboards and diagnostics). */
export function useAllRemoteSnapshots(): Record<string, RemoteSnapshot> {
  return useSyncExternalStore(
    federationManager.subscribe,
    () => federationManager.getAllSnapshots(),
    () => ({}),
  );
}

/** Load measurements change with snapshots; recompute on every notification. */
export function useLoadMeasurements(remoteId?: string) {
  return useSyncExternalStore(
    federationManager.subscribe,
    () => federationManager.getMeasurements(remoteId),
    () => [],
  );
}
