import type { PermissionPolicy } from '../../shared/types';

/** What the app asks the Foldrun account before koder starts: is the project a session may use really there? */
export interface CloudProjects {
  /** The account's project names; null when the platform could not be reached (offline, missing token, ...). */
  listNames(): Promise<string[] | null>;
  /** Whether the project has a coder agent; null when the app could not ask. */
  hasCoderAgent(workspace: string): Promise<boolean | null>;
}

export type MissingCloudTarget =
  | { kind: 'missing-project'; workspace: string; serverUrl: string; from: 'project' | 'account-default' }
  | { kind: 'missing-coder'; workspace: string; serverUrl: string };

export type CloudTarget =
  | { kind: 'none' }
  | { kind: 'ready'; workspace: string }
  | MissingCloudTarget;

/** The project koder would be sent to with `--to`: the project's own binding, else the account default. */
export function boundCloudWorkspace(
  bound: string | null | undefined,
  fallback: string | null | undefined,
): { workspace: string; from: 'project' | 'account-default' } | null {
  const own = bound?.trim();
  if (own) return { workspace: own, from: 'project' };
  const accountDefault = fallback?.trim();
  if (accountDefault) return { workspace: accountDefault, from: 'account-default' };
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
  boundWorkspace: string | null | undefined;
  defaultWorkspace: string | null | undefined;
  serverUrl: string;
  permissionPolicy: PermissionPolicy;
  projects?: CloudProjects;
}): Promise<CloudTarget> {
  const target = boundCloudWorkspace(input.boundWorkspace, input.defaultWorkspace);
  if (!target) return { kind: 'none' };

  const names = input.projects ? await input.projects.listNames() : null;
  if (!names) return { kind: 'ready', workspace: target.workspace };

  if (!names.includes(target.workspace)) {
    return { kind: 'missing-project', ...target, serverUrl: input.serverUrl };
  }
  // An auto-approve project lets koder add the coder agent by itself (--yes); Ask asks first.
  if (input.permissionPolicy === 'ask') {
    const hasCoder = await input.projects!.hasCoderAgent(target.workspace);
    if (hasCoder === false) {
      return { kind: 'missing-coder', workspace: target.workspace, serverUrl: input.serverUrl };
    }
  }
  return { kind: 'ready', workspace: target.workspace };
}

/**
 * The chat's message when a turn was not sent because the Foldrun project is not usable.
 * The wording is what the renderer's recovery buttons look for: "Create <name>?" and "add it to <name>?".
 */
export function cloudTargetError(target: MissingCloudTarget): string {
  if (target.kind === 'missing-project') {
    const where = target.from === 'account-default' ? " (this project's account default)" : '';
    return `There is no Foldrun project "${target.workspace}" on ${target.serverUrl}${where}. Create ${target.workspace}? — it is made with a coder agent, or link another project in the project settings. Your message was not sent.`;
  }
  return `The Foldrun project "${target.workspace}" has no coder agent yet — add it to ${target.workspace}? or link another project in the project settings. Your message was not sent.`;
}
