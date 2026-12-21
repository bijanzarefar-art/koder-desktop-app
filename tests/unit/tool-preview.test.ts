import { describe, expect, it } from 'vitest';
import {
  clipToolPreview,
  toolInputPreview,
  toolInputText,
  toolOutputPreview,
  toolOutputText,
} from '../../src/shared/tool-preview';

describe('tool input/output previews', () => {
  it('shows a call input as JSON (or as its own text when a string)', () => {
    expect(toolInputText({ command: 'ssh host', description: 'connect' })).toBe(
      '{"command":"ssh host","description":"connect"}',
    );
    expect(toolInputText('plain')).toBe('plain');
    expect(toolInputText(undefined)).toBeUndefined();
    expect(toolInputPreview({ file_path: 'src/a.ts' })).toBe('{"file_path":"src/a.ts"}');
  });

  it('shows a result output as written: string, content blocks joined, or JSON', () => {
    expect(toolOutputText('Milan-HP2\n')).toBe('Milan-HP2\n');
    expect(toolOutputText([{ type: 'text', text: 'line one' }, { type: 'text', text: 'line two' }])).toBe(
      'line one\nline two',
    );
    expect(toolOutputText({ ok: true })).toBe('{"ok":true}');
    expect(toolOutputText(undefined)).toBeUndefined();
  });

  it('clips long previews and marks that there was more', () => {
    expect(clipToolPreview(undefined, 10)).toBeUndefined();
    expect(clipToolPreview('short', 10)).toBe('short');
    expect(clipToolPreview('0123456789abcdef', 10)).toBe('0123456789…');
    expect(toolOutputPreview('x'.repeat(50), 10)).toBe('xxxxxxxxxx…');
  });
});
