// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { MarkdownMessage } from '../../src/renderer/src/components/MarkdownMessage';
import { WorkspaceBar } from '../../src/renderer/src/features/workspaces/WorkspaceBar';
import { DiffApprovalDrawer } from '../../src/renderer/src/features/code/DiffApprovalDrawer';
import type { KoderDesktopApi } from '../../src/shared/ipc';
import type { PendingDiffBundle, WorkspaceRecord } from '../../src/shared/types';

describe('Chat, Code, Workspace & Diff Approval Drawer UI', () => {
  it('renders RTL prose with dir="auto", <bdi dir="ltr"> inline tokens, and LTR fenced code blocks', () => {
    const { container } = render(
      <I18nProvider initialLocale="fa">
        <MarkdownMessage
          text={'فایل `src/main/index.ts` بررسی شد:\n```ts\nconst x = 1;\n```'}
        />
      </I18nProvider>,
    );

    const p = container.querySelector('p[dir="auto"]');
    expect(p).toBeInTheDocument();
    const bdi = container.querySelector('bdi[dir="ltr"]');
    expect(bdi?.textContent).toBe('src/main/index.ts');
    const codeBox = container.querySelector('div[dir="ltr"] pre');
    expect(codeBox?.textContent).toContain('const x = 1;');
  });

  it('requires explicit confirmation modal before switching workspace from Ask to Auto-approve', () => {
    const onUpdate = vi.fn();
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

    render(
      <I18nProvider initialLocale="en">
        <WorkspaceBar
          workspaces={[ws]}
          activeWorkspace={ws}
          onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined}
          onUpdateWorkspace={onUpdate}
          onDeleteWorkspace={() => undefined}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByTestId('permission-toggle-btn'));
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('confirm-auto-approve-btn'));
    expect(onUpdate).toHaveBeenCalledWith({ id: 'w1', permissionPolicy: 'auto_approve' });
  });

  it('renders unified diff strictly dir="ltr" and invokes approve/reject handlers', () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const diff: PendingDiffBundle = {
      sessionId: 's1',
      workspaceId: 'w1',
      workspacePath: '/tmp/demo',
      createdAt: Date.now(),
      isGitRepo: true,
      files: [
        {
          path: 'src/app.ts',
          status: 'modified',
          additions: 1,
          deletions: 1,
          patch: '@@ -1 +1 @@\n-const a = 1;\n+const a = 2;',
        },
      ],
    };

    const { container } = render(
      <I18nProvider initialLocale="fa">
        <DiffApprovalDrawer
          open
          diffBundle={diff}
          onClose={() => undefined}
          onApprove={onApprove}
          onReject={onReject}
        />
      </I18nProvider>,
    );

    const ltrDiff = container.querySelector('[data-testid="diff-approval-drawer"] div[dir="ltr"]');
    expect(ltrDiff).toBeInTheDocument();
    expect(ltrDiff?.textContent).toContain('+const a = 2;');

    fireEvent.click(screen.getByTestId('approve-diff-btn'));
    expect(onApprove).toHaveBeenCalledWith('s1');

    fireEvent.click(screen.getByTestId('reject-diff-btn'));
    expect(onReject).toHaveBeenCalledWith('s1');
  });

  it('defines a new project in Code, binds a local folder, and creates a Foldrun cloud project', async () => {
    const onCreateWorkspace = vi.fn();
    const createCloudWorkspace = vi.fn().mockResolvedValue({
      name: 'persian-app',
      hasCoder: true,
    });
    window.koderApi = {
      workspaces: {
        pickFolder: vi.fn().mockResolvedValue('/tmp/my-persian-app'),
      },
      auth: {
        listCloudWorkspaces: vi.fn().mockResolvedValue([]),
        createCloudWorkspace,
      },
    } as unknown as KoderDesktopApi;

    render(
      <I18nProvider initialLocale="en">
        <WorkspaceBar
          workspaces={[]}
          activeWorkspace={null}
          connected
          onSelectWorkspace={() => undefined}
          onOpenFolder={() => undefined}
          onCreateWorkspace={onCreateWorkspace}
          onUpdateWorkspace={() => undefined}
          onDeleteWorkspace={() => undefined}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByTestId('new-project-btn'));
    fireEvent.click(screen.getByTestId('browse-project-folder-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('project-folder-input')).toHaveValue('/tmp/my-persian-app');
    });

    fireEvent.click(screen.getByTestId('cloud-bind-create-tab'));
    fireEvent.change(screen.getByTestId('new-cloud-project-input'), {
      target: { value: 'persian-app' },
    });
    fireEvent.click(screen.getByTestId('save-project-btn'));

    await waitFor(() => {
      expect(createCloudWorkspace).toHaveBeenCalledWith({
        name: 'persian-app',
        withCoder: true,
      });
      expect(onCreateWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'my-persian-app',
          localPath: '/tmp/my-persian-app',
          cloudWorkspace: 'persian-app',
          defaultMode: 'local',
          permissionPolicy: 'ask',
        }),
      );
    });
    delete window.koderApi;
  });
});
