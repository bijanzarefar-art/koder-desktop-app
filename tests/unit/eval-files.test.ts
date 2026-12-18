import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createEval, isEvalName, isEvalPath, listEvals, parseEvalOutput, readEval, summarizeEval, writeEval,
} from '../../src/main/files/eval-files';

let root = '';
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-ev-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const sample = `---
name: writer-quality
agent: writer
model: haiku
---

## mentions the audience
task: Write a draft.
expect:
  - contains: farmer
  - not-contains: leverage
  - judge: speaks to farmers

## quotes the price
task: Quote it.
expect:
  - contains: $34
`;

describe('evals', () => {
  it('summarizes cases and counts checks', () => {
    const s = summarizeEval('evals/writer-quality.md', sample);
    expect(s).toMatchObject({ name: 'writer-quality', target: 'writer', targetKind: 'agent', runnable: true });
    expect(s.cases).toEqual([{ name: 'mentions the audience', checks: 3 }, { name: 'quotes the price', checks: 1 }]);
  });

  it('marks graders and saved inputs as not runnable, flow evals as flow', () => {
    expect(summarizeEval('evals/g.md', '---\nname: g\nagent: a\ntrigger: runs\n---\n## c\nexpect:\n  - contains: x\n').runnable).toBe(false);
    expect(summarizeEval('evals/i.md', '---\nname: i\nflow: f\ninputs: true\n---\n## c\ntask: t\n').runnable).toBe(false);
    expect(summarizeEval('evals/f.md', '---\nname: f\nflow: publish\n---\n## c\ntask: t\n').targetKind).toBe('flow');
  });

  it('lists, creates, reads and writes only inside evals/', () => {
    expect(listEvals(root)).toEqual([]);
    const rel = createEval(root, 'smoke', 'writer');
    expect(rel).toBe('evals/smoke.md');
    expect(listEvals(root).map((e) => e.name)).toEqual(['smoke']);
    writeEval(root, rel, sample);
    expect(readEval(root, rel)).toBe(sample);
    expect(() => createEval(root, 'smoke', 'writer')).toThrow(/exists/);
    for (const bad of ['evals/../x.md', 'evals/.results/x.md', 'src/a.md', 'evals/a/b.md', '/evals/a.md']) {
      expect(isEvalPath(bad), bad).toBe(false);
      expect(() => writeEval(root, bad, sample), bad).toThrow();
    }
    expect(() => writeEval(root, rel, 'no frontmatter')).toThrow(/frontmatter/);
    expect(isEvalName('-rf')).toBe(false);
    expect(isEvalName('ok.name_1')).toBe(true);
  });

  it('reads pass and fail lines from CLI output, ignoring colour codes', () => {
    const out = ['writer-quality', '  \x1b[32m✓\x1b[0m mentions the audience', '  ✗ quotes the price', 'PASS: other', 'summary 1/2'].join('\n');
    expect(parseEvalOutput(out)).toEqual([
      { name: 'mentions the audience', status: 'pass' },
      { name: 'quotes the price', status: 'fail' },
      { name: 'other', status: 'pass' },
    ]);
    expect(parseEvalOutput('nothing here')).toEqual([]);
  });
});
