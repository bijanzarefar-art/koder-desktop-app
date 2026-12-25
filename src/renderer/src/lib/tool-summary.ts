import type { ToolEventRecord } from '@shared/types';

type Input = Record<string, unknown>;

function parseInput(preview?: string): Input | null {
  if (!preview) return null;
  try {
    const value: unknown = JSON.parse(preview);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Input) : null;
  } catch {
    return null; // the preview can be cut at 200/300 characters, so it may not parse
  }
}

const firstLine = (text: string) => text.split('\n').find((line) => line.trim())?.trim() ?? '';
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * A short, readable line for one tool call in the shape Claude Desktop uses:
 * the command (`Bash(npm test)`), the file (`Read(src/app.ts)`), the search (`Grep(useSessions)`),
 * else the tool name with the first useful argument. Never throws on a cut or odd preview.
 */
export function toolSummary(tool: Pick<ToolEventRecord, 'tool' | 'inputPreview'>): string {
  const input = parseInput(tool.inputPreview);
  const text = (key: string) => {
    const value = input?.[key];
    return typeof value === 'string' ? firstLine(value) : '';
  };
  const inParens = (value: string, max = 120) => `(${clip(value, max)})`;
  const name = tool.tool;

  switch (name.toLowerCase()) {
    case 'bash':
    case 'shell':
    case 'terminal': {
      const command = text('command') || text('cmd');
      return command ? `${name}${inParens(command, 140)}` : name;
    }
    case 'read':
    case 'write':
    case 'edit':
    case 'multiedit':
    case 'notebookedit': {
      const file = text('file_path') || text('path');
      return file ? `${name}${inParens(file, 72)}` : name;
    }
    case 'glob':
    case 'grep':
    case 'ls': {
      const pattern = text('pattern') || text('path');
      const where = text('pattern') ? text('path') : '';
      if (!pattern) return name;
      return `${name}${inParens(where ? `${pattern} in ${where}` : pattern, 80)}`;
    }
    // Anthropic's tool search server tool: the regex or query it searched the tool catalogue with.
    case 'tool_search_tool_regex':
    case 'tool_search_tool_bm25':
    case 'tool_search': {
      const pattern = text('regex') || text('query');
      return pattern ? `${name}${inParens(pattern, 80)}` : name;
    }
    default: {
      const detail = ['description', 'query', 'url', 'path', 'file_path', 'name', 'prompt', 'task']
        .map(text)
        .find(Boolean);
      return detail ? `${name}${inParens(detail, 80)}` : name;
    }
  }
}
