// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../src/renderer/src/api/ApiContext';
import { FileExplorer } from '../../src/renderer/src/features/files/FileExplorer';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import { explorerTarget } from '../../src/renderer/src/lib/session-selection';
import type { BrowsePreview, FolderTarget, SessionRecord, WorkspaceRecord } from '../../src/shared/types';
import type { KoderDesktopApi } from '../../src/shared/ipc';

afterEach(cleanup);

const TREE: Record<string, Array<{ name: string; kind: 'dir' | 'file'; size: number }>> = {
  '': [{ name: 'src', kind: 'dir', size: 0 }, { name: 'README.md', kind: 'file', size: 12 }, { name: 'logo.png', kind: 'file', size: 4000 }],
  src: [{ name: 'deep', kind: 'dir', size: 0 }, { name: 'a.ts', kind: 'file', size: 5 }],
  'src/deep': [],
};

function fakeApi(previews: Record<string, BrowsePreview> = {}) {
  const folders = {
    list: vi.fn(async (_t: FolderTarget, p: string) => {
      if (!(p in TREE)) throw new Error('Not a folder');
      return { entries: TREE[p]!, truncated: false, root: '/work/my project' };
    }),
    preview: vi.fn(async (_t: FolderTarget, p: string) => previews[p] ?? { kind: 'text' as const, size: 1, content: `content of ${p}`, truncated: false }),
    open: vi.fn(async () => ({ ok: true, path: '/x' })),
    parent: vi.fn(async () => ({ target: { kind: 'folder' as const, id: 'up1' }, path: '/work' })),
    pick: vi.fn(async () => ({ target: { kind: 'folder' as const, id: 'ch1' }, path: '/elsewhere' })),
  };
  return { api: { folders } as unknown as KoderDesktopApi, folders };
}

const show = (api: KoderDesktopApi, target: FolderTarget | null) => (
  <ApiProvider api={api}>
    <I18nProvider initialLocale="en">
      <FileExplorer target={target} />
    </I18nProvider>
  </ApiProvider>
);

describe('FileExplorer', () => {
  const target: FolderTarget = { kind: 'workspace', id: 'w1' };

  it('lists the top level, opens a folder one level at a time and shows a file as text', async () => {
    const f = fakeApi();
    render(show(f.api, target));
    await screen.findByTestId('explorer-file-README.md');
    expect(f.folders.list).toHaveBeenCalledTimes(1); // only the top level so far
    fireEvent.click(screen.getByTestId('explorer-dir-src'));
    await screen.findByTestId('explorer-file-src/a.ts');
    expect(f.folders.list).toHaveBeenLastCalledWith(target, 'src');
    fireEvent.click(screen.getByTestId('explorer-file-src/a.ts'));
    await waitFor(() => expect(screen.getByTestId('explorer-preview-text').textContent).toBe('content of src/a.ts'));
    expect(screen.getByTestId('explorer-preview-text').getAttribute('dir')).toBe('ltr');
    fireEvent.click(screen.getByTestId('explorer-dir-src')); // closes again
    expect(screen.queryByTestId('explorer-file-src/a.ts')).toBeNull();
  });

  it('says so for a binary file and an empty folder, and shows an error as text', async () => {
    const f = fakeApi({ 'logo.png': { kind: 'binary', size: 4000 } });
    render(show(f.api, target));
    fireEvent.click(await screen.findByTestId('explorer-file-logo.png'));
    await screen.findByText(/Not a text file \(3\.9 KB\)/);
    fireEvent.click(screen.getByTestId('explorer-dir-src'));
    fireEvent.click(await screen.findByTestId('explorer-dir-src/deep'));
    await screen.findByText('This folder is empty');
    f.folders.preview.mockRejectedValueOnce(new Error('Path is outside the folder'));
    fireEvent.click(screen.getByTestId('explorer-file-README.md'));
    expect((await screen.findByRole('alert')).textContent).toBe('Path is outside the folder');
  });

  it('shows the folder in Finder: the selected file’s folder, or the top folder when nothing is selected', async () => {
    const f = fakeApi();
    render(show(f.api, target));
    await screen.findByTestId('explorer-file-README.md');
    fireEvent.click(screen.getByTestId('explorer-reveal-btn'));
    expect(f.folders.open).toHaveBeenLastCalledWith(target, '');
    fireEvent.click(screen.getByTestId('explorer-file-README.md'));
    fireEvent.click(screen.getByTestId('explorer-reveal-btn'));
    expect(f.folders.open).toHaveBeenLastCalledWith(target, 'README.md');
  });

  it('starts over for another conversation and reloads on refresh', async () => {
    const f = fakeApi();
    const { rerender } = render(show(f.api, target));
    fireEvent.click(await screen.findByTestId('explorer-file-README.md'));
    await screen.findByTestId('explorer-preview');
    rerender(show(f.api, { kind: 'session', id: 's9' }));
    await waitFor(() => expect(f.folders.list).toHaveBeenLastCalledWith({ kind: 'session', id: 's9' }, ''));
    expect(screen.queryByTestId('explorer-preview')).toBeNull();
    await screen.findByTestId('explorer-file-README.md');
    const before = f.folders.list.mock.calls.length;
    fireEvent.click(screen.getByTestId('explorer-refresh-btn'));
    await waitFor(() => expect(f.folders.list.mock.calls.length).toBe(before + 1));
  });

  it('asks for a project or conversation when there is none', () => {
    render(show(fakeApi().api, null));
    expect(screen.getByTestId('explorer-none')).toBeTruthy();
  });
});

