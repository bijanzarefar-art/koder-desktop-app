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
});
