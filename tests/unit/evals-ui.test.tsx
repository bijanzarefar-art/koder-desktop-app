// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EvalsView } from '../../src/renderer/src/features/evals/EvalsView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

const ev = {
  path: 'evals/q.md', file: 'q', name: 'q', target: 'writer', targetKind: 'agent', runnable: true,
  cases: [{ name: 'mentions farmer', checks: 2 }, { name: 'quotes price', checks: 1 }],
};

function setup(run: ReturnType<typeof vi.fn>) {
  const evals = { list: vi.fn().mockResolvedValue([ev]), read: vi.fn().mockResolvedValue('---\nname: q\n---\n'), write: vi.fn(), create: vi.fn(), run };
  (window as unknown as { koderApi: unknown }).koderApi = { evals, agents: { list: vi.fn().mockResolvedValue([]) } };
  render(
    <I18nProvider initialLocale="en">
      <EvalsView workspace={{ id: 'w1', name: 'p', localPath: '/proj' } as WorkspaceRecord} />
    </I18nProvider>,
  );
  return evals;
}

describe('EvalsView', () => {
  it('asks before running, then marks each case pass or fail', async () => {
    const run = vi.fn().mockResolvedValue({ ok: false, cases: [{ name: 'mentions farmer', status: 'pass' }, { name: 'quotes price', status: 'fail' }], output: '1/2' });
    setup(run);
    fireEvent.click(await screen.findByTestId('eval-q'));
    fireEvent.click(await screen.findByTestId('eval-run-btn'));
    expect(run).not.toHaveBeenCalled(); // the confirmation comes first: a run spends credits
    fireEvent.click(await screen.findByTestId('eval-confirm-run-btn'));
    await waitFor(() => expect(run).toHaveBeenCalledWith({ workspaceId: 'w1', name: 'q', lastOnly: false }));
    expect((await screen.findByTestId('eval-verdict')).textContent).toContain('1/2');
    expect(screen.getByTestId('eval-verdict').textContent).toContain('Some cases failed');
  });

  it('reads the latest result without a confirmation', async () => {
    const run = vi.fn().mockResolvedValue({ ok: true, cases: [{ name: 'mentions farmer', status: 'pass' }], output: 'ok' });
    setup(run);
    fireEvent.click(await screen.findByTestId('eval-q'));
    fireEvent.click(await screen.findByTestId('eval-last-btn'));
    await waitFor(() => expect(run).toHaveBeenCalledWith({ workspaceId: 'w1', name: 'q', lastOnly: true }));
  });
});