describe('FileExplorer: changing folder', () => {
  const home: FolderTarget = { kind: 'workspace', id: 'w1' };
  it('shows where it is, goes up, chooses another folder, and comes back to the project folder', async () => {
    const f = fakeApi();
    render(show(f.api, home));
    await screen.findByTestId('explorer-file-README.md');
    expect(screen.getByTestId('explorer-root').textContent).toBe('/work/my project');
    expect(screen.getByTestId('explorer-root').getAttribute('dir')).toBe('ltr');
    expect(screen.queryByTestId('explorer-home-btn')).toBeNull(); // nothing to go back from yet

    fireEvent.click(screen.getByTestId('explorer-up-btn'));
    await waitFor(() => expect(f.folders.list).toHaveBeenLastCalledWith({ kind: 'folder', id: 'up1' }, ''));
    expect(f.folders.parent).toHaveBeenCalledWith(home);

    fireEvent.click(screen.getByTestId('explorer-choose-btn'));
    await waitFor(() => expect(f.folders.list).toHaveBeenLastCalledWith({ kind: 'folder', id: 'ch1' }, ''));
    expect(f.folders.pick).toHaveBeenCalledWith({ kind: 'folder', id: 'up1' }); // the picker starts where the person is

    fireEvent.click(screen.getByTestId('explorer-home-btn'));
    await waitFor(() => expect(f.folders.list).toHaveBeenLastCalledWith(home, ''));
    expect(screen.queryByTestId('explorer-home-btn')).toBeNull();
  });

  it('stays where it is when the picker is cancelled or there is nowhere up, and shows an error', async () => {
    const f = fakeApi();
    f.folders.pick.mockResolvedValueOnce(null as never);
    f.folders.parent.mockResolvedValueOnce(null as never);
    render(show(f.api, home));
    await screen.findByTestId('explorer-file-README.md');
    const calls = f.folders.list.mock.calls.length;
    fireEvent.click(screen.getByTestId('explorer-choose-btn'));
    fireEvent.click(screen.getByTestId('explorer-up-btn'));
    await new Promise((r) => setTimeout(r, 20));
    expect(f.folders.list.mock.calls.length).toBe(calls);
    f.folders.parent.mockRejectedValueOnce(new Error('Folder not found'));
    fireEvent.click(screen.getByTestId('explorer-up-btn'));
    expect((await screen.findByRole('alert')).textContent).toBe('Folder not found');
  });

  it('goes back to the new project folder when another conversation is opened', async () => {
    const f = fakeApi();
    const { rerender } = render(show(f.api, home));
    await screen.findByTestId('explorer-file-README.md');
    fireEvent.click(screen.getByTestId('explorer-up-btn'));
    await screen.findByTestId('explorer-home-btn');
    rerender(show(f.api, { kind: 'session', id: 's2' }));
    await waitFor(() => expect(f.folders.list).toHaveBeenLastCalledWith({ kind: 'session', id: 's2' }, ''));
    expect(screen.queryByTestId('explorer-home-btn')).toBeNull();
  });
});

describe('explorerTarget', () => {
  const s = { id: 's1' } as SessionRecord;
  const w = { id: 'w1' } as WorkspaceRecord;
  it('follows the open conversation, else the open project, else nothing', () => {
    expect(explorerTarget(s, w)).toEqual({ kind: 'session', id: 's1' });
    expect(explorerTarget(null, w)).toEqual({ kind: 'workspace', id: 'w1' });
    expect(explorerTarget(null, null)).toBeNull();
  });
});
