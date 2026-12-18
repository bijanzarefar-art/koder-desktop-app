// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgentsView } from '../../src/renderer/src/features/agents/AgentsView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

const summary = { path: 'agents/a/agent.md', folder: 'a', name: 'a', description: 'Does A', model: 'sonnet', tools: [], hasFrontmatter: true, nameMatchesFolder: true };

describe('AgentsView', () => {
  it('opens an agent, saves it, then validates with koder check', async () => {
    const agents = {
      list: vi.fn().mockResolvedValue([summary]),
      read: vi.fn().mockResolvedValue('---\nname: a\n---\nold'),
      write: vi.fn().mockResolvedValue({ ok: true }),
      create: vi.fn(),
    };
    const runCheck = vi.fn().mockResolvedValue({ ok: false, output: 'agents/a: unknown tool' });
    (window as unknown as { koderApi: unknown }).koderApi = { agents, workspaces: { runCheck } };
    render(
      <I18nProvider initialLocale="en">
        <AgentsView workspace={{ id: 'w1', name: 'p', localPath: '/proj' } as WorkspaceRecord} />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByTestId('agent-a'));
    const editor = (await screen.findByTestId('agent-editor')) as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: '---\nname: a\n---\nnew' } });
    fireEvent.click(screen.getByTestId('agent-save-btn'));
    await waitFor(() =>
      expect(agents.write).toHaveBeenCalledWith({ workspaceId: 'w1', path: 'agents/a/agent.md', content: '---\nname: a\n---\nnew' }),
    );
    await waitFor(() => expect(runCheck).toHaveBeenCalledWith('/proj'));
    expect((await screen.findByTestId('agent-check-result')).textContent).toContain('unknown tool');
  });

  it('creates a new agent from a name', async () => {
    const agents = {
      list: vi.fn().mockResolvedValue([]),
      read: vi.fn().mockResolvedValue('---\nname: new-one\n---\n'),
      write: vi.fn(),
      create: vi.fn().mockResolvedValue({ path: 'agents/new-one/agent.md' }),
    };
    (window as unknown as { koderApi: unknown }).koderApi = { agents, workspaces: { runCheck: vi.fn() } };
    render(
      <I18nProvider initialLocale="en">
        <AgentsView workspace={{ id: 'w1', name: 'p', localPath: '/proj' } as WorkspaceRecord} />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByTestId('new-agent-btn'));
    fireEvent.change(screen.getByTestId('new-agent-input'), { target: { value: 'New-One' } });
    fireEvent.click(screen.getByTestId('create-agent-btn'));
    await waitFor(() => expect(agents.create).toHaveBeenCalledWith({ workspaceId: 'w1', base: '', name: 'new-one' }));
    await waitFor(() => expect(agents.read).toHaveBeenCalled());
  });
});
