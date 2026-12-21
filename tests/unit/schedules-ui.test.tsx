// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { SchedulesView } from '../../src/renderer/src/features/schedules/SchedulesView';
import type { KoderDesktopApi } from '../../src/shared/ipc';

afterEach(() => {
  delete window.koderApi;
});

describe('SchedulesView UI (RTL + LTR Cron lock + Local/Cloud)', () => {
  it('locks cron input to dir="ltr" inside RTL mode and creates local schedules', async () => {
    const createLocal = vi.fn().mockResolvedValue({
      id: 's1',
      name: 'Nightly',
      workspaceId: 'w1',
      prompt: 'Run tests',
      cronExpr: '0 2 * * *',
      timezone: 'UTC',
      permissionPolicy: 'ask',
      missedPolicy: 'skip',
      timeoutSec: 300,
      enabled: true,
      nextRunAt: Date.now() + 60000,
    });

    window.koderApi = {
      schedules: {
        listLocal: vi.fn().mockResolvedValue([]),
        createLocal,
        updateLocal: vi.fn().mockResolvedValue({}),
        deleteLocal: vi.fn().mockResolvedValue(undefined),
        runNow: vi.fn().mockResolvedValue({}),
        listRuns: vi.fn().mockResolvedValue([]),
        readLog: vi.fn().mockResolvedValue(''),
        previewCron: vi.fn().mockResolvedValue({
          valid: true,
          upcoming: ['2026-12-19T02:00:00.000Z'],
        }),
        listCloud: vi.fn().mockResolvedValue([]),
        triggerCloud: vi.fn().mockResolvedValue({ ok: true, fired: 0 }),
      },
      events: {
        onStream: () => () => undefined,
        onDiffReady: () => () => undefined,
        onAuthRequired: () => () => undefined,
        onScheduleUpdated: () => () => undefined,
        onUpdaterStatus: () => () => undefined,
      },
    } as unknown as KoderDesktopApi;

    render(
      <I18nProvider initialLocale="fa">
        <SchedulesView
          workspaces={[
            {
              id: 'w1',
              name: 'My Repo',
              localPath: '/tmp/repo',
              cloudWorkspace: null,
              defaultMode: 'local',
              permissionPolicy: 'ask',
              resourcePreset: 'balanced',
              localOnly: false,
              allowOutsideSandbox: true,
              pinned: false,
              lastOpenedAt: 1,
            },
          ]}
          connected={false}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByTestId('new-schedule-btn'));
    const cronInput = screen.getByTestId('cron-expr-input');
    expect(cronInput).toHaveAttribute('dir', 'ltr');

    fireEvent.change(screen.getByTestId('schedule-name-input'), { target: { value: 'Nightly' } });
    fireEvent.change(cronInput, { target: { value: '0 2 * * *' } });
    fireEvent.change(screen.getByTestId('schedule-prompt-input'), {
      target: { value: 'Run tests' },
    });
    fireEvent.click(screen.getByTestId('save-schedule-btn'));

    await waitFor(() => {
      expect(createLocal).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Nightly',
          workspaceId: 'w1',
          cronExpr: '0 2 * * *',
          permissionPolicy: 'ask',
          missedPolicy: 'skip',
        }),
      );
    });
  });
});
