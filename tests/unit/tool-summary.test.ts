import { describe, expect, it } from 'vitest';
import { toolSummary } from '../../src/renderer/src/lib/tool-summary';

const input = (value: unknown) => JSON.stringify(value);

describe('toolSummary', () => {
  it('names a command by its first line, like Claude Desktop', () => {
    expect(toolSummary({ tool: 'Bash', inputPreview: input({ command: 'npm test -- --run\necho done' }) })).toBe(
      'Bash(npm test -- --run)',
    );
    const long = toolSummary({ tool: 'Bash', inputPreview: input({ command: 'x'.repeat(300) }) });
    expect(long.startsWith('Bash(x')).toBe(true);
    expect(long.endsWith('…)')).toBe(true);
    expect(long.length).toBeLessThan(160);
  });

  it('shows the file for Read/Write/Edit and the search for Glob/Grep', () => {
    expect(toolSummary({ tool: 'Read', inputPreview: input({ file_path: 'src/app.ts' }) })).toBe('Read(src/app.ts)');
    expect(toolSummary({ tool: 'Write', inputPreview: input({ file_path: 'notes.md', content: 'x' }) })).toBe(
      'Write(notes.md)',
    );
    expect(toolSummary({ tool: 'Glob', inputPreview: input({ pattern: '*.ts', path: 'src' }) })).toBe(
      'Glob(*.ts in src)',
    );
    expect(toolSummary({ tool: 'Grep', inputPreview: input({ pattern: 'useSessions' }) })).toBe('Grep(useSessions)');
  });

  it('falls back to the tool name with a useful argument, or just the name', () => {
    expect(toolSummary({ tool: 'web_search', inputPreview: input({ query: 'foldrun docs' }) })).toBe(
      'web_search(foldrun docs)',
    );
    expect(toolSummary({ tool: 'docs_read', inputPreview: input({ url: 'https://foldrun.io/docs' }) })).toBe(
      'docs_read(https://foldrun.io/docs)',
    );
    expect(toolSummary({ tool: 'Bash' })).toBe('Bash');
    expect(toolSummary({ tool: 'Glob', inputPreview: input({}) })).toBe('Glob');
  });

  it('shows what a tool search looked for', () => {
    expect(toolSummary({ tool: 'tool_search_tool_regex', inputPreview: input({ regex: 'web.*' }) })).toBe(
      'tool_search_tool_regex(web.*)',
    );
    expect(toolSummary({ tool: 'tool_search_tool_bm25', inputPreview: input({ query: 'browser' }) })).toBe(
      'tool_search_tool_bm25(browser)',
    );
    expect(toolSummary({ tool: 'tool_search_tool_regex', inputPreview: input({}) })).toBe('tool_search_tool_regex');
  });

  it('never throws on a cut or odd preview', () => {
    expect(toolSummary({ tool: 'Bash', inputPreview: '{"command":"npm te' })).toBe('Bash');
    expect(toolSummary({ tool: 'Read', inputPreview: '[1,2,3]' })).toBe('Read');
    expect(toolSummary({ tool: 'Read', inputPreview: 'plain text' })).toBe('Read');
  });
});
