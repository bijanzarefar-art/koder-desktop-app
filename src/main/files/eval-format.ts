import type { EvalCaseResult, EvalFileSummary } from '../../shared/types';
import { splitFrontmatter } from './agent-format';

/** Reading an eval file's text and foldrun's eval output: no disk. */

export const EVAL_PATH = /^evals\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})\.md$/;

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

export function evalTemplate(name: string, agent: string): string {
  return `---\nname: ${name}\nagent: ${agent}\ntrigger: manual\n---\n\n## says hello\ntask: Say hello in one short sentence.\nexpect:\n  - contains: hello\n`;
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
