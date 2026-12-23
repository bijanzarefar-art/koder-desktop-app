// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelPicker } from '../../src/renderer/src/features/chat/ModelPicker';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';

afterEach(cleanup);

function setup(initial: { exists: boolean; model?: string; effort?: string }) {
  let state = initial;
  const coder = {
    get: vi.fn(async () => state),
    set: vi.fn(async ({ key, value }: { key: 'model' | 'effort'; value: string | null }) => {
      state = { ...state, [key]: value ?? undefined };
      return state;
    }),
  };
  (window as unknown as { koderApi: unknown }).koderApi = { coder };
  render(<I18nProvider initialLocale="en"><ModelPicker workspaceId="w1" /></I18nProvider>);
  return coder;
}

describe('ModelPicker', () => {
  it('shows the project model and saves a new model and effort', async () => {
    const coder = setup({ exists: true, model: 'sonnet' });
    await waitFor(() => expect(screen.getByTestId('model-picker-btn').textContent).toContain('Sonnet'));
    fireEvent.click(screen.getByTestId('model-picker-btn'));
    fireEvent.click(screen.getByTestId('model-opus'));
    await waitFor(() => expect(coder.set).toHaveBeenCalledWith({ workspaceId: 'w1', key: 'model', value: 'opus' }));
    await waitFor(() => expect(screen.getByTestId('model-picker-btn').textContent).toContain('Opus'));
    fireEvent.click(screen.getByTestId('effort-high'));
    await waitFor(() => expect(coder.set).toHaveBeenCalledWith({ workspaceId: 'w1', key: 'effort', value: 'high' }));
    fireEvent.click(screen.getByTestId('effort-default'));
    await waitFor(() => expect(coder.set).toHaveBeenCalledWith({ workspaceId: 'w1', key: 'effort', value: null }));
  });

  it('before the coder agent exists, explains why and does not let you pick', async () => {
    const coder = setup({ exists: false });
    fireEvent.click(screen.getByTestId('model-picker-btn'));
    await waitFor(() => expect(screen.getByTestId('model-picker-hint')).toBeTruthy());
    fireEvent.click(screen.getByTestId('model-opus'));
    expect(coder.set).not.toHaveBeenCalled();
  });

  it('lists the platform models from /v1/models when the app can read them', async () => {
    const state = { exists: true, model: 'sonnet' };
    const coder = {
      get: vi.fn(async () => state),
      set: vi.fn(async ({ key, value }: { key: 'model' | 'effort'; value: string | null }) => ({
        ...state,
        [key]: value ?? undefined,
      })),
    };
    const list = vi.fn(async () => [
      { id: 'claude-opus-5-6', displayName: 'Claude Opus 5.6', lifecycle: 'active' as const },
      { id: 'claude-sonnet-5-6', displayName: 'Claude Sonnet 5.6', lifecycle: 'active' as const },
    ]);
    (window as unknown as { koderApi: unknown }).koderApi = { coder, models: { list } };
    render(<I18nProvider initialLocale="en"><ModelPicker workspaceId="w1" /></I18nProvider>);
    await waitFor(() => expect(list).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('model-picker-btn'));
    await waitFor(() => expect(screen.getByTestId('model-claude-sonnet-5-6')).toBeTruthy());
    expect(screen.queryByTestId('model-opus')).toBeNull();
    fireEvent.click(screen.getByTestId('model-claude-sonnet-5-6'));
    await waitFor(() =>
      expect(coder.set).toHaveBeenCalledWith({
        workspaceId: 'w1',
        key: 'model',
        value: 'claude-sonnet-5-6',
      }),
    );
  });

  it('keeps the fixed choices when the platform model list cannot be read', async () => {
    const coder = { get: vi.fn(async () => ({ exists: true, model: 'sonnet' })), set: vi.fn() };
    const list = vi.fn(async () => {
      throw new Error('offline');
    });
    (window as unknown as { koderApi: unknown }).koderApi = { coder, models: { list } };
    render(<I18nProvider initialLocale="en"><ModelPicker workspaceId="w1" /></I18nProvider>);
    await waitFor(() => expect(list).toHaveBeenCalled());
    fireEvent.click(screen.getByTestId('model-picker-btn'));
    await waitFor(() => expect(screen.getByTestId('model-opus')).toBeTruthy());
  });
});
