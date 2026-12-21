// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { MessageRecord, SessionRecord, ToolEventRecord } from '../../src/shared/types';

afterEach(cleanup);

const tool = (id: string, name: string, status: ToolEventRecord['status']): ToolEventRecord => ({
  id,
  tool: name,
  agent: 'coder',
  status,
  ms: 27,
  timestamp: '2026-12-21T00:00:00.000Z',
});

const tools: ToolEventRecord[] = [
  tool('t1', 'Glob', 'completed'),
  tool('t2', 'Bash', 'error'),
  tool('t3', 'Read', 'completed'),
  tool('t4', 'Grep', 'completed'),
  tool('t5', 'Glob', 'error'),
  tool('t6', 'Grep', 'completed'),
  tool('t7', 'Glob', 'completed'),
];

function setup(opts: { locale?: 'en' | 'fa'; liveTools?: ToolEventRecord[]; streaming?: boolean } = {}) {
  const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
  const session = { id: 's', title: 't', mode: 'code' } as SessionRecord;
  const messages: MessageRecord[] = [
    { id: 'u1', sessionId: 's', role: 'user', content: { text: 'add ponytail' }, toolEvents: [], createdAt: 1 },
    { id: 'a1', sessionId: 's', role: 'assistant', content: { text: 'I could not add it.' }, toolEvents: tools, createdAt: 2 },
  ];
  render(
    <I18nProvider initialLocale={opts.locale ?? 'en'}>
      <ChatView
        mode="code" activeSession={session} messages={messages}
        liveState={{ streaming: opts.streaming ?? false, liveText: '', liveTools: opts.liveTools ?? [] }}
        skills={[]} workspaces={[ws]} activeWorkspace={ws}
        assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
        onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
        onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
        onAppCommand={() => undefined} onSendMessage={() => undefined} onCancelTurn={() => undefined}
        onResumeSession={() => undefined}
      />
    </I18nProvider>,
  );
}

describe('Tool calls shown as one closed summary line', () => {
  it('is closed by default with the count and failures, and opens to the cards on click', () => {
    setup();
    const toggle = screen.getByTestId('tool-group-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('7 tools ran');
    expect(toggle.textContent).toContain('2 failed');
    // the individual cards are not on screen until opened
    expect(screen.queryAllByText('Bash')).toHaveLength(0);
    expect(screen.queryAllByText('Read')).toHaveLength(0);

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText('Bash')).toHaveLength(1);
    expect(screen.getAllByText('Read')).toHaveLength(1);
    expect(screen.getByText('I could not add it.')).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByText('Bash')).toHaveLength(0);
  });

  it('speaks Persian in the Persian UI', () => {
    setup({ locale: 'fa' });
    const toggle = screen.getByTestId('tool-group-toggle');
    expect(toggle.textContent).toContain('7 ابزار اجرا شد');
    expect(toggle.textContent).toContain('2 خطا');
  });

  it('says tools are still running during a live turn', () => {
    setup({
      streaming: true,
      liveTools: [tool('l1', 'Glob', 'completed'), tool('l2', 'Bash', 'running'), tool('l3', 'Read', 'running')],
    });
    const toggles = screen.getAllByTestId('tool-group-toggle');
    const live = toggles[toggles.length - 1]!;
    expect(live.textContent).toContain('3 tools running');
    expect(live.getAttribute('aria-expanded')).toBe('false');
  });
});
