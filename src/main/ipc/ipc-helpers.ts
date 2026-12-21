import type { BrowserWindow } from 'electron';
import { z } from 'zod';
import type { FoldrunOpenApiClient } from '../cloud/openapi-client';
import type { KoderRepositories } from '../db/repositories';
import type { KoderCliOps } from '../koder/cli-ops';
import type { SecretStore } from '../security/secret-store';
import type { WorkspaceLookup } from '../ports/stores';
import { requireProjectFolder } from '../files/project-locator';

/** Turns a project id from the renderer into its folder on disk, refusing anything that is not a known project. */
export function workspaceRootFor(repos: WorkspaceLookup): (id: unknown) => string {
  return (id) => requireProjectFolder(repos, z.string().min(1).parse(id));
}

export interface CloudIpcContext {
  repos: KoderRepositories;
  secretStore: SecretStore;
  apiClient: FoldrunOpenApiClient;
  cliOps: KoderCliOps;
  getWindow: () => BrowserWindow | null;
  /** Forget what the session preflight knows about the account's projects after a change here. */
  cloudProjects?: { invalidate: () => void };
}
