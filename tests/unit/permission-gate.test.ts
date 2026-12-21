import { describe, expect, it } from 'vitest';
import {
  buildKoderArgs,
  CHAT_TOOL_IO_ENV,
  chatToolIoEnv,
  OUTSIDE_SANDBOX_ENV,
  outsideSandboxEnv,
  PermissionGateMachine,
  shouldPassYesFlag,
} from '../../src/main/koder/permission-gate';

describe('Permission gate & koder CLI args', () => {
  it('gives scripted turns --yes so koder may change files, and keeps Ask in the app via the diff gate', () => {
    // A scripted turn (stream-json) has nobody to ask: without --yes koder refuses every change.
    expect(shouldPassYesFlag('ask')).toBe(true);
    expect(shouldPassYesFlag('auto_approve')).toBe(true);
    // The person's own terminal stays interactive: koder asks for itself unless the project said auto-approve.
    expect(shouldPassYesFlag('ask', { interactive: true })).toBe(false);
    expect(shouldPassYesFlag('auto_approve', { interactive: true })).toBe(true);

    const askArgs = buildKoderArgs({
      workspacePath: '/tmp/my repo',
      mode: 'local',
      permissionPolicy: 'ask',
      resourcePreset: 'balanced',
      localOnly: false,
    });
    expect(askArgs).toContain('--yes');
    expect(askArgs).toContain('--input-format');
    expect(askArgs).toContain('stream-json');
    expect(askArgs).toContain('--local');

    const askTerminal = buildKoderArgs({
      workspacePath: '/tmp/my repo',
      mode: 'local',
      permissionPolicy: 'ask',
      resourcePreset: 'balanced',
      localOnly: false,
      interactive: true,
    });
    expect(askTerminal).not.toContain('--yes');
    expect(askTerminal).not.toContain('--input-format');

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

  it('tells the bundled koder a chat turn may run outside-sandbox commands unless the project turned it off', () => {
    expect(OUTSIDE_SANDBOX_ENV).toBe('KODER_DESKTOP_OUTSIDE');
    expect(outsideSandboxEnv(true)).toEqual({ KODER_DESKTOP_OUTSIDE: '1' });
    expect(outsideSandboxEnv(undefined)).toEqual({ KODER_DESKTOP_OUTSIDE: '1' });
    expect(outsideSandboxEnv(false)).toEqual({});
  });

  it('asks the bundled koder to send tool input/output on chat turns', () => {
    expect(CHAT_TOOL_IO_ENV).toBe('KODER_DESKTOP_TOOL_IO');
    expect(chatToolIoEnv()).toEqual({ KODER_DESKTOP_TOOL_IO: '1' });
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
