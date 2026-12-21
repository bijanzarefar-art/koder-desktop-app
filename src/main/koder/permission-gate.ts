import type { PermissionPolicy, ResourcePreset, WorkspaceMode } from '../../shared/types';

export interface BuildKoderArgsInput {
  workspacePath: string;
  mode: WorkspaceMode;
  permissionPolicy: PermissionPolicy;
  resourcePreset: ResourcePreset;
  localOnly: boolean;
  cloudWorkspace?: string | null;
  contextId?: string | null;
  continueSession?: boolean;
  headlessPrompt?: string;
  /** The person's own terminal: koder's interactive session, with no stream flags. */
  interactive?: boolean;
}

/**
 * Whether koder gets `--yes`.
 *
 * A scripted turn (stream-json or -p, which is how the app runs a conversation) has nobody to ask:
 * without `--yes` koder refuses every file change and every command that could change one, with
 * "This turn runs from a script with no one to ask". So scripted turns always get `--yes`, and Ask
 * is kept by the app instead: a snapshot before the turn, the diff after it, and Approve & Apply
 * or Reject & Revert. In the person's own terminal (interactive), koder asks for itself, so only an
 * explicit auto_approve project passes `--yes`.
 */
export function shouldPassYesFlag(policy: PermissionPolicy, opts: { interactive?: boolean } = {}): boolean {
  if (opts.interactive) return policy === 'auto_approve';
  return true;
}

export function buildKoderArgs(input: BuildKoderArgsInput): string[] {
  const args: string[] = [input.workspacePath];

  if (input.interactive) {
    // nothing: koder draws its own screen for the terminal
  } else if (input.headlessPrompt !== undefined) {
    args.push('-p', input.headlessPrompt);
    args.push('--output-format', 'stream-json');
  } else {
    args.push('--input-format', 'stream-json');
    args.push('--output-format', 'stream-json');
  }

  if (input.mode === 'cloud') {
    args.push('--cloud');
  } else if (input.localOnly) {
    args.push('--local-only');
  } else {
    args.push('--local');
  }

  if (input.cloudWorkspace) {
    args.push('--to', input.cloudWorkspace);
  }

  if (input.contextId) {
    args.push('--context', input.contextId);
  } else if (input.continueSession) {
    args.push('--continue');
  }

  if (input.resourcePreset !== 'balanced') {
    args.push('--resources', input.resourcePreset);
  }

  if (shouldPassYesFlag(input.permissionPolicy, { interactive: input.interactive === true })) {
    args.push('--yes');
  }

  return args;
}

export type ApprovalState = 'idle' | 'awaiting_approval' | 'approved' | 'rejected';

export class PermissionGateMachine {
  private states = new Map<string, ApprovalState>();

  getState(sessionId: string): ApprovalState {
    return this.states.get(sessionId) ?? 'idle';
  }

  requiresManualApproval(policy: PermissionPolicy, hasChangedFiles: boolean): boolean {
    if (!hasChangedFiles) return false;
    return policy === 'ask';
  }

  markPending(sessionId: string): void {
    this.states.set(sessionId, 'awaiting_approval');
  }

  approve(sessionId: string): void {
    const current = this.getState(sessionId);
    if (current !== 'awaiting_approval') {
      throw new Error(`Cannot approve session ${sessionId} in state ${current}`);
    }
    this.states.set(sessionId, 'approved');
  }

  reject(sessionId: string): void {
    const current = this.getState(sessionId);
    if (current !== 'awaiting_approval') {
      throw new Error(`Cannot reject session ${sessionId} in state ${current}`);
    }
    this.states.set(sessionId, 'rejected');
  }

  reset(sessionId: string): void {
    this.states.set(sessionId, 'idle');
  }
}
