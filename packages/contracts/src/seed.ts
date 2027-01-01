import type { RemoteConfig } from './registry';

export const HOST_SHARED_DEPENDENCIES: Record<string, { version: string; singleton: boolean }> = {
  react: { version: '19.3.1', singleton: true },
  'react-dom': { version: '19.3.1', singleton: true },
  'react-router': { version: '7.18.8', singleton: true },
};

/**
 * Deterministic seed registry.
 *
 * Entries point at the local demo ports. The host and remotes read their public origin
 * from environment variables at build time; the registry uses the same defaults so the
 * "Reset demo environment" action always produces a working configuration.
 */
export const seedRemotes: RemoteConfig[] = [
  {
    id: 'workspace',
    name: 'remote_workspace',
    displayName: 'Workspace Hub',
    description: 'Projects, task boards and workload for product engineering teams.',
    entry: 'http://localhost:5001/mf-manifest.json',
    version: '1.4.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./WorkspaceApp'],
    dependencies: {
      react: '19.3.1',
      'react-dom': '19.3.1',
      'react-router': '7.18.8',
      zustand: '5.1.1',
      zod: '4.6.7',
    },
    routes: ['/workspace', '/workspace/projects', '/workspace/board', '/workspace/tasks'],
    owner: 'Product Engineering',
    buildTool: 'Vite 8',
    sharedDependencies: {
      react: { version: '19.3.1', singleton: true },
      'react-dom': { version: '19.3.1', singleton: true },
      'react-router': { version: '7.18.8', singleton: true },
    },
    bundleSizeKb: 186,
    buildDurationMs: 8400,
    lastBuiltAt: '2026-12-29T14:20:00.000Z',
    trusted: true,
  },
  {
    id: 'incidents',
    name: 'remote_incidents',
    displayName: 'Incident Desk',
    description: 'Failure investigation, severity triage and resolution records.',
    entry: 'http://localhost:5002/mf-manifest.json',
    version: '1.2.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./IncidentDeskApp'],
    dependencies: {
      react: '19.3.1',
      'react-dom': '19.3.1',
      'react-router': '7.18.8',
      zustand: '5.1.1',
      zod: '4.6.7',
    },
    routes: ['/incidents', '/incidents/:id', '/incidents/runbooks'],
    owner: 'Platform Reliability',
    buildTool: 'Vite 8',
    sharedDependencies: {
      react: { version: '19.3.1', singleton: true },
      'react-dom': { version: '19.3.1', singleton: true },
      'react-router': { version: '7.18.8', singleton: true },
    },
    bundleSizeKb: 148,
    buildDurationMs: 7200,
    lastBuiltAt: '2026-12-29T15:05:00.000Z',
    trusted: true,
  },
  {
    id: 'insights',
    name: 'remote_insights',
    displayName: 'Engineering Insights',
    description: 'Synthetic delivery and runtime analytics with CSV export.',
    entry: 'http://localhost:5003/mf-manifest.json',
    version: '1.1.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./InsightsApp'],
    dependencies: {
      react: '19.3.1',
      'react-dom': '19.3.1',
      'react-router': '7.18.8',
      zustand: '5.1.1',
      zod: '4.6.7',
    },
    routes: ['/insights', '/insights/releases', '/insights/performance', '/insights/export'],
    owner: 'Developer Experience',
    buildTool: 'Vite 8',
    sharedDependencies: {
      react: { version: '19.3.1', singleton: true },
      'react-dom': { version: '19.3.1', singleton: true },
      'react-router': { version: '7.18.8', singleton: true },
    },
    bundleSizeKb: 132,
    buildDurationMs: 6900,
    lastBuiltAt: '2026-12-29T16:10:00.000Z',
    trusted: true,
  },
];
