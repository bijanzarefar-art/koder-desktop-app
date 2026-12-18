import fs from 'node:fs';
import path from 'node:path';
import type { EvalCaseResult, EvalFileSummary } from '../../shared/types';
import { splitFrontmatter } from './agent-files';

const EVAL_PATH = /^evals\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.md$/;
const MAX_BYTES = 256 * 1024;

export const isEvalName = (n: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(n);
export const isEvalPath = (rel: string): boolean => EVAL_PATH.test(rel.replace(/\\/g, '/'));

function scalar(front: string, key: string): string | undefined {
  const v = new RegExp(`^${key}:[ \\t]*([^#\\n]+)`, 'm').exec(front)?.[1]?.trim().replace(/^["']|["']$/g, '');
  return v || undefined;
}

export function summarizeEval(rel: string, text: string): EvalFileSummary {
  const file = EVAL_PATH.exec(rel)?.[1] ?? rel;
  const parts = splitFrontmatter(text);
  const front = parts?.front ?? '';
  const body = parts?.body ?? text;
  const cases: EvalFileSummary['cases'] = [];
  let current: { name: string; checks: number } | null = null;
  for (const line of body.split(/\r?\n/)) {
    const h = /^##[ \t]+(.+?)[ \t]*$/.exec(line);
    if (h) {
      current = { name: h[1] ?? '', checks: 0 };
      cases.push(current);
    } else if (current && /^[ \t]+-[ \t]+(contains|not-contains|matches|file|run|judge):/.test(line)) {
      current.checks += 1;
    }
  }
  const inputs = scalar(front, 'inputs') === 'true';
  const trigger = scalar(front, 'trigger');
  return {
    path: rel,
    file,
    name: scalar(front, 'name') ?? file,
    target: scalar(front, 'agent') ?? scalar(front, 'flow'),
    targetKind: scalar(front, 'flow') ? 'flow' : 'agent',
    trigger,
    // A grader of live runs and a saved-inputs file have no cases to run.
    runnable: !inputs && trigger !== 'runs' && cases.length > 0,
    cases,
  };
}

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

export function evalTemplate(name: string, agent: string): string {
  return `---\nname: ${name}\nagent: ${agent}\ntrigger: manual\n---\n\n## says hello\ntask: Say hello in one short sentence.\nexpect:\n  - contains: hello\n`;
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

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/** Best-effort read of `foldrun eval` text: one entry per line that starts with a pass or fail mark. */
export function parseEvalOutput(text: string): EvalCaseResult[] {
  const out: EvalCaseResult[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(ANSI, '');
    const m = /^\s*(?:[-*]\s+)?(✓|✔|PASS(?:ED)?|pass(?:ed)?|✗|✘|×|FAIL(?:ED)?|fail(?:ed)?)(?=[\s:-]|$)[:\s-]*(.*)$/.exec(line);
    if (!m) continue;
    const pass = /^(✓|✔|pass)/i.test(m[1] ?? '');
    out.push({ name: (m[2] ?? '').trim() || (pass ? 'pass' : 'fail'), status: pass ? 'pass' : 'fail' });
  }
  return out;
}
