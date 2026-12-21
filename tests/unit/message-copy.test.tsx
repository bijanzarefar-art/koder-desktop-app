// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { MessageRecord, SessionRecord } from '../../src/shared/types';

afterEach(cleanup);

const msg = (
  id: string,
  role: MessageRecord['role'],
  content: Partial<MessageRecord['content']>,
): MessageRecord => ({ id, sessionId: 's', role, content: { text: '', ...content }, toolEvents: [], createdAt: 1 });

function setup(messages: MessageRecord[], locale: 'en' | 'fa' = 'en') {
  const writeText = vi.fn(async (_text: string) => undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
  const session = { id: 's', title: 't', mode: 'chat' } as SessionRecord;
  render(
    <I18nProvider initialLocale={locale}>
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
  return { writeText };
}

describe('Copying a message', () => {
  it('copies a past prompt and koder answer with their own buttons', async () => {
    const { writeText } = setup([
      msg('u1', 'user', { text: 'prompt one\nsecond line' }),
      msg('a1', 'assistant', { text: 'answer one' }),
    ]);

    fireEvent.click(screen.getByTestId('copy-msg-u1'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('prompt one\nsecond line'));
    await waitFor(() => expect(screen.getByTestId('copy-msg-u1').textContent).toBe('Copied'));

    fireEvent.click(screen.getByTestId('copy-msg-a1'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('answer one'));
    await waitFor(() => expect(screen.getByTestId('copy-msg-a1').textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('offers no copy button for a message without text (an error-only reply)', () => {
    setup([
      msg('u1', 'user', { text: 'hello' }),
      msg('e1', 'assistant', { text: '', error: 'boom' }),
    ]);
    expect(screen.getByTestId('copy-msg-u1')).toBeTruthy();
    expect(screen.queryByTestId('copy-msg-e1')).toBeNull();
  });

  it('shows the copy label in Persian', async () => {
    const { writeText } = setup([msg('u1', 'user', { text: 'سلام' })], 'fa');
    const btn = screen.getByTestId('copy-msg-u1');
    expect(btn.textContent).toBe('کپی');
    fireEvent.click(btn);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('سلام'));
    await waitFor(() => expect(btn.textContent).toBe('کپی شد'));
  });
});
