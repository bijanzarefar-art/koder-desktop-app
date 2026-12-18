// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResourcePicker } from '../../src/renderer/src/features/workspaces/ResourcePicker';
import { ResourceProfilesPanel } from '../../src/renderer/src/features/workspaces/ResourceProfilesPanel';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';

afterEach(cleanup);

function api(settings = { defaultResources: 'balanced', resourceProfiles: [{ name: 'Heavy', spec: 'cpu=6,memory=12Gi' }] as { name: string; spec: string }[] }) {
  let state = settings;
  const app = {
    getSettings: vi.fn(async () => state),
    setResources: vi.fn(async (i: { defaultResources: string; profiles: { name: string; spec: string }[] }) => {
      state = { defaultResources: i.defaultResources, resourceProfiles: i.profiles };
      return state;
    }),
  };
  (window as unknown as { koderApi: unknown }).koderApi = { app };
  return app;
}
const wrap = (ui: React.ReactElement) => render(<I18nProvider initialLocale="en">{ui}</I18nProvider>);

describe('ResourcePicker', () => {
  it('offers default, built-in and saved profiles, and sets the chosen one', async () => {
    api();
    const onChange = vi.fn();
    wrap(<ResourcePicker id="r" value="default" onChange={onChange} />);
    await waitFor(() => expect(screen.getByRole('option', { name: /Heavy/ })).toBeTruthy());
    expect(screen.getByRole('option', { name: /Default \(Balanced\)/ })).toBeTruthy();
    fireEvent.change(screen.getByTestId('resource-select'), { target: { value: 'cpu=6,memory=12Gi' } });
    expect(onChange).toHaveBeenCalledWith('cpu=6,memory=12Gi');
    fireEvent.change(screen.getByTestId('resource-select'), { target: { value: 'off' } });
    expect(onChange).toHaveBeenLastCalledWith('off');
  });

  it('sets CPU and memory by hand, only when valid', async () => {
    api();
    const onChange = vi.fn();
    wrap(<ResourcePicker id="r" value="default" onChange={onChange} />);
    fireEvent.change(screen.getByTestId('resource-select'), { target: { value: '__custom' } });
    fireEvent.change(screen.getByTestId('resource-memory'), { target: { value: '4GB' } });
    expect((screen.getByTestId('resource-apply') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('resource-cpu'), { target: { value: '3' } });
    fireEvent.change(screen.getByTestId('resource-memory'), { target: { value: '6Gi' } });
    fireEvent.click(screen.getByTestId('resource-apply'));
    expect(onChange).toHaveBeenCalledWith('cpu=3,memory=6Gi');
  });

  it('shows a limit that matches no profile as custom', async () => {
    api();
    wrap(<ResourcePicker id="r" value="cpu=9,memory=1Gi" onChange={() => undefined} />);
    expect(screen.getByTestId('resource-custom')).toBeTruthy();
    expect((screen.getByTestId('resource-select') as HTMLSelectElement).value).toBe('__custom');
  });
});

describe('ResourceProfilesPanel', () => {
  it('changes the default, adds a profile and deletes one (default falls back)', async () => {
    const app = api({ defaultResources: 'cpu=6,memory=12Gi', resourceProfiles: [{ name: 'Heavy', spec: 'cpu=6,memory=12Gi' }] });
    wrap(<ResourceProfilesPanel />);
    await waitFor(() => expect(screen.getByTestId('profile-Heavy')).toBeTruthy());

    fireEvent.change(screen.getByTestId('default-resources-select'), { target: { value: 'off' } });
    await waitFor(() => expect(app.setResources).toHaveBeenCalledWith({ defaultResources: 'off', profiles: [{ name: 'Heavy', spec: 'cpu=6,memory=12Gi' }] }));

    fireEvent.change(screen.getByTestId('profile-name'), { target: { value: 'Tiny' } });
    fireEvent.change(screen.getByTestId('profile-cpu'), { target: { value: '0.5' } });
    fireEvent.change(screen.getByTestId('profile-memory'), { target: { value: '512Mi' } });
    fireEvent.click(screen.getByTestId('profile-add'));
    await waitFor(() => expect(screen.getByTestId('profile-Tiny')).toBeTruthy());

    fireEvent.change(screen.getByTestId('default-resources-select'), { target: { value: 'cpu=0.5,memory=512Mi' } });
    await waitFor(() => expect(app.setResources).toHaveBeenLastCalledWith(expect.objectContaining({ defaultResources: 'cpu=0.5,memory=512Mi' })));
    fireEvent.click(screen.getByTestId('profile-delete-Tiny'));
    await waitFor(() => expect(app.setResources).toHaveBeenLastCalledWith({ defaultResources: 'balanced', profiles: [{ name: 'Heavy', spec: 'cpu=6,memory=12Gi' }] }));
  });

  it('will not add a duplicate or invalid profile', async () => {
    api();
    wrap(<ResourceProfilesPanel />);
    await waitFor(() => expect(screen.getByTestId('profile-Heavy')).toBeTruthy());
    fireEvent.change(screen.getByTestId('profile-name'), { target: { value: 'heavy' } });
    fireEvent.change(screen.getByTestId('profile-cpu'), { target: { value: '1' } });
    expect((screen.getByTestId('profile-add') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('profile-name'), { target: { value: 'Other' } });
    fireEvent.change(screen.getByTestId('profile-cpu'), { target: { value: 'x' } });
    expect((screen.getByTestId('profile-add') as HTMLButtonElement).disabled).toBe(true);
  });
});
