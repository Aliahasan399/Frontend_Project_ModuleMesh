export type Environment = 'local' | 'staging' | 'production';
export type Health = 'healthy' | 'unavailable' | 'unchecked' | 'disabled';
export type Priority = 'low' | 'medium' | 'high' | 'critical';
export type TaskStatus = 'backlog' | 'in-progress' | 'review' | 'done';
export type IncidentStatus = 'open' | 'investigating' | 'monitoring' | 'resolved';

export interface Task {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  dueDate: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  code: string;
  description: string;
  owner: string;
  color: string;
}

export interface WorkspaceData {
  projects: Project[];
  tasks: Task[];
  activity: Array<{ id: string; message: string; at: string }>;
}

export interface IncidentUpdate {
  id: string;
  at: string;
  author: string;
  kind: 'note' | 'status' | 'resolution';
  text: string;
}

export interface Incident {
  id: string;
  title: string;
  summary: string;
  severity: Priority;
  status: IncidentStatus;
  assignee: string;
  service: string;
  remoteId: string;
  environment: Environment;
  runbook: string;
  scenario: string;
  resolution: string;
  createdAt: string;
  updatedAt: string;
  timeline: IncidentUpdate[];
}

export type MetricRange = '7d' | '30d' | '90d';

export interface MetricSample {
  date: string;
  environment: Environment;
  builds: number;
  buildMinutes: number;
  loadMs: number;
  failureRate: number;
  usage: number;
  incidents: number;
}

export interface Release {
  id: string;
  remoteId: string;
  version: string;
  environment: Environment;
  status: 'verified' | 'candidate' | 'rolled-back';
  notes: string;
  publishedAt: string;
  durationMs: number;
}

/**
 * The contract a remote module must satisfy.
 *
 * Remotes never import host code. Everything they need is passed in through these
 * props, so the same build can also be rendered standalone by its own entry file.
 */
export interface RemoteModuleProps {
  remoteId: string;
  standalone?: boolean;
  /** The portion of the host URL owned by this remote, e.g. `/workspace/board`. */
  routePath?: string;
  /** Host-owned navigation callback. Standalone entries provide their own implementation. */
  onNavigate?: (path: string) => void;
  /**
   * Host-owned event boundary. Remotes describe what happened; the host validates and
   * publishes it on the shared event bus. `payload` is unknown here because the typed
   * helpers live in `@modulemesh/event-contracts`.
   */
  publishEvent?: (input: { type: string; payload: unknown; destination: string }) => void;
}

export interface RemoteModule {
  default: RemoteModulePropsComponent;
}

/**
 * A function component shaped like React's. Declared structurally so this package does
 * not need React's types: any component returning a React node is assignable to
 * `unknown`, and the host casts it to `ComponentType<RemoteModuleProps>` once, at the
 * single place where a module crosses the federation boundary.
 */
export type RemoteModulePropsComponent = (props: RemoteModuleProps) => unknown;

export type RemoteStatus =
  | 'not-registered'
  | 'registered'
  | 'loading'
  | 'loaded'
  | 'failed'
  | 'unavailable'
  | 'disabled';

export interface LoadMeasurement {
  id: string;
  remoteId: string;
  startedAt: string;
  durationMs: number;
  outcome: 'loaded' | 'failed' | 'cancelled';
  simulated: boolean;
  errorCode?: string;
}

export type RuntimeScenario =
  | 'none'
  | 'unavailable'
  | 'invalid-entry'
  | 'missing-module'
  | 'delayed'
  | 'version-mismatch'
  | 'disabled';
