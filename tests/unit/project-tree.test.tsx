// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { groupCodeSessions, ProjectSessionTree } from '../../src/renderer/src/features/code/ProjectSessionTree';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { SessionRecord, WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

const ws = (id: string, name: string) => ({ id, name, localPath: `/${name}` }) as WorkspaceRecord;
const ses = (id: string, workspaceId: string | null, mode: 'chat' | 'code' = 'code') => ({ id, title: `T-${id}`, workspaceId, mode }) as SessionRecord;

const workspaces = [ws('a', 'alpha'), ws('b', 'beta')];
const sessions = [ses('1', 'a'), ses('2', 'a'), ses('3', 'b'), ses('4', null), ses('5', 'gone'), ses('6', 'a', 'chat')];

describe('groupCodeSessions', () => {
  it('gives each project its own code sessions and keeps orphans reachable; chats stay out', () => {
    const g = groupCodeSessions(workspaces, sessions);
    expect(g.byProject.map((p) => [p.workspace.id, p.sessions.map((s) => s.id)])).toEqual([['a', ['1', '2']], ['b', ['3']]]);
    expect(g.loose.map((s) => s.id)).toEqual(['4', '5']);
  });
});

describe('ProjectSessionTree', () => {
  function setup(extra: Partial<Parameters<typeof ProjectSessionTree>[0]> = {}) {
    const props = {
      workspaces, sessions, activeWorkspaceId: 'a', activeSessionId: '1', searching: false,
      onSelectSession: vi.fn(), onNewSession: vi.fn(), onDeleteSession: vi.fn(), onRenameSession: vi.fn(), onEditProject: vi.fn(), onRemoveProject: vi.fn(), onOpenFolder: vi.fn(), onAddProject: vi.fn(), ...extra,
    };
    render(<I18nProvider initialLocale="en"><ProjectSessionTree {...props} /></I18nProvider>);
    return props;
  }

  it('shows projects with their conversations, never chat-mode ones', () => {
    setup();
    expect(screen.getByTestId('project-a').textContent).toContain('T-1');
    expect(screen.getByTestId('project-b').textContent).toContain('T-3');
    expect(screen.getByTestId('project-b').textContent).not.toContain('T-1');
    expect(screen.queryByText('T-6')).toBeNull();
    expect(screen.getByTestId('project-none').textContent).toContain('T-4');
  });

  it('starts a new conversation inside the chosen project, opens one, collapses a project', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('project-new-b'));
    expect(p.onNewSession).toHaveBeenCalledWith('b');
    fireEvent.click(screen.getByText('T-3'));
    expect(p.onSelectSession).toHaveBeenCalledWith(sessions[2]);
    fireEvent.click(screen.getByTestId('project-toggle-a'));
    expect(screen.queryByText('T-1')).toBeNull();
    fireEvent.click(screen.getByTestId('add-project-btn'));
    expect(p.onAddProject).toHaveBeenCalled();
  });

  it('while searching, hides projects with no matching conversation', () => {
    setup({ sessions: [ses('3', 'b')], searching: true });
    expect(screen.queryByTestId('project-a')).toBeNull();
    expect(screen.getByTestId('project-b')).toBeTruthy();
  });

  it('renames a conversation in place and opens the project editor', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('code-session-title-3-rename'));
    const input = screen.getByTestId('code-session-title-3-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '  Fix login  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(p.onRenameSession).toHaveBeenCalledWith('3', 'Fix login');

    fireEvent.doubleClick(screen.getByTestId('code-session-title-1'));
    const again = screen.getByTestId('code-session-title-1-input');
    fireEvent.change(again, { target: { value: 'x' } });
    fireEvent.keyDown(again, { key: 'Escape' });
    expect(p.onRenameSession).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('project-edit-b'));
    expect(p.onEditProject).toHaveBeenCalledWith(workspaces[1]);
  });

  it('asks to remove a project and to show the folder of a project or a conversation', () => {
    const p = setup();
    fireEvent.click(screen.getByTestId('project-remove-b'));
    expect(p.onRemoveProject).toHaveBeenCalledWith(workspaces[1]);
    fireEvent.click(screen.getByTestId('project-folder-a'));
    expect(p.onOpenFolder).toHaveBeenCalledWith({ kind: 'workspace', id: 'a' });
    fireEvent.click(screen.getByTestId('code-session-folder-2'));
    expect(p.onOpenFolder).toHaveBeenCalledWith({ kind: 'session', id: '2' });
    fireEvent.click(screen.getByTestId('code-session-delete-3'));
    expect(p.onDeleteSession).toHaveBeenCalledWith('3');
  });
});
