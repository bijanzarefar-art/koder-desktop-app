// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseRunDetail } from '../../src/main/cloud/openapi-client';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { RunDetailDialog } from '../../src/renderer/src/features/flows/RunDetailDialog';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('parseRunDetail', () => {
  it('reads steps, events and failure; survives junk', () => {
    const d = parseRunDetail({
      run: {
        id: 'r1', status: 'failed', costUsd: 0.5, failure: { message: 'boom' },
        steps: [{ agent: 'a', status: 'failed', conclusion: 'x', events: [{ type: 'tool', tool: 'Edit', ms: 5 }, 7] }],
      },
    });
    expect(d).toMatchObject({ id: 'r1', failure: 'boom', costUsd: 0.5 });
    expect(d.steps[0]?.events[0]).toMatchObject({ tool: 'Edit', ms: 5 });
    expect(parseRunDetail({ id: 'r2', status: 'completed', agents: [{ agent: 'w', conclusion: 'done' }] }).steps[0]).toMatchObject({ agent: 'w', conclusion: 'done' });
    expect(parseRunDetail(null).steps).toEqual([]);
  });
});

describe('RunDetailDialog', () => {
  it('shows live state, cost and step output', async () => {
    const getRun = vi.fn().mockResolvedValue({
      id: 'r1', flow: 'f', status: 'completed', costUsd: 0.1234, summary: 'All good',
      steps: [{ index: 0, agent: 'writer', status: 'failed', conclusion: 'the answer', events: [{ type: 'tool', tool: 'Edit', ms: 9 }] }],
    });
    (window as unknown as { koderApi: unknown }).koderApi = { flows: { getRun } };
    render(
      <I18nProvider initialLocale="en">
        <RunDetailDialog projectName="w" runId="r1" onClose={() => undefined} />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('run-cost').textContent).toBe('$0.1234'));
    expect(screen.getByText('the answer')).toBeTruthy();
    expect(screen.getByText('Edit')).toBeTruthy();
    expect(screen.queryByTestId('run-live')).toBeNull();
  });
});
