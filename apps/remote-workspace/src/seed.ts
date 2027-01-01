import type { Project, Task, WorkspaceData } from '@modulemesh/contracts';

/**
 * Deterministic sample workspace. Dates are fixed strings so the seed is identical on
 * every machine; "upcoming" calculations compare them against the current date when the
 * view renders.
 */
const projects: Project[] = [
  {
    id: 'proj-checkout',
    name: 'Checkout refinement',
    code: 'CHK',
    description: 'Simplify the checkout flow and reduce drop-off on mobile.',
    owner: 'Maya Chen',
    color: '#7ee3b0',
  },
  {
    id: 'proj-platform',
    name: 'Platform migration',
    code: 'PLT',
    description: 'Move reporting views onto the shared design system.',
    owner: 'Jonas Weber',
    color: '#7cb4ff',
  },
  {
    id: 'proj-onboarding',
    name: 'Customer onboarding',
    code: 'ONB',
    description: 'Rewrite the first-run experience with guided setup.',
    owner: 'Priya Nair',
    color: '#b9a2ff',
  },
];

const tasks: Task[] = [
  { id: 'task-101', projectId: 'proj-checkout', title: 'Audit payment form fields', description: 'List every input, its validation rules and which ones can be removed.', status: 'done', priority: 'medium', assignee: 'Maya Chen', dueDate: '2026-12-18', archived: false, createdAt: '2026-12-01T09:00:00.000Z', updatedAt: '2026-12-16T11:20:00.000Z' },
  { id: 'task-102', projectId: 'proj-checkout', title: 'Design guest checkout path', description: 'One-page guest flow with an optional account creation step after payment.', status: 'review', priority: 'high', assignee: 'Maya Chen', dueDate: '2027-01-08', archived: false, createdAt: '2026-12-03T09:00:00.000Z', updatedAt: '2026-12-28T15:10:00.000Z' },
  { id: 'task-103', projectId: 'proj-checkout', title: 'Instrument drop-off funnel', description: 'Emit events at each step and build a weekly cohort view.', status: 'in-progress', priority: 'high', assignee: 'Leo Martins', dueDate: '2027-01-05', archived: false, createdAt: '2026-12-05T09:00:00.000Z', updatedAt: '2026-12-30T10:00:00.000Z' },
  { id: 'task-104', projectId: 'proj-checkout', title: 'Accessibility pass on address step', description: 'Keyboard trap in the country picker; labels missing on the postal code field.', status: 'in-progress', priority: 'critical', assignee: 'Sofia Rahman', dueDate: '2027-01-02', archived: false, createdAt: '2026-12-10T09:00:00.000Z', updatedAt: '2027-01-01T08:15:00.000Z' },
  { id: 'task-105', projectId: 'proj-checkout', title: 'Retire legacy coupon endpoint', description: 'Confirm no active client still calls v1/coupons before removal.', status: 'backlog', priority: 'low', assignee: 'Leo Martins', dueDate: '2027-01-22', archived: false, createdAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T09:00:00.000Z' },
  { id: 'task-106', projectId: 'proj-checkout', title: 'Compare shipping estimators', description: 'Prototype two estimators with the same sample addresses.', status: 'backlog', priority: 'medium', assignee: 'Sofia Rahman', dueDate: '2027-01-30', archived: false, createdAt: '2026-12-14T09:00:00.000Z', updatedAt: '2026-12-14T09:00:00.000Z' },
  { id: 'task-201', projectId: 'proj-platform', title: 'Inventory shared components', description: 'Map every report widget to an existing design-system component.', status: 'done', priority: 'medium', assignee: 'Jonas Weber', dueDate: '2026-12-15', archived: false, createdAt: '2026-12-02T09:00:00.000Z', updatedAt: '2026-12-15T17:00:00.000Z' },
  { id: 'task-202', projectId: 'proj-platform', title: 'Token audit for charts', description: 'Replace hard-coded colours in the chart library with semantic tokens.', status: 'review', priority: 'medium', assignee: 'Elena Rossi', dueDate: '2027-01-09', archived: false, createdAt: '2026-12-06T09:00:00.000Z', updatedAt: '2026-12-29T09:40:00.000Z' },
  { id: 'task-203', projectId: 'proj-platform', title: 'Dark theme contrast check', description: 'Run automated contrast checks against every widget state.', status: 'in-progress', priority: 'high', assignee: 'Jonas Weber', dueDate: '2027-01-06', archived: false, createdAt: '2026-12-08T09:00:00.000Z', updatedAt: '2026-12-31T12:00:00.000Z' },
  { id: 'task-204', projectId: 'proj-platform', title: 'Document migration guide', description: 'How teams move a report from the legacy grid to the shared table.', status: 'backlog', priority: 'low', assignee: 'Elena Rossi', dueDate: '2027-01-25', archived: false, createdAt: '2026-12-11T09:00:00.000Z', updatedAt: '2026-12-11T09:00:00.000Z' },
  { id: 'task-205', projectId: 'proj-platform', title: 'Write codemod for grid props', description: 'Mechanical rename of the four most-used legacy props.', status: 'backlog', priority: 'medium', assignee: 'Jonas Weber', dueDate: '2027-02-03', archived: false, createdAt: '2026-12-13T09:00:00.000Z', updatedAt: '2026-12-13T09:00:00.000Z' },
  { id: 'task-301', projectId: 'proj-onboarding', title: 'Draft guided setup copy', description: 'Five steps, each under forty words, with one action per screen.', status: 'review', priority: 'medium', assignee: 'Priya Nair', dueDate: '2027-01-07', archived: false, createdAt: '2026-12-04T09:00:00.000Z', updatedAt: '2026-12-27T14:00:00.000Z' },
  { id: 'task-302', projectId: 'proj-onboarding', title: 'Build sample data loader', description: 'One click fills a new workspace with a realistic starter project.', status: 'in-progress', priority: 'high', assignee: 'Tom Becker', dueDate: '2027-01-04', archived: false, createdAt: '2026-12-07T09:00:00.000Z', updatedAt: '2026-12-30T16:30:00.000Z' },
  { id: 'task-303', projectId: 'proj-onboarding', title: 'Empty-state illustrations', description: 'Three lightweight SVGs that inherit the current theme.', status: 'backlog', priority: 'low', assignee: 'Priya Nair', dueDate: '2027-01-28', archived: false, createdAt: '2026-12-09T09:00:00.000Z', updatedAt: '2026-12-09T09:00:00.000Z' },
  { id: 'task-304', projectId: 'proj-onboarding', title: 'Remove old welcome modal', description: 'Superseded by the guided checklist; confirm with support first.', status: 'backlog', priority: 'low', assignee: 'Tom Becker', dueDate: '2027-02-10', archived: false, createdAt: '2026-12-15T09:00:00.000Z', updatedAt: '2026-12-15T09:00:00.000Z' },
];

export const seedWorkspace: WorkspaceData = {
  projects,
  tasks,
  activity: [
    { id: 'act-1', message: 'Sofia Rahman moved “Accessibility pass on address step” to In progress', at: '2027-01-01T08:15:00.000Z' },
    { id: 'act-2', message: 'Maya Chen moved “Design guest checkout path” to Review', at: '2026-12-28T15:10:00.000Z' },
    { id: 'act-3', message: 'Jonas Weber moved “Dark theme contrast check” to In progress', at: '2026-12-31T12:00:00.000Z' },
    { id: 'act-4', message: 'Priya Nair moved “Draft guided setup copy” to Review', at: '2026-12-27T14:00:00.000Z' },
  ],
};

export const assignees = ['Maya Chen', 'Jonas Weber', 'Priya Nair', 'Leo Martins', 'Sofia Rahman', 'Elena Rossi', 'Tom Becker'] as const;
