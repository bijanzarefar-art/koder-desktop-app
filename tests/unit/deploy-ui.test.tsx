// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeployView } from '../../src/renderer/src/features/deploy/DeployView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

function setup(run: ReturnType<typeof vi.fn>) {
  (window as unknown as { koderApi: unknown }).koderApi = { deploy: { run } };
  render(
    <I18nProvider initialLocale="en">
      <DeployView workspace={{ id: 'w1', name: 'Shop', localPath: '/proj' } as WorkspaceRecord} />
    </I18nProvider>,
  );
}

describe('DeployView', () => {
  it('cannot deploy before a preview, then needs the name typed back', async () => {
    const run = vi.fn().mockResolvedValue({ ok: true, output: 'would add 2 files', revisions: [] });
    setup(run);
    expect((screen.getByTestId('deploy-open-btn') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('deploy-preview-btn'));
    await waitFor(() => expect(run).toHaveBeenCalledWith({ workspaceId: 'w1', action: { kind: 'preview', target: 'shop' } }));
    await waitFor(() => expect((screen.getByTestId('deploy-open-btn') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId('deploy-open-btn'));
    const confirm = await screen.findByTestId('deploy-confirm-btn');
    expect((confirm as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('deploy-confirm-input'), { target: { value: 'shop' } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(run).toHaveBeenCalledWith({ workspaceId: 'w1', action: { kind: 'deploy', target: 'shop', confirmName: 'shop', allowDelete: false } }),
    );
  });

  it('a failed preview keeps Deploy off', async () => {
    setup(vi.fn().mockResolvedValue({ ok: false, output: 'check failed', revisions: [] }));
    fireEvent.click(screen.getByTestId('deploy-preview-btn'));
    await screen.findByTestId('deploy-result');
    expect((screen.getByTestId('deploy-open-btn') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists revisions from history and previews a restore', async () => {
    const run = vi.fn().mockResolvedValue({ ok: true, output: 'r-ab12 today', revisions: ['r-ab12'] });
    setup(run);
    fireEvent.click(screen.getByTestId('deploy-history-btn'));
    fireEvent.click(await screen.findByTestId('restore-r-ab12'));
    fireEvent.change(await screen.findByTestId('restore-path'), { target: { value: 'agents/a/agent.md' } });
    fireEvent.click(screen.getByTestId('restore-preview-btn'));
    await waitFor(() =>
      expect(run).toHaveBeenCalledWith({ workspaceId: 'w1', action: { kind: 'restore-preview', target: 'shop', path: 'agents/a/agent.md', revision: 'r-ab12' } }),
    );
    expect(await screen.findByTestId('restore-confirm-input')).toBeTruthy();
  });
});
