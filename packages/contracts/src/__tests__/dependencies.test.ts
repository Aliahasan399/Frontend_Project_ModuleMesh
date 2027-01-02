import { describe, expect, it } from 'vitest';
import {
  analyzeDependencies,
  classifyDependencyVersion,
  findDuplicateRisk,
  type DependencyFinding,
} from '../dependencies';
import type { RemoteConfig } from '../registry';

function remote(overrides: Partial<RemoteConfig> = {}): RemoteConfig {
  return {
    id: 'workspace',
    name: 'remote_workspace',
    displayName: 'Workspace Hub',
    description: '',
    entry: 'http://localhost:5001/mf-manifest.json',
    version: '1.4.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./WorkspaceApp'],
    dependencies: {},
    routes: [],
    owner: 'Team',
    buildTool: 'Vite 8',
    sharedDependencies: {},
    bundleSizeKb: 0,
    buildDurationMs: 0,
    lastBuiltAt: '2026-12-29T14:20:00.000Z',
    trusted: true,
    ...overrides,
  };
}

describe('classifyDependencyVersion', () => {
  it('reports unshared when the host does not provide the package', () => {
    const result = classifyDependencyVersion(null, '19.3.1', true, true);
    expect(result.status).toBe('unshared');
  });

  it('reports missing when the remote does not declare a version', () => {
    const result = classifyDependencyVersion('19.3.1', null, false, true);
    expect(result.status).toBe('missing');
  });

  it('reports compatible when the caret range matches the host version', () => {
    const result = classifyDependencyVersion('19.3.1', '19.3.1', true, true);
    expect(result.status).toBe('compatible');
    expect(result.detail).toContain('singleton');
  });

  it('reports incompatible when the major version differs', () => {
    const result = classifyDependencyVersion('19.3.1', '18.3.1', true, true);
    expect(result.status).toBe('incompatible');
  });

  it('reports unknown for unparsable semver', () => {
    const result = classifyDependencyVersion('19.3.1', 'not-a-version', true, true);
    expect(result.status).toBe('unknown');
  });
});

describe('analyzeDependencies', () => {
  const hostShared = {
    react: { version: '19.3.1', singleton: true },
    'react-dom': { version: '19.3.1', singleton: true },
  };

  it('classifies a compatible remote and produces an info finding', () => {
    const findings = analyzeDependencies(
      [remote({ sharedDependencies: { react: { version: '19.3.1', singleton: true } } })],
      hostShared,
    );
    const react = findings.find((finding) => finding.packageName === 'react');
    expect(react?.status).toBe('compatible');
    expect(react?.severity).toBe('info');
  });

  it('escalates severity and recommendation when a remote is incompatible', () => {
    const findings = analyzeDependencies(
      [remote({ sharedDependencies: { react: { version: '18.3.1', singleton: true } } })],
      hostShared,
    );
    const react = findings.find((finding) => finding.packageName === 'react');
    expect(react?.status).toBe('incompatible');
    expect(react?.severity).toBe('error');
    expect(react?.recommendation).toContain('Workspace Hub');
  });

  it('uses the worst status across remotes for a shared package', () => {
    const findings = analyzeDependencies(
      [
        remote({
          id: 'a',
          displayName: 'A',
          sharedDependencies: { react: { version: '19.3.1', singleton: true } },
        }),
        remote({
          id: 'b',
          displayName: 'B',
          sharedDependencies: { react: { version: '18.3.1', singleton: true } },
        }),
      ],
      hostShared,
    );
    const react = findings.find((finding) => finding.packageName === 'react');
    expect(react?.status).toBe('incompatible');
  });
});

describe('findDuplicateRisk', () => {
  it('flags duplicate risk for react-family packages with a missing or incompatible remote', () => {
    const finding: DependencyFinding = {
      packageName: 'react',
      hostVersion: '19.3.1',
      hostSingleton: true,
      remotes: [
        {
          remoteId: 'workspace',
          remoteDisplayName: 'Workspace Hub',
          requestedVersion: null,
          singleton: false,
          status: 'missing',
          detail: '',
        },
      ],
      status: 'missing',
      recommendation: '',
      severity: 'warning',
    };
    expect(findDuplicateRisk(finding)).toBe(true);
  });

  it('does not flag duplicate risk for unrelated packages', () => {
    const finding: DependencyFinding = {
      packageName: 'zustand',
      hostVersion: null,
      hostSingleton: false,
      remotes: [
        {
          remoteId: 'workspace',
          remoteDisplayName: 'Workspace Hub',
          requestedVersion: '5.1.1',
          singleton: false,
          status: 'unshared',
          detail: '',
        },
      ],
      status: 'unshared',
      recommendation: '',
      severity: 'info',
    };
    expect(findDuplicateRisk(finding)).toBe(false);
  });
});
