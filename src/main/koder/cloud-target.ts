import type { PermissionPolicy } from '../../shared/types';

/** What the app asks the Foldrun account before koder starts: is the project a session may use really there? */
export interface CloudProjects {
  /** The account's project names; null when the platform could not be reached (offline, missing token, ...). */
  listNames(): Promise<string[] | null>;
  /** Whether the project has a coder agent; null when the app could not ask. */
  hasCoderAgent(project: string): Promise<boolean | null>;
}

export type MissingCloudTarget =
  | { kind: 'missing-project'; project: string; serverUrl: string; from: 'project' | 'account-default' }
  | { kind: 'missing-coder'; project: string; serverUrl: string };

export type CloudTarget =
  | { kind: 'none' }
  | { kind: 'ready'; project: string }
  | MissingCloudTarget;

/** The project koder would be sent to with `--to`: the project's own binding, else the account default. */
export function boundCloudProject(
  bound: string | null | undefined,
  fallback: string | null | undefined,
): { project: string; from: 'project' | 'account-default' } | null {
  const own = bound?.trim();
  if (own) return { project: own, from: 'project' };
  const accountDefault = fallback?.trim();
  if (accountDefault) return { project: accountDefault, from: 'account-default' };
  return null;
}

/**
 * Which `--to` koder gets.
 *
 * koder's scripted turns run with `--yes` (the app's snapshot/diff gate is the approval) and `--yes`
 * also answers koder's "create <project>? [y/N]" and "add it to <project>?" for a missing project or
 * coder agent. So the app checks the account first: a project that is not there stops the turn with a
 * clear message and a button to make it, never a silent creation on the platform. When the platform
 * cannot be asked, the bound name is passed through as before and koder says what it finds.
 */
export async function resolveCloudTarget(input: {
  boundProject: string | null | undefined;
  defaultProject: string | null | undefined;
  serverUrl: string;
  permissionPolicy: PermissionPolicy;
  projects?: CloudProjects;
}): Promise<CloudTarget> {
  const target = boundCloudProject(input.boundProject, input.defaultProject);
  if (!target) return { kind: 'none' };

  const names = input.projects ? await input.projects.listNames() : null;
  if (!names) return { kind: 'ready', project: target.project };

  if (!names.includes(target.project)) {
    return { kind: 'missing-project', ...target, serverUrl: input.serverUrl };
  }
  // An auto-approve project lets koder add the coder agent by itself (--yes); Ask asks first.
  if (input.permissionPolicy === 'ask') {
    const hasCoder = await input.projects!.hasCoderAgent(target.project);
    if (hasCoder === false) {
      return { kind: 'missing-coder', project: target.project, serverUrl: input.serverUrl };
    }
  }
  return { kind: 'ready', project: target.project };
}

/**
 * The chat's message when a turn was not sent because the Foldrun project is not usable.
 * The wording is what the renderer's recovery buttons look for: "Create <name>?" and "add it to <name>?".
 */
export function cloudTargetError(target: MissingCloudTarget): string {
  if (target.kind === 'missing-project') {
    const where = target.from === 'account-default' ? " (this project's account default)" : '';
    return `There is no Foldrun project "${target.project}" on ${target.serverUrl}${where}. Create ${target.project}? — it is made with a coder agent, or link another project in the project settings. Your message was not sent.`;
  }
  return `The Foldrun project "${target.project}" has no coder agent yet — add it to ${target.project}? or link another project in the project settings. Your message was not sent.`;
}
