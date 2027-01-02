import type { Incident } from '@modulemesh/contracts';

/**
 * Deterministic demonstration incidents. They mirror plausible Module Federation
 * failures (a remote that fails to load, a dependency conflict, a route clash) so the
 * Incident Desk can be explored without waiting for a real production problem.
 */
export const seedIncidents: Incident[] = [
  {
    id: 'INC-2041',
    title: 'Workspace Hub fails to load from the host shell',
    summary:
      'The /workspace route renders a load failure when the host tries to fetch the remote manifest from port 5001.',
    severity: 'critical',
    status: 'investigating',
    assignee: 'Jonas Weber',
    service: 'Workspace Hub',
    remoteId: 'workspace',
    environment: 'local',
    runbook: 'RB-01 Remote entry unreachable',
    scenario: 'remote-module-fails-to-load',
    resolution: '',
    createdAt: '2026-12-31T08:12:00.000Z',
    updatedAt: '2027-01-01T09:40:00.000Z',
    timeline: [
      {
        id: 'u-1',
        at: '2026-12-31T08:12:00.000Z',
        author: 'Maya Chen',
        kind: 'note',
        text: 'Reported after restarting the preview servers: workspace entry returned 404 from the browser console.',
      },
      {
        id: 'u-2',
        at: '2026-12-31T08:31:00.000Z',
        author: 'Jonas Weber',
        kind: 'status',
        text: 'Investigating. Confirmed the manifest URL in the registry points at port 5001 but nothing is listening there.',
      },
      {
        id: 'u-3',
        at: '2027-01-01T09:40:00.000Z',
        author: 'Jonas Weber',
        kind: 'note',
        text: 'The remote process had exited. Host correctly isolated the failure: the rest of the shell kept working and the retry succeeded once the server was restarted.',
      },
    ],
  },
  {
    id: 'INC-2042',
    title: 'Shared React version conflict after staging rollout',
    summary:
      'Incident Desk submitted a task and the host threw an invalid hook call: a second React copy was bundled after the remote was built against React 18.',
    severity: 'high',
    status: 'monitoring',
    assignee: 'Priya Nair',
    service: 'Incident Desk',
    remoteId: 'incidents',
    environment: 'staging',
    runbook: 'RB-02 Shared dependency mismatch',
    scenario: 'shared-dependency-version-conflict',
    resolution:
      'Rebuilt the remote with React 19.3 aligned with the host shared config and a singleton flag on react and react-dom.',
    createdAt: '2026-12-27T14:05:00.000Z',
    updatedAt: '2026-12-29T10:15:00.000Z',
    timeline: [
      {
        id: 'u-4',
        at: '2026-12-27T14:05:00.000Z',
        author: 'Priya Nair',
        kind: 'note',
        text: 'Invalid hook call when opening an incident created from the workspace board.',
      },
      {
        id: 'u-5',
        at: '2026-12-27T15:20:00.000Z',
        author: 'Priya Nair',
        kind: 'note',
        text: 'Dependency inspector showed react declared as 18.3.1 while the host provides 19.3.1 with singleton: true.',
      },
      {
        id: 'u-6',
        at: '2026-12-29T10:15:00.000Z',
        author: 'Jonas Weber',
        kind: 'resolution',
        text: 'Rebuilt the remote with React 19.3 aligned with the host shared config and a singleton flag on react and react-dom.',
      },
    ],
  },
  {
    id: 'INC-2043',
    title: 'Deployment 1.4.0 introduced a missing exposed module',
    summary:
      'After a deployment the registry still requests ./WorkspaceApp but the build exposed ./WorkspaceAppV2 only.',
    severity: 'high',
    status: 'open',
    assignee: 'Maya Chen',
    service: 'Workspace Hub',
    remoteId: 'workspace',
    environment: 'production',
    runbook: 'RB-03 Exposed module mismatch',
    scenario: 'deployment-compatibility-issue',
    resolution: '',
    createdAt: '2027-01-01T06:45:00.000Z',
    updatedAt: '2027-01-01T06:45:00.000Z',
    timeline: [
      {
        id: 'u-7',
        at: '2027-01-01T06:45:00.000Z',
        author: 'Maya Chen',
        kind: 'note',
        text: 'Host reports MISSING_MODULE for remote_workspace/WorkspaceApp. The remote build finished and the manifest lists only ./WorkspaceAppV2.',
      },
    ],
  },
  {
    id: 'INC-2044',
    title: 'Insights remote unavailable for 9 minutes',
    summary:
      'The analytics remote did not respond; the host showed the failure state and other applications continued working.',
    severity: 'medium',
    status: 'resolved',
    assignee: 'Elena Rossi',
    service: 'Engineering Insights',
    remoteId: 'insights',
    environment: 'local',
    runbook: 'RB-04 Remote application unavailable',
    scenario: 'remote-application-unavailable',
    resolution:
      'Restarted the preview server. Added a startup check that fails fast when the port is already bound by another process.',
    createdAt: '2026-12-22T11:00:00.000Z',
    updatedAt: '2026-12-22T11:55:00.000Z',
    timeline: [
      {
        id: 'u-8',
        at: '2026-12-22T11:00:00.000Z',
        author: 'Elena Rossi',
        kind: 'note',
        text: 'Insights card on the overview showed unavailable; load took 15s and timed out.',
      },
      {
        id: 'u-9',
        at: '2026-12-22T11:32:00.000Z',
        author: 'Elena Rossi',
        kind: 'status',
        text: 'Port 5003 was being held by an old preview process. Killed it and restarted.',
      },
      {
        id: 'u-10',
        at: '2026-12-22T11:55:00.000Z',
        author: 'Elena Rossi',
        kind: 'resolution',
        text: 'Restarted the preview server. Added a startup check that fails fast when the port is already bound by another process.',
      },
    ],
  },
  {
    id: 'INC-2045',
    title: 'Route conflict between Workspace and a new scratch remote',
    summary:
      'A prototype remote claimed /workspace/tasks, which is already owned by Workspace Hub, so direct navigation rendered the wrong application.',
    severity: 'low',
    status: 'resolved',
    assignee: 'Tom Becker',
    service: 'Host shell',
    remoteId: 'workspace',
    environment: 'local',
    runbook: 'RB-05 Route namespace conflict',
    scenario: 'route-conflict',
    resolution:
      'Moved the prototype to /scratch and added duplicate-route checks to the route sandbox before registration.',
    createdAt: '2026-12-18T09:10:00.000Z',
    updatedAt: '2026-12-18T10:00:00.000Z',
    timeline: [
      {
        id: 'u-11',
        at: '2026-12-18T09:10:00.000Z',
        author: 'Tom Becker',
        kind: 'note',
        text: 'Route sandbox lists a duplicate-route conflict on /workspace/tasks.',
      },
      {
        id: 'u-12',
        at: '2026-12-18T10:00:00.000Z',
        author: 'Tom Becker',
        kind: 'resolution',
        text: 'Moved the prototype to /scratch and added duplicate-route checks to the route sandbox before registration.',
      },
    ],
  },
];

export const incidentAssignees = [
  'Maya Chen',
  'Jonas Weber',
  'Priya Nair',
  'Elena Rossi',
  'Tom Becker',
  'Sofia Rahman',
] as const;
