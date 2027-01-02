import { create } from 'zustand';
import { z } from 'zod';
import type { Environment, Incident, IncidentStatus, Priority } from '@modulemesh/contracts';
import { seedIncidents } from './seed';

/** Incident Desk's own store. Isolated from the host and other remotes; persisted under mm:incidents:*. */
const STORAGE_KEY = 'mm:incidents:data:v1';

const updateSchema = z.object({
  id: z.string(),
  at: z.string(),
  author: z.string(),
  kind: z.enum(['note', 'status', 'resolution']),
  text: z.string(),
});

const incidentSchema = z.object({
  id: z.string(),
  title: z.string(),
  summary: z.string(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  status: z.enum(['open', 'investigating', 'monitoring', 'resolved']),
  assignee: z.string(),
  service: z.string(),
  remoteId: z.string(),
  environment: z.enum(['local', 'staging', 'production']),
  runbook: z.string(),
  scenario: z.string(),
  resolution: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  timeline: z.array(updateSchema),
});

const incidentsSchema = z.array(incidentSchema);

function loadIncidents(): Incident[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(seedIncidents);
    const parsed = incidentsSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Storage unavailable or corrupt — deterministic seed.
  }
  return structuredClone(seedIncidents);
}

function persist(incidents: Incident[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(incidents));
  } catch {
    // Ignore; in-memory state still works for this session.
  }
}

export const RUNBOOKS: Array<{ id: string; title: string; steps: string[] }> = [
  {
    id: 'RB-01',
    title: 'Remote entry unreachable',
    steps: [
      'Confirm the remote preview server is running and listening on the registry entry port.',
      'Open the entry URL directly in a new tab; a 404 or connection refused confirms the server, not the host, is the problem.',
      'Check the Application Registry for a stale entry URL after a port change.',
      'Use Runtime Playground → Retry load once the server responds.',
    ],
  },
  {
    id: 'RB-02',
    title: 'Shared dependency mismatch',
    steps: [
      'Open Dependency Inspector and find the package marked incompatible.',
      'Align the remote sharedDependencies version with the host version or remove it from shared deliberately.',
      'Rebuild and redeploy the remote.',
      'Verify the load succeeds without an invalid hook call in the console.',
    ],
  },
  {
    id: 'RB-03',
    title: 'Exposed module mismatch',
    steps: [
      'Read the MISSING_MODULE detail to see which expose name was requested.',
      'Compare it with the remote’s exposes map in its federation config and manifest.',
      'Restore the old expose name or update the host module name.',
      'Reload the remote from the runtime playground.',
    ],
  },
  {
    id: 'RB-04',
    title: 'Remote application unavailable',
    steps: [
      'Try the remote standalone on its own port to separate host issues from remote issues.',
      'Check whether a previous process still holds the port.',
      'Restart the remote preview server.',
      'Retry from the host; other remotes should have stayed unaffected.',
    ],
  },
  {
    id: 'RB-05',
    title: 'Route namespace conflict',
    steps: [
      'Open Route Sandbox and review flagged duplicate routes.',
      'Move the newer remote to its own namespace.',
      'Save the registry entry so conflicts are re-evaluated.',
      'Test direct navigation and refresh on the routes involved.',
    ],
  },
];

export interface IncidentDraft {
  title: string;
  summary: string;
  severity: Priority;
  assignee: string;
  service: string;
  remoteId: string;
  environment: Environment;
  runbook: string;
  scenario: string;
}

interface IncidentStore {
  incidents: Incident[];
  addIncident: (draft: IncidentDraft) => Incident;
  addNote: (id: string, author: string, text: string) => void;
  setStatus: (id: string, status: IncidentStatus, author: string, note?: string) => void;
  resolveIncident: (id: string, author: string, resolution: string) => void;
  updateIncident: (
    id: string,
    patch: Partial<Pick<Incident, 'severity' | 'assignee' | 'service' | 'runbook'>>,
  ) => void;
  deleteIncident: (id: string) => void;
  reset: () => void;
}

function nextIncidentId(incidents: Incident[]): string {
  const max = incidents.reduce((highest, incident) => {
    const match = /^INC-(\d+)$/.exec(incident.id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 2040);
  return `INC-${max + 1}`;
}

export const useIncidentStore = create<IncidentStore>((set, get) => {
  const commit = (incidents: Incident[]): void => {
    persist(incidents);
    set({ incidents });
  };

  return {
    incidents: loadIncidents(),

    addIncident(draft) {
      const now = new Date().toISOString();
      const incident: Incident = {
        id: nextIncidentId(get().incidents),
        ...draft,
        status: 'open',
        resolution: '',
        createdAt: now,
        updatedAt: now,
        timeline: [
          {
            id: `u-${Date.now()}`,
            at: now,
            author: draft.assignee,
            kind: 'note',
            text: `Incident created. ${draft.summary}`,
          },
        ],
      };
      commit([incident, ...get().incidents]);
      return incident;
    },

    addNote(id, author, text) {
      const incidents = get().incidents.map((incident) =>
        incident.id === id
          ? {
              ...incident,
              updatedAt: new Date().toISOString(),
              timeline: [
                ...incident.timeline,
                {
                  id: `u-${Date.now()}`,
                  at: new Date().toISOString(),
                  author,
                  kind: 'note' as const,
                  text,
                },
              ],
            }
          : incident,
      );
      commit(incidents);
    },

    setStatus(id, status, author, note) {
      const now = new Date().toISOString();
      const incidents = get().incidents.map((incident) =>
        incident.id === id
          ? {
              ...incident,
              status,
              updatedAt: now,
              timeline: [
                ...incident.timeline,
                {
                  id: `u-${Date.now()}`,
                  at: now,
                  author,
                  kind: 'status' as const,
                  text: note?.trim() || `Status changed to ${status}`,
                },
              ],
            }
          : incident,
      );
      commit(incidents);
    },

    resolveIncident(id, author, resolution) {
      const now = new Date().toISOString();
      const incidents = get().incidents.map((incident) =>
        incident.id === id
          ? {
              ...incident,
              status: 'resolved' as const,
              resolution,
              updatedAt: now,
              timeline: [
                ...incident.timeline,
                {
                  id: `u-${Date.now()}`,
                  at: now,
                  author,
                  kind: 'resolution' as const,
                  text: resolution,
                },
              ],
            }
          : incident,
      );
      commit(incidents);
    },

    updateIncident(id, patch) {
      const incidents = get().incidents.map((incident) =>
        incident.id === id
          ? { ...incident, ...patch, updatedAt: new Date().toISOString() }
          : incident,
      );
      commit(incidents);
    },

    deleteIncident(id) {
      commit(get().incidents.filter((incident) => incident.id !== id));
    },

    reset() {
      const seed = structuredClone(seedIncidents);
      persist(seed);
      set({ incidents: seed });
    },
  };
});
