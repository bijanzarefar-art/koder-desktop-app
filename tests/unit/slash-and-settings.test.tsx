// @vitest-environment jsdom
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { ChatView } from '../../src/renderer/src/features/chat/ChatView';
import { KoderCliOps } from '../../src/main/koder/cli-ops';
import type { SkillSummary, WorkspaceRecord } from '../../src/shared/types';

// jsdom has no ResizeObserver, which Radix Switch measures with.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;

const skills: SkillSummary[] = [
  {
    name: 'review-pr',
    scope: 'local',
    kind: 'skill',
    path: '/w/skills/review-pr/SKILL.md',
    description: 'Review a pull request',
    content: '',
  },
  {
    name: 'deploy-check',
    scope: 'local',
    kind: 'command',
    path: '/w/.claude/commands/deploy-check.md',
    description: 'Check before deploying',
    argumentHint: '<env>',
    content: '',
  },
  {
    name: 'gallery-only',
    scope: 'cloud',
    path: 'cloud://gallery/gallery-only',
    description: 'Not installed locally',
    content: '',
  },
];

const ws: WorkspaceRecord = {
  id: 'w1',
  name: 'Demo',
  localPath: '/tmp/demo',
  cloudWorkspace: null,
  defaultMode: 'local',
  permissionPolicy: 'ask',
  resourcePreset: 'balanced',
  localOnly: false,
  allowOutsideSandbox: true,
  pinned: false,
  lastOpenedAt: Date.now(),
};

function renderChat(overrides: Partial<Parameters<typeof ChatView>[0]> = {}) {
  const props: Parameters<typeof ChatView>[0] = {
    mode: 'chat',
    activeSession: null,
    messages: [],
    liveState: { streaming: false, liveText: '', liveTools: [] },
    skills,
    workspaces: [ws],
    activeWorkspace: ws,
    assistantMode: false,
    onAssistantModeChange: () => undefined,
    onSelectWorkspace: () => undefined,
    onOpenFolder: () => undefined,
    onNewProject: () => undefined,
    onEditProject: () => undefined,
    onUpdateWorkspace: () => undefined,
    onDeleteWorkspace: () => undefined,
    onRunCheck: () => undefined,
    onAppCommand: () => undefined,
    onSendMessage: () => undefined,
    onCancelTurn: () => undefined,
    onResumeSession: () => undefined,
    ...overrides,
  };
  render(
    <I18nProvider initialLocale="en">
      <ChatView {...props} />
    </I18nProvider>,
  );
  return props;
}

describe('Slash commands in the composer', () => {
  it('lists local skills and commands when "/" is typed, and never cloud gallery entries', () => {
    renderChat();
    expect(screen.queryByTestId('slash-menu')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('chat-composer'), { target: { value: '/' } });
    expect(screen.getByTestId('slash-menu')).toBeInTheDocument();
    expect(screen.getByTestId('slash-item-review-pr')).toBeInTheDocument();
    expect(screen.getByTestId('slash-item-deploy-check')).toBeInTheDocument();
    expect(screen.queryByTestId('slash-item-gallery-only')).not.toBeInTheDocument();
  });

  it('filters while typing and inserts "/name " on click and on Enter', () => {
    renderChat();
    const composer = screen.getByTestId('chat-composer') as HTMLTextAreaElement;

    fireEvent.change(composer, { target: { value: '/rev' } });
    expect(screen.queryByTestId('slash-item-deploy-check')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('slash-item-review-pr'));
    expect(composer.value).toBe('/review-pr ');

    fireEvent.change(composer, { target: { value: 'please /dep' } });
    fireEvent.keyDown(composer, { key: 'Enter' });
    expect(composer.value).toBe('please /deploy-check ');
  });

  it('does not send the message when Enter picks a menu entry, and Escape closes the menu', () => {
    const props = renderChat({ onSendMessage: vi.fn() });
    const composer = screen.getByTestId('chat-composer');
    fireEvent.change(composer, { target: { value: '/rev' } });
    fireEvent.keyDown(composer, { key: 'Enter' });
    expect(props.onSendMessage).not.toHaveBeenCalled();

    fireEvent.change(composer, { target: { value: '/' } });
    fireEvent.keyDown(composer, { key: 'Escape' });
    expect(screen.queryByTestId('slash-menu')).not.toBeInTheDocument();
  });

  it('runs built-in app commands instead of inserting text', () => {
    const onAppCommand = vi.fn();
    renderChat({ onAppCommand });
    const composer = screen.getByTestId('chat-composer') as HTMLTextAreaElement;
    fireEvent.change(composer, { target: { value: '/settings' } });
    fireEvent.click(screen.getByTestId('slash-item-settings'));
    expect(onAppCommand).toHaveBeenCalledWith('settings');
    expect(composer.value).toBe('');
  });

  it('keeps chat settings and project settings on the first page, as popovers', () => {
    const onAssistantModeChange = vi.fn();
    renderChat({ onAssistantModeChange });

    expect(screen.queryByTestId('chat-settings-btn')).toBeNull();
    const assist = screen.getByTestId('assistant-mode-btn');
    expect(assist.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(assist);
    expect(onAssistantModeChange).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByTestId('workspace-selector'));
    expect(screen.getByTestId('project-settings-panel')).toBeInTheDocument();
    expect(screen.getByTestId('permission-ask-btn')).toBeInTheDocument();
  });
});

describe('Skill discovery for slash commands', () => {
  it('reads every folder koder reads, skips user-invocable:false, and reads command files', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-skills-'));
    try {
      const mk = (rel: string, body: string) => {
        const file = path.join(root, rel);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, body, 'utf8');
      };
      mk('skills/alpha/SKILL.md', '---\nname: alpha\ndescription: Alpha skill\n---\nbody');
      mk('.claude/skills/beta/SKILL.md', '---\ndescription: "Beta skill"\n---\nbody');
      mk('.agents/skills/hidden/SKILL.md', '---\ndescription: Hidden\nuser-invocable: false\n---\n');
      mk('.claude/commands/ship.md', '---\ndescription: Ship it\nargument-hint: <env>\n---\n');

      const ops = new KoderCliOps(null as never, null as never, null as never);
      const found = ops
        .listLocalWorkspaceSkills(root)
        .filter((s) => s.path.startsWith(root));
      const byName = Object.fromEntries(found.map((s) => [s.name, s]));

      expect(Object.keys(byName).sort()).toEqual(['alpha', 'beta', 'ship']);
      expect(byName.alpha.description).toBe('Alpha skill');
      expect(byName.beta.description).toBe('Beta skill');
      expect(byName.ship.kind).toBe('command');
      expect(byName.ship.argumentHint).toBe('<env>');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
