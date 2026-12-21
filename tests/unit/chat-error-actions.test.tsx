// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { MessageRecord, SessionRecord } from '../../src/shared/types';

afterEach(cleanup);

function setup(error: string) {
  const api = {
    auth: {
      createCloudWorkspace: vi.fn(async (input: { name: string }) => ({ name: input.name, hasCoder: true })),
      addCoderAgent: vi.fn(async () => ({ ok: true })),
    },
  };
  const messages: MessageRecord[] = [
    { id: 'm1', sessionId: 's', role: 'assistant', content: { text: '', error }, toolEvents: [], createdAt: 1 },
  ];
  const ws = { id: 'w', name: 'p', localPath: '/p' } as never;
  const session = { id: 's', title: 't', mode: 'code' } as SessionRecord;
  render(
    <ApiProvider api={api as never}>
      <I18nProvider initialLocale="en">
        <ChatView
          mode="code" activeSession={session} messages={messages}
          liveState={{ streaming: false, liveText: '', liveTools: [] }} skills={[]} workspaces={[ws]} activeWorkspace={ws}
          assistantMode={false} onAssistantModeChange={() => undefined} onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined} onNewProject={() => undefined} onEditProject={() => undefined}
          onUpdateWorkspace={() => undefined} onDeleteWorkspace={() => undefined} onRunCheck={() => undefined}
          onAppCommand={() => undefined} onSendMessage={() => undefined} onCancelTurn={() => undefined}
          onResumeSession={() => undefined}
        />
      </I18nProvider>
    </ApiProvider>,
  );
  return api;
}

describe('Chat errors that can be fixed in one click', () => {
  it('offers to create a Foldrun project that is not on the account', async () => {
    const api = setup(
      'There is no Foldrun project "koder" on https://api.foldrun.io. Create koder? — it is made with a coder agent, or link another project in the project settings. Your message was not sent.',
    );
    const btn = screen.getByTestId('create-cloud-project-koder');
    expect(screen.queryByText(/Add coder agent to/)).toBeNull();
    fireEvent.click(btn);
    await waitFor(() => expect(api.auth.createCloudWorkspace).toHaveBeenCalledWith({ name: 'koder', withCoder: true }));
    await waitFor(() => expect(screen.getByText(/Created Foldrun project "koder"/)).toBeTruthy());
  });

  it('offers to add the coder agent to an existing project, not to create it', async () => {
    const api = setup(
      'The Foldrun project "proj" has no coder agent yet — add it to proj? or link another project in the project settings. Your message was not sent.',
    );
    expect(screen.queryByTestId('create-cloud-project-proj')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Add coder agent to/ }));
    await waitFor(() => expect(api.auth.addCoderAgent).toHaveBeenCalledWith('proj'));
  });

  it('offers to create the project from koder own refusal wording too', () => {
    setup('foldrun code -p asks nothing — create koder?: pass --yes to mean it');
    expect(screen.getByTestId('create-cloud-project-koder')).toBeTruthy();
  });
});
