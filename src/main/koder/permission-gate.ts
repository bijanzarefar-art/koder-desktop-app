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

export function shouldPassYesFlag(policy: PermissionPolicy): boolean {
  return policy === 'auto_approve';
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

  // Ask is default: only explicit auto_approve opt-in attaches --yes.
  if (shouldPassYesFlag(input.permissionPolicy)) {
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
