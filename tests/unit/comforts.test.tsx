// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { CommandPalette } from '../../src/renderer/src/features/palette/CommandPalette';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import {
  contextLevel, estimateContextTokens, exportChatMarkdown, exportFileName, filterPalette, sentHistory, stepHistory, type PaletteItem,
} from '../../src/renderer/src/lib/comforts';
import type { MessageRecord, SessionRecord } from '../../src/shared/types';

afterEach(cleanup);

const msg = (role: MessageRecord['role'], text: string, extra: Partial<MessageRecord['content']> = {}): MessageRecord => ({
  id: Math.random().toString(), sessionId: 's', role, content: { text, ...extra }, toolEvents: [], createdAt: 1,
});
const session = { id: 's', title: 'Price check: RG-40!', mode: 'chat' } as SessionRecord;

describe('palette filter', () => {
  const item = (id: string, label: string, group = 'g'): PaletteItem => ({ id, label, group, run: () => undefined });
  it('needs every word, any case, across label and group', () => {
    const items = [item('a', 'New chat', 'Actions'), item('b', 'Secrets vault', 'Settings pages')];
    expect(filterPalette(items, '').length).toBe(2);
    expect(filterPalette(items, 'NEW').map((i) => i.id)).toEqual(['a']);
    expect(filterPalette(items, 'vault settings').map((i) => i.id)).toEqual(['b']);
    expect(filterPalette(items, 'vault actions')).toEqual([]);
  });
});

describe('chat export', () => {
  it('writes Markdown with roles and attachments, skips system messages and tool output', () => {
    const md = exportChatMarkdown(session, [
      msg('system', 'hidden'), msg('user', 'hello', { attachments: ['/a/b.txt'] }), msg('assistant', 'hi there', { error: 'boom' }),
    ]);
    expect(md).toContain('# Price check: RG-40!');
    expect(md).toContain('## You');
    expect(md).toContain('- attached: `/a/b.txt`');
    expect(md).toContain('## koder');
    expect(md).toContain('boom');
    expect(md).not.toContain('hidden');
  });
  it('makes a safe file name, also for Persian titles', () => {
    expect(exportFileName(session)).toBe('price-check-rg-40.md');
    expect(exportFileName({ ...session, title: 'قیمت دماسنج' })).toBe('قیمت-دماسنج.md');
    expect(exportFileName({ ...session, title: '../../x' })).toBe('x.md');
    expect(exportFileName(null)).toBe('chat.md');
  });
});

describe('context estimate', () => {
  it('counts about four characters a token and caps at 100%', () => {
    expect(estimateContextTokens([msg('user', 'a'.repeat(400))])).toBe(100);
    expect(estimateContextTokens([], 'abcd')).toBe(1);
    expect(contextLevel(100_000)).toEqual({ pct: 50, level: 'ok' });
    expect(contextLevel(160_000).level).toBe('high');
    expect(contextLevel(400_000)).toEqual({ pct: 100, level: 'full' });
  });
});

