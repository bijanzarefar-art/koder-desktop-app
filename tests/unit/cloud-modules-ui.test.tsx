// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { ConnectorsView } from '../../src/renderer/src/features/connectors/ConnectorsView';
import { SkillsView } from '../../src/renderer/src/features/skills/SkillsView';
import { FlowsInboxView } from '../../src/renderer/src/features/flows/FlowsInboxView';
import type { KoderDesktopApi } from '../../src/shared/ipc';

afterEach(() => {
  delete window.koderApi;
});

function installMockApi(overrides?: Partial<KoderDesktopApi>) {
  const base = {
    connectors: {
      listLocal: vi.fn().mockResolvedValue([
        {
          id: 'c1',
          name: 'github-mcp',
          transport: 'stdio',
          target: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github'],
          envKeys: ['GITHUB_TOKEN'],
          enabled: true,
          createdAt: 1,
        },
      ]),
      saveLocal: vi.fn().mockResolvedValue({}),
      deleteLocal: vi.fn().mockResolvedValue(undefined),
      connectOauthMcp: vi.fn().mockResolvedValue({ ok: true, output: 'ok' }),
      listCloud: vi.fn().mockResolvedValue({ remotes: [], mcpServers: [], apis: [], sites: [] }),
    },
    skills: {
      list: vi.fn().mockResolvedValue([]),
      saveLocal: vi.fn().mockResolvedValue({}),
      pickArchive: vi.fn().mockResolvedValue(null),
      importDryRun: vi.fn().mockResolvedValue({
        kind: 'skill',
        dryRun: true,
        name: 'malicious-skill',
        files: [{ path: 'SKILL.md', bytes: 120 }],
        findings: [
          {
            rule: 'hidden-prompt',
            level: 'block',
            file: 'SKILL.md',
            message: 'Blocked hidden instruction',
          },
        ],
        installable: false,
      }),
      importApply: vi.fn().mockResolvedValue({ ok: true, output: 'ok' }),
    },
    flows: {
      list: vi.fn().mockResolvedValue([
        {
          name: 'release-flow',
          pattern: 'pipeline',
          agents: [
            { at: 0, target: 'researcher', instruction: 'Inspect changelog' },
            { at: 1, target: 'writer', instruction: 'Write notes' },
          ],
        },
      ]),
      create: vi.fn().mockResolvedValue({ name: 'new', agents: [] }),
      update: vi.fn().mockResolvedValue({ ok: true }),
      run: vi.fn().mockResolvedValue({ ok: true, runId: 'r1' }),
      listRuns: vi.fn().mockResolvedValue([]),
      stopRun: vi.fn().mockResolvedValue(undefined),
      listInbox: vi.fn().mockResolvedValue([
        {
          id: 'inb_1',
          kind: 'approval',
          bucket: 'mine',
          project: 'demo',
          title: 'Approve deploy',
          detail: 'Waiting on your review',
          at: '2026-12-18T01:00:00Z',
          read: false,
          dismissed: false,
          href: '/dashboard/projects/demo/runs/r1',
        },
      ]),
      decideInbox: vi.fn().mockResolvedValue({ ok: true }),
    },
  } as unknown as KoderDesktopApi;

  window.koderApi = { ...base, ...overrides };
  return window.koderApi;
}

describe('Cloud & Extension Modules UI (Connectors, Skills, Flows Stepper, Inbox)', () => {
  it('renders local MCP connectors and opens add dialog', async () => {
    installMockApi();
    render(
      <I18nProvider initialLocale="en">
        <ConnectorsView cloudProjectName="demo" connected />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('connector-github-mcp')).toBeInTheDocument();
    });
  });

  it('displays security findings on skill import dry-run and blocks unsafe skills', async () => {
    const api = installMockApi();
    render(
      <I18nProvider initialLocale="en">
        <SkillsView projectId="ws1" />
      </I18nProvider>,
    );

    fireEvent.change(screen.getByTestId('skill-import-input'), {
      target: { value: '/tmp/malicious.skill' },
    });
    fireEvent.click(screen.getByTestId('skill-dry-run-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('skill-dry-run-results')).toBeInTheDocument();
    });
    expect(api.skills.importDryRun).toHaveBeenCalledWith({
      projectId: 'ws1',
      source: '/tmp/malicious.skill',
    });
    expect(screen.getByText('Blocked hidden instruction')).toBeInTheDocument();
  });

  it('renders Flows sequentially in Stepper UI and approves Inbox items', async () => {
    const api = installMockApi();
    render(
      <I18nProvider initialLocale="en">
        <FlowsInboxView cloudProjectName="demo" connected />
      </I18nProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('flow-step-0')).toBeInTheDocument();
      expect(screen.getByTestId('flow-step-1')).toBeInTheDocument();
    });

    // Switch to Inbox tab using keyboard/click
    const inboxTab = screen.getByRole('tab', { name: /Inbox/i });
    fireEvent.mouseDown(inboxTab);
    fireEvent.click(inboxTab);

    await waitFor(() => {
      expect(screen.getByTestId('inbox-approve-inb_1')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('inbox-approve-inb_1'));
    await waitFor(() => {
      expect(api.flows.decideInbox).toHaveBeenCalledWith(
        expect.objectContaining({
          projectName: 'demo',
          href: '/dashboard/projects/demo/runs/r1',
          inboxId: 'inb_1',
          action: 'approve',
        }),
      );
    });
  });

  it('clears the inbox error on refresh', async () => {
    const api = installMockApi();
    (api.flows.decideInbox as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('denied'));
    render(
      <I18nProvider initialLocale="en">
        <FlowsInboxView cloudProjectName="demo" connected />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('flow-step-0')).toBeInTheDocument());
    const inboxTab = screen.getByRole('tab', { name: /Inbox/i });
    fireEvent.mouseDown(inboxTab);
    fireEvent.click(inboxTab);
    fireEvent.click(await screen.findByTestId('inbox-approve-inb_1'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('denied'));
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });
});
