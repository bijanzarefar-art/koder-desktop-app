import fs from 'node:fs';
import path from 'node:path';
import type { EvalFileSummary } from '../../shared/types';
import { splitFrontmatter } from './agent-format';
import { evalTemplate, isEvalName, isEvalPath, summarizeEval } from './eval-format';

export { evalTemplate, isEvalName, isEvalPath, parseEvalOutput, summarizeEval } from './eval-format';

const MAX_BYTES = 256 * 1024;

export function listEvals(root: string): EvalFileSummary[] {
  const dir = path.join(root, 'evals');
  if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) return [];
  const out: EvalFileSummary[] = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = `evals/${d.name}`;
    if (!d.isFile() || !isEvalPath(rel)) continue;
    out.push(summarizeEval(rel, fs.readFileSync(path.join(dir, d.name), 'utf8').slice(0, MAX_BYTES)));
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

function resolveEval(root: string, rel: string): string {
  const norm = rel.replace(/\\/g, '/');
  if (!isEvalPath(norm)) throw new Error('Not an eval file');
  const abs = path.resolve(root, norm);
  const rootReal = fs.realpathSync(root);
  let probe = abs;
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  const real = fs.realpathSync(probe);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new Error('Path is outside the project');
  return abs;
}

export const readEval = (root: string, rel: string): string => {
  const abs = resolveEval(root, rel);
  if (fs.statSync(abs).size > MAX_BYTES) throw new Error('Eval file is too large');
  return fs.readFileSync(abs, 'utf8');
};

export function writeEval(root: string, rel: string, content: string): void {
  if (Buffer.byteLength(content, 'utf8') > MAX_BYTES) throw new Error('Eval file is too large');
  const abs = resolveEval(root, rel);
  if (!splitFrontmatter(content)) throw new Error('The file must start with a --- frontmatter block');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

export function createEval(root: string, name: string, agent: string): string {
  if (!isEvalName(name) || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(agent)) throw new Error('Invalid name');
  const rel = `evals/${name}.md`;
  const abs = resolveEval(root, rel);
  if (fs.existsSync(abs)) throw new Error('An eval with this name already exists');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, evalTemplate(name, agent), 'utf8');
  return rel;
}
