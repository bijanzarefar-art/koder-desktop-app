import { describe, expect, it } from 'vitest';
import { buildDeployArgs, isDeployTarget, parseRevisionIds } from '../../src/main/koder/deploy-ops';

describe('deploy ops', () => {
  it('builds read-only and dry-run commands without confirmation', () => {
    expect(buildDeployArgs({ kind: 'status', target: 'shop' })).toEqual(['status', 'shop']);
    expect(buildDeployArgs({ kind: 'preview', target: 'shop' })).toEqual(['deploy', 'shop', '--dry-run']);
    expect(buildDeployArgs({ kind: 'history', target: 'shop' })).toEqual(['history', '--to', 'shop', '--limit', '30']);
    expect(buildDeployArgs({ kind: 'restore-preview', target: 'shop', path: 'agents/a/agent.md', revision: 'r-ab12' })).toContain('--dry-run');
  });

  it('refuses deploy and restore unless the project name is typed back', () => {
    expect(() => buildDeployArgs({ kind: 'deploy', target: 'shop', confirmName: '' })).toThrow(/confirm/);
    expect(() => buildDeployArgs({ kind: 'deploy', target: 'shop', confirmName: 'Shop' })).toThrow(/confirm/);
    expect(() => buildDeployArgs({ kind: 'restore', target: 'shop', path: 'a.md', revision: 'r-1', confirmName: 'x' })).toThrow(/confirm/);
  });

  it('adds --yes only when deleting files was allowed', () => {
    expect(buildDeployArgs({ kind: 'deploy', target: 'shop', confirmName: 'shop' })).toEqual(['deploy', 'shop']);
    expect(buildDeployArgs({ kind: 'deploy', target: 'shop', confirmName: 'shop', allowDelete: true })).toEqual(['deploy', 'shop', '--yes']);
  });

  it('rejects names, paths and revisions that could be read as options or escape', () => {
    expect(isDeployTarget('--local')).toBe(false);
    expect(() => buildDeployArgs({ kind: 'status', target: '--local' })).toThrow();
    for (const path of ['../x', '/etc/passwd', '--yes', 'a//b', 'a\\b']) {
      expect(() => buildDeployArgs({ kind: 'restore-preview', target: 'shop', path, revision: 'r-1' }), path).toThrow();
    }
    expect(() => buildDeployArgs({ kind: 'restore-preview', target: 'shop', path: 'a.md', revision: '--yes' })).toThrow();
  });

  it('reads revision ids from history text', () => {
    expect(parseRevisionIds('r-ab12  today  me  fix\nr-cd34 yesterday\nr-ab12 again')).toEqual(['r-ab12', 'r-cd34']);
  });
});
