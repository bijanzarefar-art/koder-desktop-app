import { describe, expect, it } from 'vitest';
import { diffSnapshots } from '../../src/main/koder/diff-compute';

describe('diffSnapshots', () => {
  it('reports added, modified and deleted files with counts, and nothing for unchanged ones', () => {
    const before = new Map([['keep.ts', 'a\n'], ['edit.ts', 'one\ntwo\n'], ['gone.ts', 'x\ny\n']]);
    const after = new Map([['keep.ts', 'a\n'], ['edit.ts', 'one\nTWO\nthree\n'], ['new.ts', 'n\n']]);
    const by = Object.fromEntries(diffSnapshots(before, after).map((e) => [e.path, e]));
    expect(Object.keys(by).sort()).toEqual(['edit.ts', 'gone.ts', 'new.ts']);
    expect(by['new.ts']).toMatchObject({ status: 'added', additions: 1, deletions: 0 });
    expect(by['new.ts']!.patch).toContain('/dev/null');
    expect(by['edit.ts']).toMatchObject({ status: 'modified', additions: 2, deletions: 1 });
    expect(by['gone.ts']).toMatchObject({ status: 'deleted', additions: 0, deletions: 2 });
    expect(by['gone.ts']!.patch).toContain('+++ /dev/null');
  });
  it('is empty when nothing changed and never mutates its inputs', () => {
    const m = new Map([['a', '1']]);
    expect(diffSnapshots(m, new Map(m))).toEqual([]);
    expect([...m]).toEqual([['a', '1']]);
  });
});