describe('CommandPalette', () => {
  it('filters as you type and runs the chosen item with Enter, then closes', () => {
    const a = vi.fn();
    const b = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <I18nProvider initialLocale="en">
        <CommandPalette open onOpenChange={onOpenChange} items={[
          { id: 'one', label: 'New chat', group: 'Actions', run: a },
          { id: 'two', label: 'Secrets vault', group: 'Pages', run: b },
        ]} />
      </I18nProvider>,
    );
    const input = screen.getByTestId('palette-input');
    fireEvent.change(input, { target: { value: 'vault' } });
    expect(screen.queryByTestId('palette-item-one')).toBeNull();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('composer extras', () => {
  const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
  function renderChat(messages: MessageRecord[]) {
    render(
      <I18nProvider initialLocale="en">
        <ChatView
          mode="chat" activeSession={session} messages={messages}
          liveState={{ streaming: false, liveText: '', liveTools: [] }} skills={[]} workspaces={[ws]} activeWorkspace={ws}
          assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
          onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
          onAppCommand={() => undefined} onSendMessage={() => undefined} onCancelTurn={() => undefined}
          onResumeSession={() => undefined}
        />
      </I18nProvider>,
    );
  }

  it('shows the context meter once there is a conversation', () => {
    (window as unknown as { koderApi: unknown }).koderApi = { pathForFile: () => '' };
    renderChat([msg('user', 'x'.repeat(8000))]);
    expect(screen.getByTestId('context-pct').textContent).toContain('~1%');
  });

  it('attaches dropped files by their disk path, once each', () => {
    (window as unknown as { koderApi: unknown }).koderApi = { pathForFile: (f: File) => `/Users/me/${f.name}` };
    renderChat([]);
    const files = [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')];
    const dropzone = screen.getByTestId('chat-dropzone');
    fireEvent.drop(dropzone, { dataTransfer: { types: ['Files'], files } });
    fireEvent.drop(dropzone, { dataTransfer: { types: ['Files'], files: [files[0]] } });
    expect(screen.getByText('/Users/me/a.txt')).toBeTruthy();
    expect(screen.getByText('/Users/me/b.txt')).toBeTruthy();
    expect(screen.getAllByText('/Users/me/a.txt').length).toBe(1);
  });
});

describe('plus menu', () => {
  it('opens connectors in settings and starts an attachment from the + menu', () => {
    const onAppCommand = vi.fn();
    const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
    (window as unknown as { koderApi: unknown }).koderApi = { pathForFile: () => '' };
    render(
      <I18nProvider initialLocale="en">
        <ChatView
          mode="chat" activeSession={null} messages={[]}
          liveState={{ streaming: false, liveText: '', liveTools: [] }} skills={[]} workspaces={[ws]} activeWorkspace={ws}
          assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
          onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
          onAppCommand={onAppCommand} onSendMessage={() => undefined} onCancelTurn={() => undefined}
          onResumeSession={() => undefined}
        />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId('plus-menu-btn'));
    fireEvent.click(screen.getByTestId('plus-connectors'));
    expect(onAppCommand).toHaveBeenCalledWith('settings:connectors');
    fireEvent.click(screen.getByTestId('plus-menu-btn'));
    fireEvent.click(screen.getByTestId('plus-attach'));
    expect(screen.getByPlaceholderText('src/index.ts')).toBeTruthy();
  });
});

describe('plus menu skills', () => {
  it('lists local skills, inserts one as a /command, and links to the skills settings', () => {
    const onAppCommand = vi.fn();
    const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
    (window as unknown as { koderApi: unknown }).koderApi = { pathForFile: () => '' };
    const skills = [
      { name: 'review-pr', scope: 'local', kind: 'skill', path: '/a', description: 'Reviews a PR', content: '' },
      { name: 'cloud-only', scope: 'cloud', kind: 'skill', path: '/b', description: 'x', content: '' },
    ];
    render(
      <I18nProvider initialLocale="en">
        <ChatView
          mode="chat" activeSession={null} messages={[]}
          liveState={{ streaming: false, liveText: '', liveTools: [] }} skills={skills as never} workspaces={[ws]} activeWorkspace={ws}
          assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
          onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
          onAppCommand={onAppCommand} onSendMessage={() => undefined} onCancelTurn={() => undefined}
          onResumeSession={() => undefined}
        />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId('plus-menu-btn'));
    fireEvent.click(screen.getByTestId('plus-skills'));
    expect(screen.getByTestId('plus-skill-review-pr')).toBeTruthy();
    expect(screen.queryByTestId('plus-skill-cloud-only')).toBeNull();
    fireEvent.click(screen.getByTestId('plus-skill-review-pr'));
    expect((screen.getByTestId('chat-composer') as HTMLTextAreaElement).value).toBe('/review-pr ');

    fireEvent.click(screen.getByTestId('plus-menu-btn'));
    fireEvent.click(screen.getByTestId('plus-skills'));
    fireEvent.click(screen.getByTestId('plus-add-skill'));
    expect(onAppCommand).toHaveBeenCalledWith('settings:skills');
  });
});

describe('sent history', () => {
  it('lists what the person sent, oldest first, without repeats in a row', () => {
    const msgs = [msg('user', 'one'), msg('assistant', 'a'), msg('user', 'one'), msg('user', ' two '), msg('user', '')];
    expect(sentHistory(msgs)).toEqual(['one', 'two']);
  });

  it('walks up to older messages, stops at the oldest and returns to the draft past the newest', () => {
    const h = ['a', 'b', 'c'];
    expect(stepHistory([], null, 'up')).toBeNull();
    expect(stepHistory(h, null, 'down')).toBeNull();
    expect(stepHistory(h, null, 'up')).toEqual({ pos: 2, text: 'c' });
    expect(stepHistory(h, 2, 'up')).toEqual({ pos: 1, text: 'b' });
    expect(stepHistory(h, 0, 'up')).toEqual({ pos: 0, text: 'a' });
    expect(stepHistory(h, 0, 'down')).toEqual({ pos: 1, text: 'b' });
    expect(stepHistory(h, 2, 'down')).toEqual({ pos: null, text: null });
  });

  it('the composer recalls sent messages with Up and Down and restores the unsent draft', () => {
    const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
    (window as unknown as { koderApi: unknown }).koderApi = { pathForFile: () => '' };
    render(
      <I18nProvider initialLocale="en">
        <ChatView
          mode="chat" activeSession={null} messages={[msg('user', 'first'), msg('assistant', 'ok'), msg('user', 'second')]}
          liveState={{ streaming: false, liveText: '', liveTools: [] }} skills={[]} workspaces={[ws]} activeWorkspace={ws}
          assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
          onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
          onAppCommand={() => undefined} onSendMessage={() => undefined} onCancelTurn={() => undefined}
          onResumeSession={() => undefined}
        />
      </I18nProvider>,
    );
    const box = screen.getByTestId('chat-composer') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'half typed' } });
    box.setSelectionRange(0, 0);
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('second');
    fireEvent.keyDown(box, { key: 'ArrowUp' });
    expect(box.value).toBe('first');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box.value).toBe('second');
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    expect(box.value).toBe('half typed');
  });
});
