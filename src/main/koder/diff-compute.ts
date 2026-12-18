import { createTwoFilesPatch } from 'diff';
import type { DiffFileEntry } from '../../shared/types';

/** The comparison of two snapshots of a folder: pure, no disk and no git. */

export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function countPatchLines(patch: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('+')) additions++;
    else if (line.startsWith('-')) deletions++;
  }
  return { additions, deletions };
}

function entryFor(status: DiffFileEntry['status'], rel: string, before: string, after: string): DiffFileEntry {
  const from = status === 'added' ? '/dev/null' : `a/${rel}`;
  const to = status === 'deleted' ? '/dev/null' : `b/${rel}`;
  const patch = normalizeLineEndings(createTwoFilesPatch(from, to, before, after, '', ''));
  return { path: rel, status, ...countPatchLines(patch), patch };
}

/** What changed between the files before a turn and after it: added, modified and deleted, with their patches. */
export function diffSnapshots(before: ReadonlyMap<string, string>, after: ReadonlyMap<string, string>): DiffFileEntry[] {
  const entries: DiffFileEntry[] = [];
  for (const [rel, afterText] of after) {
    const beforeText = before.get(rel);
    if (beforeText === undefined) entries.push(entryFor('added', rel, '', afterText));
    else if (beforeText !== afterText) entries.push(entryFor('modified', rel, beforeText, afterText));
  }
  for (const [rel, beforeText] of before) {
    if (!after.has(rel)) entries.push(entryFor('deleted', rel, beforeText, ''));
  }
  return entries;
}
