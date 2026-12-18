import fs from 'node:fs';
import path from 'node:path';
import type { CoderSettings } from '../../shared/types';
import { parseCoderSettings, withCoderSetting } from './coder-format';

export { EFFORTS } from './coder-format';

/** koder keeps a project's model and effort in the frontmatter of its coder agent. */
const CODER_REL = 'agents/coder/agent.md';

function coderFile(root: string): string {
  return path.join(root, ...CODER_REL.split('/'));
}

export function readCoderSettings(root: string): CoderSettings {
  const abs = coderFile(root);
  if (!fs.existsSync(abs)) return { exists: false };
  return parseCoderSettings(fs.readFileSync(abs, 'utf8'));
}

export function setCoderSetting(root: string, key: 'model' | 'effort', value: string | null): CoderSettings {
  const abs = coderFile(root);
  if (!fs.existsSync(abs)) throw new Error('The coder agent does not exist yet: send a first message so koder creates it');
  fs.writeFileSync(abs, withCoderSetting(fs.readFileSync(abs, 'utf8'), key, value), 'utf8');
  return readCoderSettings(root);
}
