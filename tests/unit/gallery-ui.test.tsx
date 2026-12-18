// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GalleryView } from '../../src/renderer/src/features/gallery/GalleryView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { GalleryEntry, WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

const entry = (o: Partial<GalleryEntry>): GalleryEntry => ({
  name: 'pdf', kind: 'skills', title: 'PDF', description: 'Read PDFs',
  accountCopy: null, installedInProject: false, installable: true, ...o,
});

function setup(items: GalleryEntry[], install = vi.fn().mockResolvedValue({ ok: true, written: 2 })) {
  const gallery = { list: vi.fn().mockResolvedValue(items), install, upgrade: vi.fn().mockResolvedValue({ ok: true, output: 'ok' }) };
  (window as unknown as { koderApi: unknown }).koderApi = { gallery };
  const onSkillsChanged = vi.fn();
  render(
    <I18nProvider initialLocale="en">
      <GalleryView workspace={{ id: 'w1', name: 'p' } as WorkspaceRecord} connected onOpenAuth={() => undefined} onSkillsChanged={onSkillsChanged} />
    </I18nProvider>,
  );
  return { gallery, onSkillsChanged };
}

describe('GalleryView', () => {
  it('installs a skill in one click and refreshes the slash list', async () => {
    const { gallery, onSkillsChanged } = setup([entry({}), entry({ name: 'web', kind: 'tools', title: 'Web', installable: false })]);
    fireEvent.click(await screen.findByTestId('gallery-install-pdf'));
    await waitFor(() => expect(gallery.install).toHaveBeenCalledWith({ workspaceId: 'w1', name: 'pdf', overwrite: false }));
    expect(await screen.findByTestId('gallery-notice')).toBeTruthy();
    expect(onSkillsChanged).toHaveBeenCalled();
    expect(screen.queryByTestId('gallery-install-web')).toBeNull(); // tools are not installed into a project
  });

  it('asks before replacing an installed skill and before upgrading the account copy', async () => {
    const { gallery } = setup([entry({ installedInProject: true, accountCopy: 'outdated' })]);
    fireEvent.click(await screen.findByTestId('gallery-install-pdf'));
    expect(gallery.install).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('gallery-confirm-btn'));
    await waitFor(() => expect(gallery.install).toHaveBeenCalledWith({ workspaceId: 'w1', name: 'pdf', overwrite: true }));
    fireEvent.click(screen.getByTestId('gallery-upgrade-pdf'));
    expect(gallery.upgrade).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByTestId('gallery-confirm-btn'));
    await waitFor(() => expect(gallery.upgrade).toHaveBeenCalledWith('pdf'));
  });

  it('filters by kind and search', async () => {
    setup([entry({}), entry({ name: 'web', kind: 'tools', title: 'Web', description: 'Browse' })]);
    await screen.findByTestId('gallery-pdf');
    fireEvent.click(screen.getByTestId('gallery-filter-tools'));
    expect(screen.queryByTestId('gallery-pdf')).toBeNull();
    expect(screen.getByTestId('gallery-web')).toBeTruthy();
    fireEvent.change(screen.getByTestId('gallery-search'), { target: { value: 'zzz' } });
    expect(screen.queryByTestId('gallery-web')).toBeNull();
  });
});
