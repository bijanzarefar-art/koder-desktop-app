import { describe, expect, it, vi } from 'vitest';
import {
  boundCloudProject,
  cloudTargetError,
  resolveCloudTarget,
  type CloudProjects,
} from '../../src/main/koder/cloud-target';
import { missingCloudProject, missingCoderProject } from '../../src/renderer/src/lib/error-actions';

const projects = (names: string[] | null, coder: Record<string, boolean | null> = {}): CloudProjects => ({
  listNames: vi.fn(async () => names),
  hasCoderAgent: vi.fn(async (ws: string) => coder[ws] ?? true),
});

const base = {
  boundProject: null as string | null,
  defaultProject: null as string | null,
  serverUrl: 'https://api.foldrun.io',
  permissionPolicy: 'ask' as const,
};

describe('boundCloudProject', () => {
  it('prefers the project own binding over the account default, and ignores blank names', () => {
    expect(boundCloudProject('mine', 'account')).toEqual({ project: 'mine', from: 'project' });
    expect(boundCloudProject(null, 'account')).toEqual({ project: 'account', from: 'account-default' });
    expect(boundCloudProject('  ', 'account')).toEqual({ project: 'account', from: 'account-default' });
    expect(boundCloudProject(null, null)).toBeNull();
  });
});

describe('resolveCloudTarget', () => {
  it('passes no --to when nothing is bound and never asks the account', async () => {
    const p = projects(['a']);
    expect(await resolveCloudTarget({ ...base, projects: p })).toEqual({ kind: 'none' });
    expect(p.listNames).not.toHaveBeenCalled();
  });

  it('reports a bound project that is not on the account (koder would otherwise ask to create it)', async () => {
    const target = await resolveCloudTarget({
      ...base,
      boundProject: 'koder',
      defaultProject: 'koder',
      projects: projects(['other']),
    });
    expect(target).toEqual({
      kind: 'missing-project',
      project: 'koder',
      serverUrl: 'https://api.foldrun.io',
      from: 'project',
    });
  });

  it('reports a missing account default as the account default', async () => {
    const target = await resolveCloudTarget({ ...base, defaultProject: 'koder', projects: projects([]) });
    expect(target).toMatchObject({ kind: 'missing-project', project: 'koder', from: 'account-default' });
  });

  it('reports a project with no coder agent in Ask, so the app asks before koder adds one', async () => {
    const target = await resolveCloudTarget({
      ...base,
      boundProject: 'proj',
      projects: projects(['proj'], { proj: false }),
    });
    expect(target).toEqual({ kind: 'missing-coder', project: 'proj', serverUrl: 'https://api.foldrun.io' });
  });

  it('lets an auto-approve project add its coder agent (koder does it with --yes)', async () => {
    const target = await resolveCloudTarget({
      ...base,
      boundProject: 'proj',
      permissionPolicy: 'auto_approve',
      projects: projects(['proj'], { proj: false }),
    });
    expect(target).toEqual({ kind: 'ready', project: 'proj' });
  });

  it('is ready when the project exists, and when the coder check or the account could not be asked', async () => {
    expect(
      await resolveCloudTarget({ ...base, boundProject: 'proj', projects: projects(['proj'], { proj: true }) }),
    ).toEqual({ kind: 'ready', project: 'proj' });
    expect(
      await resolveCloudTarget({ ...base, boundProject: 'proj', projects: projects(['proj'], { proj: null }) }),
    ).toEqual({ kind: 'ready', project: 'proj' });
    expect(await resolveCloudTarget({ ...base, boundProject: 'proj', projects: projects(null) })).toEqual({
      kind: 'ready',
      project: 'proj',
    });
    // No directory wired (unit tests, older callers): the bound name is passed through as before.
    expect(await resolveCloudTarget({ ...base, boundProject: 'proj' })).toEqual({ kind: 'ready', project: 'proj' });
  });
});

describe('cloud target errors and the chat recovery buttons', () => {
  it('names the missing project so the chat offers to create it', async () => {
    const target = await resolveCloudTarget({ ...base, boundProject: 'koder', projects: projects(['other']) });
    if (target.kind !== 'missing-project') throw new Error('expected missing-project');
    const error = cloudTargetError(target);
    expect(error).toContain('There is no Foldrun project "koder" on https://api.foldrun.io.');
    expect(error).toContain('Your message was not sent.');
    expect(missingCloudProject(error)).toBe('koder');
    expect(missingCoderProject(error)).toBeNull();
  });

  it('says when the missing project was the account default', async () => {
    const target = await resolveCloudTarget({ ...base, defaultProject: 'koder', projects: projects(['other']) });
    if (target.kind !== 'missing-project') throw new Error('expected missing-project');
    expect(cloudTargetError(target)).toContain("(this project's account default)");
  });

  it('names the project without a coder agent so the chat offers to add it', async () => {
    const target = await resolveCloudTarget({
      ...base,
      boundProject: 'proj',
      projects: projects(['proj'], { proj: false }),
    });
    if (target.kind !== 'missing-coder') throw new Error('expected missing-coder');
    const error = cloudTargetError(target);
    expect(missingCoderProject(error)).toBe('proj');
    expect(missingCloudProject(error)).toBeNull();
  });

  it('also recognizes koder own "create koder?" / "add it to koder?" refusals', () => {
    expect(
      missingCloudProject('foldrun code -p asks nothing — create koder?: pass --yes to mean it'),
    ).toBe('koder');
    expect(
      missingCoderProject('foldrun code -p asks nothing — add it to koder?: pass --yes to mean it'),
    ).toBe('koder');
    expect(missingCloudProject('nothing created — `foldrun projects new koder --platform` makes it')).toBeNull();
  });
});
