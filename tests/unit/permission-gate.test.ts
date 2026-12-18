import { describe, expect, it } from 'vitest';
import {
  buildKoderArgs,
  PermissionGateMachine,
  shouldPassYesFlag,
} from '../../src/main/koder/permission-gate';

describe('Permission gate & koder CLI args', () => {
  it('enforces Ask by default and never passes --yes unless explicitly opted into auto_approve', () => {
    expect(shouldPassYesFlag('ask')).toBe(false);
    expect(shouldPassYesFlag('auto_approve')).toBe(true);

    const askArgs = buildKoderArgs({
      workspacePath: '/tmp/my repo',
      mode: 'local',
      permissionPolicy: 'ask',
      resourcePreset: 'balanced',
      localOnly: false,
    });
    expect(askArgs).not.toContain('--yes');
    expect(askArgs).toContain('--local');

    const autoArgs = buildKoderArgs({
      workspacePath: '/tmp/my repo',
      mode: 'local',
      permissionPolicy: 'auto_approve',
      resourcePreset: 'cpu=2,memory=4Gi',
      localOnly: true,
    });
    expect(autoArgs).toContain('--yes');
    expect(autoArgs).toContain('--local-only');
    expect(autoArgs).toContain('--resources');
    expect(autoArgs).toContain('cpu=2,memory=4Gi');
  });

  it('transitions approval state machine strictly', () => {
    const gate = new PermissionGateMachine();
    expect(gate.requiresManualApproval('ask', true)).toBe(true);
    expect(gate.requiresManualApproval('auto_approve', true)).toBe(false);
    expect(gate.requiresManualApproval('ask', false)).toBe(false);

    expect(() => gate.approve('s1')).toThrow();
    gate.markPending('s1');
    expect(gate.getState('s1')).toBe('awaiting_approval');
    gate.approve('s1');
    expect(gate.getState('s1')).toBe('approved');
    gate.reset('s1');
    gate.markPending('s1');
    gate.reject('s1');
    expect(gate.getState('s1')).toBe('rejected');
  });
});
