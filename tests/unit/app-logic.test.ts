import { describe, expect, it } from 'vitest';
import { applyStreamEvent, EMPTY_LIVE } from '../../src/renderer/src/features/chat/live-stream';
import { readAssistantDefault, readBudget, readSidebarCollapsed, writeAssistantDefault, writeBudget, writeSidebarCollapsed, type KeyValueStorage } from '../../src/renderer/src/lib/preferences';
import { pickActiveSession, sessionsForPage } from '../../src/renderer/src/lib/session-selection';
import type { RendererStreamPacket, SessionRecord, WorkspaceRecord } from '../../src/shared/types';

const pkt = (event: unknown): RendererStreamPacket => ({ sessionId: 's', event }) as RendererStreamPacket;
const memory = (): KeyValueStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('applyStreamEvent', () => {
  it('joins messages, tracks a tool from call to result, and clears on result', () => {
    let s = applyStreamEvent({}, pkt({ type: 'message', text: 'a' }));
    s = applyStreamEvent(s, pkt({ type: 'message', text: 'b' }));
    expect(s.s.liveText).toBe('a\n\nb');
    s = applyStreamEvent(s, pkt({ type: 'tool_call', tool: 'Read', call: 'c1' }), () => 0);
    expect(s.s.liveTools[0]).toMatchObject({ tool: 'Read', status: 'running' });
    s = applyStreamEvent(s, pkt({ type: 'tool_result', tool: 'Read', call: 'c1', ms: 5 }));
    expect(s.s.liveTools[0]).toMatchObject({ status: 'completed', ms: 5 });
    s = applyStreamEvent(s, pkt({ type: 'tool_result', tool: 'Read', call: 'c1', error: true }));
    expect(s.s.liveTools[0].status).toBe('error');
    expect(applyStreamEvent(s, pkt({ type: 'result' })).s).toEqual(EMPTY_LIVE);
  });
  it('keeps a live tool row openable: input preview at the call, output preview at the result', () => {
    let s = applyStreamEvent(
      {},
      pkt({ type: 'tool_call', tool: 'Bash', call: 'c1', input: { command: 'ssh host' } }),
      () => 0,
    );
    expect(s.s.liveTools[0]!.inputPreview).toBe('{"command":"ssh host"}');
    s = applyStreamEvent(s, pkt({ type: 'tool_result', tool: 'Bash', call: 'c1', ms: 5, output: 'Milan-HP2\n' }));
    expect(s.s.liveTools[0]!.outputPreview).toBe('Milan-HP2\n');
  });
  it('does not touch other sessions or change state on unknown events', () => {
    const before = { other: { streaming: true, liveText: 'x', liveTools: [] } };
    const after = applyStreamEvent(before, pkt({ type: 'message', text: 'y' }));
    expect(after.other).toBe(before.other);
    expect(applyStreamEvent(before, pkt({ type: 'mystery' }))).toBe(before);
  });
});

describe('preferences', () => {
  it('round-trips the assistant default and the budget, and survives no storage', () => {
    const st = memory();
    expect(readAssistantDefault(st)).toBe(false);
    writeAssistantDefault(true, st);
    expect(readAssistantDefault(st)).toBe(true);
    expect(readBudget(st)).toBeNull();
    writeBudget(12.5, st);
    expect(readBudget(st)).toBe(12.5);
    writeBudget(null, st);
    expect(readBudget(st)).toBeNull();
    expect(readAssistantDefault(null)).toBe(false);
    expect(() => writeBudget(1, null)).not.toThrow();
  });
  it('remembers whether the sidebar is folded to its icon rail', () => {
    const st = memory();
    expect(readSidebarCollapsed(st)).toBe(false);
    writeSidebarCollapsed(true, st);
    expect(readSidebarCollapsed(st)).toBe(true);
    writeSidebarCollapsed(false, st);
    expect(readSidebarCollapsed(st)).toBe(false);
    expect(readSidebarCollapsed(null)).toBe(false);
    expect(() => writeSidebarCollapsed(true, null)).not.toThrow();
  });
  it('ignores junk and a storage that throws', () => {
    const st = memory();
    st.setItem('koder.budgetUsd', 'abc');
    expect(readBudget(st)).toBeNull();
    const broken: KeyValueStorage = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } };
    expect(readBudget(broken)).toBeNull();
    expect(readAssistantDefault(broken)).toBe(false);
    expect(() => writeBudget(null, broken)).not.toThrow();
  });
});

const sess = (id: string, mode: 'chat' | 'code', workspaceId: string | null) => ({ id, mode, workspaceId }) as SessionRecord;
describe('session selection', () => {
  const all = [sess('1', 'chat', null), sess('2', 'code', 'w'), sess('3', 'code', 'v'), sess('4', 'code', null)];
  it('lists by page and project', () => {
    expect(sessionsForPage(all, 'chat', null).map((s) => s.id)).toEqual(['1']);
    expect(sessionsForPage(all, 'code', { id: 'w' } as WorkspaceRecord).map((s) => s.id)).toEqual(['2', '4']);
    expect(sessionsForPage(all, 'code', null).map((s) => s.id)).toEqual(['2', '3', '4']);
  });
  it('picks the chosen session or falls back to the first', () => {
    expect(pickActiveSession(all, '3')?.id).toBe('3');
    expect(pickActiveSession(all, 'zz')?.id).toBe('1');
    expect(pickActiveSession([], 'zz')).toBeNull();
  });
});
