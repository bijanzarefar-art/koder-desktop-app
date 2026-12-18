// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';
import { ModelPicker } from '../../src/renderer/src/features/chat/ModelPicker';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { KoderDesktopApi } from '../../src/shared/ipc';

afterEach(() => {
  cleanup();
  delete (window as { koderApi?: unknown }).koderApi;
});

describe('ApiProvider', () => {
  it('gives a screen the injected API, with no window global at all', async () => {
    const get = vi.fn(async () => ({ exists: true, model: 'opus' }));
    const api = { coder: { get, set: vi.fn() } } as unknown as KoderDesktopApi;
    expect((window as { koderApi?: unknown }).koderApi).toBeUndefined();
    render(
      <ApiProvider api={api}>
        <I18nProvider initialLocale="en">
          <ModelPicker workspaceId="w" />
        </I18nProvider>
      </ApiProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('model-picker-btn').textContent).toContain('Opus'));
    expect(get).toHaveBeenCalledWith('w');
  });
});
