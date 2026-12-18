import type { CoderSettings } from '../../shared/types';

/** Reading and editing the model and effort lines in the coder agent's frontmatter: text in, text out, no disk. */

const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9./:@_-]{0,80}$/;
/** Words the platform no longer takes as a model: a check and the deploy refuse them. */
const RETIRED_MODELS = ['fast', 'default', 'max'];
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

function lineValue(front: string, key: string): string | undefined {
  const m = new RegExp(`^${key}:[ \\t]*([^\\s#][^#\\r\\n]*?)[ \\t]*(?:#.*)?$`, 'm').exec(front);
  return m?.[1]?.replace(/^["']|["']$/g, '') || undefined;
}

export function parseCoderSettings(text: string): CoderSettings {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const front = m?.[1] ?? '';
  return { exists: true, model: lineValue(front, 'model'), effort: lineValue(front, 'effort') };
}

/** Change one line of the frontmatter (null removes it), leaving everything else as it was. */
export function withCoderSetting(text: string, key: 'model' | 'effort', value: string | null): string {
  if (value !== null) {
    if (key === 'model' && (!MODEL_RE.test(value) || RETIRED_MODELS.includes(value.toLowerCase()))) throw new Error('Not a valid model name');
    if (key === 'effort' && !(EFFORTS as readonly string[]).includes(value)) throw new Error('Not a valid effort');
  }
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const m = /^(---\r?\n)([\s\S]*?)(\r?\n---)/.exec(text);
  if (!m) throw new Error('The coder agent has no frontmatter block');
  const lines = (m[2] ?? '').split(/\r?\n/);
  const at = lines.findIndex((l) => new RegExp(`^${key}:`).test(l));
  if (value === null) {
    if (at >= 0) lines.splice(at, 1);
  } else if (at >= 0) {
    const comment = /(\s+#.*)$/.exec(lines[at] ?? '')?.[1] ?? '';
    lines[at] = `${key}: ${value}${comment}`;
  } else {
    lines.push(`${key}: ${value}`);
  }
  return `${m[1]}${lines.join(nl)}${m[3]}${text.slice(m[0].length)}`;
}
