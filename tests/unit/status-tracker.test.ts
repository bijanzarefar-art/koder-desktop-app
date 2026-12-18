import { describe, expect, it, vi } from 'vitest';
import { StatusTracker } from '../../src/main/status/status-tracker';
import type { StatusNotice, StatusSnapshot } from '../../src/shared/types';

function setup() {
  const snaps: StatusSnapshot[] = [];
  const notices: StatusNotice[] = [];
  const t = new StatusTracker((s) => snaps.push(s), (n) => notices.push(n));
  return { t, snaps, notices };
}
const result = (cost: number, status: 'completed' | 'failed' = 'completed') =>
  ({ type: 'result', status, is_error: status === 'failed', result: 'done', cost_usd: cost }) as const;

describe('StatusTracker', () => {
  it('counts running chats and adds cost on result', () => {
    const { t, notices } = setup();
    t.onStream({ sessionId: 'a', event: { type: 'system', subtype: 'init' } });
    t.onStream({ sessionId: 'b', event: { type: 'tool_call', agent: 'x', tool: 'Edit' } });
    expect(t.snapshot()).toMatchObject({ running: 2, waiting: 0, total: 2 });
    t.onStream({ sessionId: 'a', event: result(0.25) });
    expect(t.snapshot()).toMatchObject({ running: 1, costUsd: 0.25 });
    expect(notices).toEqual([{ kind: 'completed', sessionId: 'a', text: 'done' }]);
  });

  it('marks a chat waiting on a diff and clears it when resolved', () => {
    const { t, notices } = setup();
    t.onDiffReady({ sessionId: 'a', workspaceId: 'w', workspacePath: '/x', createdAt: 1, files: [], isGitRepo: true });
    expect(t.snapshot().waiting).toBe(1);
    expect(notices[0]?.kind).toBe('approval');
    t.onStream({ sessionId: 'a', event: result(0) });
    expect(t.snapshot().waiting).toBe(1); // a finished turn does not clear a pending review
    t.onDiffResolved('a');
    expect(t.snapshot().waiting).toBe(0);
  });

  it('notifies on failure and warns near and over the budget', () => {
    const { t, notices } = setup();
    t.setBudgetUsd(1);
    t.onStream({ sessionId: 'a', event: result(0.85) });
    expect(t.snapshot().budgetLevel).toBe('near');
    t.onStream({ sessionId: 'a', event: result(0.2, 'failed') });
    expect(t.snapshot().budgetLevel).toBe('over');
    expect(notices.at(-1)?.kind).toBe('failed');
    t.setBudgetUsd(null);
    expect(t.snapshot().budgetLevel).toBe('none');
    vi.fn();
  });
});
