import fs from 'node:fs';
import path from 'node:path';
import type { CoderSettings } from '../../shared/types';

/** koder keeps a project's model and effort in the frontmatter of its coder agent. */
const CODER_REL = 'agents/coder/agent.md';
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9./:@_-]{0,80}$/;
/** Words the platform no longer takes as a model: a check and the deploy refuse them. */
const RETIRED_MODELS = ['fast', 'default', 'max'];
export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

function coderFile(root: string): string {
  return path.join(root, ...CODER_REL.split('/'));
}

function lineValue(front: string, key: string): string | undefined {
  const m = new RegExp(`^${key}:[ \\t]*([^\\s#][^#\\r\\n]*?)[ \\t]*(?:#.*)?$`, 'm').exec(front);
  return m?.[1]?.replace(/^["']|["']$/g, '') || undefined;
}

export function readCoderSettings(root: string): CoderSettings {
  const abs = coderFile(root);
  if (!fs.existsSync(abs)) return { exists: false };
  const text = fs.readFileSync(abs, 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const front = m?.[1] ?? '';
  return { exists: true, model: lineValue(front, 'model'), effort: lineValue(front, 'effort') };
}

/** Change one line of the frontmatter (null removes it), leaving everything else as it was. */
export function setCoderSetting(root: string, key: 'model' | 'effort', value: string | null): CoderSettings {
  if (value !== null) {
    if (key === 'model' && (!MODEL_RE.test(value) || RETIRED_MODELS.includes(value.toLowerCase()))) throw new Error('Not a valid model name');
    if (key === 'effort' && !(EFFORTS as readonly string[]).includes(value)) throw new Error('Not a valid effort');
  }
  const abs = coderFile(root);
  if (!fs.existsSync(abs)) throw new Error('The coder agent does not exist yet: send a first message so koder creates it');
  const text = fs.readFileSync(abs, 'utf8');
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
  const next = `${m[1]}${lines.join(nl)}${m[3]}${text.slice(m[0].length)}`;
  fs.writeFileSync(abs, next, 'utf8');
  return readCoderSettings(root);
}
