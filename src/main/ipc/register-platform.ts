import { ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import { workspaceRootFor, type CloudIpcContext } from './ipc-helpers';

export function registerPlatformIpcHandlers(ctx: CloudIpcContext): void {
  const { repos, apiClient, cliOps } = ctx;
  const workspaceRoot = workspaceRootFor(repos);

  // --- Team ---
  // The role "owner" is never accepted: it is transferred, not set. An admin is made by the owner on the platform.
  const RoleSchema = z.enum(['viewer', 'editor', 'admin']);
  const TeamId = z.string().min(1).max(120);
  ipcMain.handle(IPC_CHANNELS.TEAM_GET, () => apiClient.getTeam());
  ipcMain.handle(IPC_CHANNELS.TEAM_INVITE, (_ev, raw: unknown) => {
    const p = z
      .object({
        email: z.string().email().max(200),
        role: RoleSchema,
        workspaces: z.array(z.string().min(1).max(64)).max(100).optional(),
        send: z.boolean(),
      })
      .parse(raw);
    return apiClient.inviteMember(p);
  });
  ipcMain.handle(IPC_CHANNELS.TEAM_REVOKE_INVITE, async (_ev, id: unknown) => {
    await apiClient.revokeInvite(TeamId.parse(id));
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.TEAM_SET_ROLE, async (_ev, raw: unknown) => {
    const p = z.object({ id: TeamId, role: RoleSchema }).parse(raw);
    await apiClient.setMemberRole(p.id, p.role);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.TEAM_REMOVE, async (_ev, id: unknown) => {
    await apiClient.removeMember(TeamId.parse(id));
    return { ok: true };
  });

  // --- Secrets vault (values go to the platform; the app never stores or logs them) ---
  const SecretName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/);
  const VaultScope = z.string().min(1).max(64).nullable();
  ipcMain.handle(IPC_CHANNELS.VAULT_LIST, (_ev, ws: unknown) => apiClient.listSecrets(VaultScope.parse(ws)));
  ipcMain.handle(IPC_CHANNELS.VAULT_SET, async (_ev, raw: unknown) => {
    const p = z.object({ workspaceName: VaultScope, name: SecretName, value: z.string().min(1).max(64 * 1024) }).parse(raw);
    await apiClient.setSecret(p.workspaceName, p.name, p.value);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.VAULT_DELETE, async (_ev, raw: unknown) => {
    const p = z.object({ workspaceName: VaultScope, name: SecretName }).parse(raw);
    await apiClient.deleteSecret(p.workspaceName, p.name);
    return { ok: true };
  });

  // --- Deploy & versions ---
  const DeployActionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.enum(['status', 'history', 'preview']), target: z.string().max(64) }),
    z.object({ kind: z.literal('deploy'), target: z.string().max(64), confirmName: z.string().max(64), allowDelete: z.boolean().optional() }),
    z.object({ kind: z.literal('restore-preview'), target: z.string().max(64), path: z.string().max(300), revision: z.string().max(64) }),
    z.object({ kind: z.literal('restore'), target: z.string().max(64), path: z.string().max(300), revision: z.string().max(64), confirmName: z.string().max(64) }),
  ]);
  ipcMain.handle(IPC_CHANNELS.DEPLOY_RUN, (_ev, raw: unknown) => {
    const p = z.object({ workspaceId: z.string().min(1), action: DeployActionSchema }).parse(raw);
    return cliOps.deployAction(workspaceRoot(p.workspaceId), p.action);
  });

  // --- Models (API mode: Anthropic / OpenAI) ---
  const ModelChoiceSchema = z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('foldrun'),
      provider: z.enum(['anthropic', 'openai']),
      ifVersion: z.number().int().optional(),
    }),
    z.object({ kind: z.literal('own'), ifVersion: z.number().int().optional() }),
    z.object({ kind: z.literal('remove-key'), ifVersion: z.number().int().optional() }),
    z.object({
      kind: z.literal('key'),
      provider: z.enum(['anthropic', 'openai']),
      key: z.string().min(8).max(500),
      use: z.boolean(),
    }),
  ]);
  ipcMain.handle(IPC_CHANNELS.MODEL_GET, () => cliOps.getModelConfig());
  ipcMain.handle(IPC_CHANNELS.MODEL_SET, (_ev, raw: unknown) =>
    cliOps.setModelChoice(ModelChoiceSchema.parse(raw)),
  );
  ipcMain.handle(IPC_CHANNELS.MODEL_PRICES, () => cliOps.listModelPrices());
  ipcMain.handle(IPC_CHANNELS.MODEL_LIST, () => apiClient.listModels());

}
