import type { DeployAction } from '../../shared/types';

const TARGET = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const REVISION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export const isDeployTarget = (s: string): boolean => TARGET.test(s);
export const isRevisionId = (s: string): boolean => REVISION.test(s);

function isSafeRelPath(p: string): boolean {
  if (!p || p.length > 300 || p.startsWith('-') || p.startsWith('/') || p.includes('\\') || p.includes('\0')) return false;
  return !p.split('/').some((seg) => seg === '..' || seg === '');
}

/**
 * Builds the CLI arguments for a deploy-side action, or throws.
 * Changing the platform (deploy, restore) needs `confirmName` typed back equal to the target:
 * the renderer asks, and this refuses when it was not asked.
 */
export function buildDeployArgs(a: DeployAction): string[] {
  if (!isDeployTarget(a.target)) throw new Error('Invalid project name');
  const mutating = a.kind === 'deploy' || a.kind === 'restore';
  if (mutating && a.confirmName !== a.target) throw new Error('Type the project name to confirm');
  switch (a.kind) {
    case 'status':
      return ['status', a.target];
    case 'history':
      return ['history', '--to', a.target, '--limit', '30'];
    case 'preview':
      return ['deploy', a.target, '--dry-run'];
    case 'deploy':
      // `--yes` only when the person ticked "allow deleting files the folder no longer has".
      return ['deploy', a.target, ...(a.allowDelete ? ['--yes'] : [])];
    case 'restore': {
      if (!a.path || !isSafeRelPath(a.path)) throw new Error('Invalid file path');
      if (!a.revision || !isRevisionId(a.revision)) throw new Error('Invalid revision');
      return ['history', 'restore', a.path, '--id', a.revision, '--to', a.target, '--yes'];
    }
    case 'restore-preview': {
      if (!a.path || !isSafeRelPath(a.path)) throw new Error('Invalid file path');
      if (!a.revision || !isRevisionId(a.revision)) throw new Error('Invalid revision');
      return ['history', 'restore', a.path, '--id', a.revision, '--to', a.target, '--dry-run'];
    }
  }
}

/** Revision ids (`r-…`) mentioned in the history text, newest first, no duplicates. */
export function parseRevisionIds(text: string): string[] {
  const seen = new Set<string>();
  for (const m of text.matchAll(/\br-[A-Za-z0-9]+\b/g)) seen.add(m[0]);
  return [...seen];
}
