// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectFilesView } from '../../src/renderer/src/features/files/ProjectFilesView';
import { I18nProvider } from '../../src/renderer/src/i18n/I18nContext';
import type { WorkspaceRecord } from '../../src/shared/types';

afterEach(cleanup);

describe('ProjectFilesView', () => {
  it('lists files, opens one, edits and saves it', async () => {
    const files = {
      list: vi.fn().mockResolvedValue([
        { path: 'AGENTS.md', area: 'root', size: 10, mtimeMs: 1 },
        { path: 'knowledge/a.md', area: 'knowledge', size: 5, mtimeMs: 1 },
      ]),
      read: vi.fn().mockResolvedValue({ content: 'old', editable: true }),
      write: vi.fn().mockResolvedValue({ ok: true }),
      remove: vi.fn(),
    };
    (window as unknown as { koderApi: unknown }).koderApi = { files };
    const ws = { id: 'w1', name: 'proj' } as WorkspaceRecord;
    render(
      <I18nProvider initialLocale="en">
        <ProjectFilesView workspace={ws} />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByTestId('file-knowledge/a.md'));
    const editor = (await screen.findByTestId('file-editor')) as HTMLTextAreaElement;
    expect(editor.value).toBe('old');
    expect((screen.getByTestId('save-file-btn') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(editor, { target: { value: 'new text' } });
    fireEvent.click(screen.getByTestId('save-file-btn'));
    await waitFor(() =>
      expect(files.write).toHaveBeenCalledWith({ workspaceId: 'w1', path: 'knowledge/a.md', content: 'new text' }),
    );
    expect(screen.queryByTestId('delete-file-btn')).not.toBeNull();
  });

  it('hides delete for AGENTS.md', async () => {
    (window as unknown as { koderApi: unknown }).koderApi = {
      files: {
        list: vi.fn().mockResolvedValue([{ path: 'AGENTS.md', area: 'root', size: 1, mtimeMs: 1 }]),
        read: vi.fn().mockResolvedValue({ content: '# x', editable: true }),
      },
    };
    render(
      <I18nProvider initialLocale="en">
        <ProjectFilesView workspace={{ id: 'w', name: 'p' } as WorkspaceRecord} />
      </I18nProvider>,
    );
    fireEvent.click(await screen.findByTestId('file-AGENTS.md'));
    await screen.findByTestId('file-editor');
    expect(screen.queryByTestId('delete-file-btn')).toBeNull();
  });
});
