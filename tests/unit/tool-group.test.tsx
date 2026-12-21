// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { MessageRecord, SessionRecord, ToolEventRecord } from '../../src/shared/types';

afterEach(cleanup);

const tool = (
  id: string,
  name: string,
  status: ToolEventRecord['status'],
  inputPreview?: string,
  outputPreview?: string,
): ToolEventRecord => ({
  id,
  tool: name,
  agent: 'coder',
  status,
  ms: 27,
  timestamp: '2026-12-21T00:00:00.000Z',
  inputPreview,
  outputPreview,
});

const json = (value: unknown) => JSON.stringify(value);

const tools: ToolEventRecord[] = [
  tool('t1', 'Glob', 'completed', json({ pattern: '*.ts', path: 'src' })),
  tool('t2', 'Bash', 'error', json({ command: 'npm test' }), '1 failed'),
  tool('t3', 'Read', 'completed', json({ file_path: 'src/app.ts' })),
  tool('t4', 'Grep', 'completed', json({ pattern: 'useSessions' })),
  tool('t5', 'Glob', 'error', json({ pattern: '*.md' })),
  tool('t6', 'Grep', 'completed', json({ pattern: 'launch' })),
  tool('t7', 'Glob', 'completed', json({ pattern: '*.json' })),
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

describe('Tool calls shown as one closed summary line, Claude Desktop style', () => {
  it('is closed by default with the count and failures, and opens to every tool call on click', () => {
    setup();
    const toggle = screen.getByTestId('tool-group-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('7 tools ran');
    expect(toggle.textContent).toContain('2 failed');
    // the individual rows are not on screen until opened
    expect(screen.queryAllByText('Bash(npm test)')).toHaveLength(0);
    expect(screen.queryAllByText('Read(src/app.ts)')).toHaveLength(0);
    // nothing is pulsing once the turn is over
    expect(toggle.querySelector('.tool-breathe')).toBeNull();
    expect(toggle.querySelector('.tool-dot')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText('Bash(npm test)')).toHaveLength(1);
    expect(screen.getAllByText('Read(src/app.ts)')).toHaveLength(1);
    expect(screen.getAllByText('Glob(*.ts in src)')).toHaveLength(1);
    expect(screen.getAllByText('Grep(useSessions)')).toHaveLength(1);
    expect(screen.getAllByTestId(/^tool-(Glob|Bash|Read|Grep)$/)).toHaveLength(7);
    expect(screen.getByText('I could not add it.')).toBeTruthy();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByText('Bash(npm test)')).toHaveLength(0);
  });

  it('drills into one tool call to show its raw input and output', () => {
    setup();
    fireEvent.click(screen.getByTestId('tool-group-toggle'));
    const row = screen.getByText('Bash(npm test)').closest('button')!;
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/input:/)).toBeTruthy();
    expect(screen.getByText('{"command":"npm test"}')).toBeTruthy();
    expect(screen.getByText(/output:/)).toBeTruthy();
    expect(screen.getByText('1 failed')).toBeTruthy();
    fireEvent.click(row);
    expect(screen.queryByText('1 failed')).toBeNull();
  });

  it('speaks Persian in the Persian UI', () => {
    setup({ locale: 'fa' });
    const toggle = screen.getByTestId('tool-group-toggle');
    expect(toggle.textContent).toContain('7 ابزار اجرا شد');
    expect(toggle.textContent).toContain('2 خطا');
  });

  it('while working shows the running command and breathes dim ↔ bright with blinking dots; all items drill down', () => {
    setup({
      streaming: true,
      liveTools: [
        tool('l1', 'Glob', 'completed', json({ pattern: '*.ts' })),
        tool('l2', 'Bash', 'completed', json({ command: 'echo hi' })),
        tool('l3', 'Read', 'running', json({ file_path: 'src/a.ts' })),
      ],
    });
    const toggles = screen.getAllByTestId('tool-group-toggle');
    const live = toggles[toggles.length - 1]!;
    expect(live.textContent).toContain('Running: Read(src/a.ts)');
    expect(live.querySelector('.tool-breathe')).toBeTruthy();
    expect(live.querySelectorAll('.tool-dot').length).toBe(3);
    expect(live.getAttribute('aria-expanded')).toBe('false');

    // drill down: all three are listed, each a single line; the tool still running has its dot
    fireEvent.click(live);
    expect(screen.getAllByText('Read(src/a.ts)').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Bash(echo hi)')).toBeTruthy();
    expect(screen.getByText('Glob(*.ts)')).toBeTruthy();
    expect(document.querySelectorAll('[data-testid="tool-Read"] .tool-dot').length).toBe(1);
  });
});
