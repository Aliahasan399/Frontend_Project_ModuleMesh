export type NavIcon =
  | 'LayoutDashboard'
  | 'FolderKanban'
  | 'Siren'
  | 'ChartNoAxesColumn'
  | 'Waypoints'
  | 'Boxes'
  | 'FlaskConical'
  | 'PackageSearch'
  | 'Radio'
  | 'Layers'
  | 'Route'
  | 'GitBranch'
  | 'Activity'
  | 'BookOpen'
  | 'Settings';

export interface NavItem {
  path: string;
  label: string;
  group: 'Workspace' | 'Control plane' | 'Operations';
  icon: NavIcon;
  description: string;
  /** Additional host paths that should highlight this nav item. */
  match?: string[];
}

export const navigation: NavItem[] = [
  {
    path: '/',
    label: 'Overview',
    group: 'Workspace',
    icon: 'LayoutDashboard',
    description: 'Platform health, active incidents and recent activity',
  },
  {
    path: '/workspace',
    label: 'Workspace Hub',
    group: 'Workspace',
    icon: 'FolderKanban',
    description: 'Projects and task boards from the workspace remote',
    match: ['/workspace'],
  },
  {
    path: '/incidents',
    label: 'Incident Desk',
    group: 'Workspace',
    icon: 'Siren',
    description: 'Failure scenarios and investigation timelines',
    match: ['/incidents'],
  },
  {
    path: '/insights',
    label: 'Engineering Insights',
    group: 'Workspace',
    icon: 'ChartNoAxesColumn',
    description: 'Synthetic delivery and runtime analytics',
    match: ['/insights'],
  },
  {
    path: '/architecture',
    label: 'Architecture Map',
    group: 'Control plane',
    icon: 'Waypoints',
    description: 'Live registry relationships and dependency paths',
  },
  {
    path: '/registry',
    label: 'Application Registry',
    group: 'Control plane',
    icon: 'Boxes',
    description: 'Register, validate and configure remote applications',
  },
  {
    path: '/playground',
    label: 'Runtime Playground',
    group: 'Control plane',
    icon: 'FlaskConical',
    description: 'Load real remote modules and exercise failure scenarios',
  },
  {
    path: '/dependencies',
    label: 'Dependency Inspector',
    group: 'Control plane',
    icon: 'PackageSearch',
    description: 'Shared versions and compatibility rules',
  },
  {
    path: '/events',
    label: 'Event Bus',
    group: 'Control plane',
    icon: 'Radio',
    description: 'Typed messages and delivery history across applications',
  },
  {
    path: '/isolation',
    label: 'State & CSS Lab',
    group: 'Control plane',
    icon: 'Layers',
    description: 'Inspect isolated stores and scoped styles',
  },
  {
    path: '/routes',
    label: 'Route Sandbox',
    group: 'Control plane',
    icon: 'Route',
    description: 'Host boundaries, namespaces and conflicts',
  },
  {
    path: '/releases',
    label: 'Release Manager',
    group: 'Operations',
    icon: 'GitBranch',
    description: 'Local release configuration and rollback simulation',
  },
  {
    path: '/diagnostics',
    label: 'Diagnostics',
    group: 'Operations',
    icon: 'Activity',
    description: 'Runtime failures, warnings and remediation',
  },
  {
    path: '/docs',
    label: 'Documentation',
    group: 'Operations',
    icon: 'BookOpen',
    description: 'How this implementation works',
  },
  {
    path: '/settings',
    label: 'Settings',
    group: 'Operations',
    icon: 'Settings',
    description: 'Theme, preferences and local data reset',
  },
];

export const navGroups = ['Workspace', 'Control plane', 'Operations'] as const;

export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.path === '/') return pathname === '/';
  const prefixes = item.match ?? [item.path];
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
