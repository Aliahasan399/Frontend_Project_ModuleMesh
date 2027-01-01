import { useSyncExternalStore } from 'react';
import type { RemoteSnapshot } from '@modulemesh/contracts';
import { federationManager } from './manager';

// Stable identities: useSyncExternalStore compares snapshots with Object.is, so any
// fallback returned from getServerSnapshot must be created once, not on every call.
const NOT_REGISTERED: RemoteSnapshot = { status: 'not-registered', generation: 0 };
const NO_SNAPSHOTS: Record<string, RemoteSnapshot> = {};
const NO_MEASUREMENTS: never[] = [];

/**
 * Subscribe to one remote's runtime snapshot. The manager returns the same object
 * until that remote's state actually changes.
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
    () => NO_SNAPSHOTS,
  );
}

/** Load measurements change with snapshots; the manager caches them until invalidation. */
export function useLoadMeasurements(remoteId?: string) {
  return useSyncExternalStore(
    federationManager.subscribe,
    () => federationManager.getMeasurements(remoteId),
    () => NO_MEASUREMENTS,
  );
}
