/**
 * Tool call input / result output as text for the chat's drill-down.
 *
 * koder's stream-json events carry the input of a call and the output of its result; the app
 * keeps a preview of each on the tool event (SQLite tool_events_json) and in the live stream.
 * These helpers turn the event's value into one readable string and clip it.
 */
export const TOOL_INPUT_PREVIEW_MAX = 2000;
export const TOOL_OUTPUT_PREVIEW_MAX = 4000;

/** The text a tool call's input is shown as: its own text when it is a string, JSON otherwise. */
export function toolInputText(input: unknown): string | undefined {
  if (input === undefined) return undefined;
  if (typeof input === 'string') return input;
  try {
    return JSON.stringify(input) ?? String(input);
  } catch {
    return String(input);
  }
}

/**
 * The text a tool result's output is shown as: a string as written; an array of content blocks
 * (the engine's shape: [{ type: 'text', text }]) joined by new lines, each block's text or JSON;
 * anything else as JSON.
 */
export function toolOutputText(output: unknown): string | undefined {
  if (output === undefined) return undefined;
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) {
    return output
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          return (part as { text: string }).text;
        }
        try {
          return JSON.stringify(part) ?? String(part);
        } catch {
          return String(part);
        }
      })
      .join('\n');
  }
  try {
    return JSON.stringify(output) ?? String(output);
  } catch {
    return String(output);
  }
}

/** Clips a preview; the ellipsis marks that there was more. */
export function clipToolPreview(text: string | undefined, max: number): string | undefined {
  if (text === undefined) return undefined;
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function toolInputPreview(input: unknown, max = TOOL_INPUT_PREVIEW_MAX): string | undefined {
  return clipToolPreview(toolInputText(input), max);
}

export function toolOutputPreview(output: unknown, max = TOOL_OUTPUT_PREVIEW_MAX): string | undefined {
  return clipToolPreview(toolOutputText(output), max);
}
