import fs from 'node:fs';
import os from 'node:os';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { AuthStatus, GalleryEntry, GalleryInstallResult, CloudWorkspaceOption, SkillSummary } from '../../shared/types';
import { FoldrunApiError, type FoldrunOpenApiClient } from '../cloud/openapi-client';
import type { KoderRepositories } from '../db/repositories';
import { createEval, listEvals, readEval, writeEval } from '../files/eval-files';
import { createAgent, listAgents, readAgent, writeAgent } from '../files/agent-files';
import { readCoderSettings, setCoderSetting } from '../files/coder-model';
import { installGallerySkill, isSkillInstalled } from '../files/gallery-install';
import { deleteProjectFile, listProjectFiles, readProjectFile, writeProjectFile } from '../files/project-files';
import type { KoderCliOps } from '../koder/cli-ops';
import { SECRET_KEYS, type SecretStore } from '../security/secret-store';
import { validateExternalUrl } from '../security/url-policy';

const ApiKeySchema = z.object({
  serverUrl: z.string().min(1),
  token: z.string().min(1),
});

const SaveConnectorSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(120),
  transport: z.enum(['stdio', 'sse', 'streamable_http']),
  target: z.string().min(1),
  args: z.array(z.string()).default([]),
  envKeys: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
});

export interface CloudIpcContext {
  repos: KoderRepositories;
  secretStore: SecretStore;
  apiClient: FoldrunOpenApiClient;
  cliOps: KoderCliOps;
  getWindow: () => BrowserWindow | null;
}

export function registerCloudIpcHandlers(ctx: CloudIpcContext): void {
  const { repos, secretStore, apiClient, cliOps } = ctx;

  const listCloudWorkspacesWithCoder = async (): Promise<CloudWorkspaceOption[]> => {
    const workspaces = await apiClient.listWorkspaces();
    const checked = await Promise.all(
      workspaces.slice(0, 10).map(async (ws): Promise<CloudWorkspaceOption> => {
        try {
          const agents = await apiClient.listAgents(ws.name);
          return {
            name: ws.name,
            description: ws.description,
            hasCoder: agents.some((a) => a.name === 'coder'),
          };
        } catch {
          return { name: ws.name, description: ws.description, hasCoder: false };
        }
      }),
    );
    return [
      ...checked,
      ...workspaces.slice(10).map((ws) => ({
        name: ws.name,
        description: ws.description,
        hasCoder: false,
      })),
    ];
  };

  const ensureDefaultCloudWorkspace = async (): Promise<void> => {
    try {
      const options = await listCloudWorkspacesWithCoder();
      if (options.length === 0) return;
      const currentName = repos.getAppSettings().defaultCloudWorkspace;
      const currentEntry = currentName ? options.find((w) => w.name === currentName) : undefined;
      if (currentEntry?.hasCoder) return;

      const withCoder = options.find((w) => w.hasCoder);
      const chosen = withCoder?.name ?? currentEntry?.name ?? options[0].name;
      if (chosen && chosen !== currentName) {
        repos.saveAppSettings({ defaultCloudWorkspace: chosen });
      }
    } catch {
      // best-effort fallback when offline or account has no workspaces yet
    }
  };

  // --- Auth ---
  ipcMain.handle(IPC_CHANNELS.AUTH_GET_STATUS, async (): Promise<AuthStatus> => {
    const settings = repos.getAppSettings();
    const token = secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN);
    if (!token) {
      return { connected: false, serverUrl: settings.serverUrl };
    }
    try {
      const me = await apiClient.getMe();
      await ensureDefaultCloudWorkspace();
      return {
        connected: true,
        serverUrl: settings.serverUrl,
        account: me.account,
        email: me.person?.email ?? me.actor?.email,
        role: me.role,
      };
    } catch (err) {
      return {
        connected: false,
        serverUrl: settings.serverUrl,
        error: err instanceof Error ? err.message : 'Unable to reach Foldrun',
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_SET_API_KEY, async (_ev, raw: unknown): Promise<AuthStatus> => {
    const parsed = ApiKeySchema.parse(raw);
    const validatedUrl = validateExternalUrl(parsed.serverUrl).toString().replace(/\/+$/, '');
    repos.saveAppSettings({ serverUrl: validatedUrl });
    secretStore.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, parsed.token.trim());
    try {
      const me = await apiClient.getMe();
      await ensureDefaultCloudWorkspace();
      return {
        connected: true,
        serverUrl: validatedUrl,
        account: me.account,
        email: me.person?.email ?? me.actor?.email,
        role: me.role,
      };
    } catch (err) {
      return {
        connected: err instanceof FoldrunApiError && err.status === 0,
        serverUrl: validatedUrl,
        error: err instanceof Error ? err.message : 'Verification failed',
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_START_DEVICE_LOGIN, async (_ev, rawUrl: unknown) => {
    const serverUrl = validateExternalUrl(z.string().min(1).parse(rawUrl))
      .toString()
      .replace(/\/+$/, '');
    repos.saveAppSettings({ serverUrl });
    return apiClient.startCliLogin(os.hostname());
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_POLL_DEVICE_LOGIN, async (_ev, rawInput: unknown) => {
    const parsed = z.object({ serverUrl: z.string().min(1), id: z.string().min(1) }).parse(rawInput);
    repos.saveAppSettings({ serverUrl: validateExternalUrl(parsed.serverUrl).toString().replace(/\/+$/, '') });
    const res = await apiClient.pollCliLogin(parsed.id);
    if (res.status === 'approved' && res.token) {
      secretStore.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, res.token);
      await ensureDefaultCloudWorkspace();
      return {
        status: 'approved' as const,
        auth: {
          connected: true,
          serverUrl: repos.getAppSettings().serverUrl,
          account: res.account,
          email: res.email,
          role: res.role,
        },
      };
    }
    return { status: res.status };
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_SIGN_OUT, () => {
    secretStore.deleteSecret(SECRET_KEYS.FOLDRUN_TOKEN);
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_LIST_WORKSPACES, async () => {
    return listCloudWorkspacesWithCoder();
  });

  ipcMain.handle(
    IPC_CHANNELS.CLOUD_CREATE_WORKSPACE,
    async (_ev, raw: unknown): Promise<CloudWorkspaceOption> => {
      const parsed = z
        .object({ name: z.string().min(1).max(80), withCoder: z.boolean().optional() })
        .parse(raw);
      const withCoder = parsed.withCoder !== false;
      const created = await apiClient.createWorkspace(parsed.name, { template: true, withCoder });
      repos.saveAppSettings({ defaultCloudWorkspace: created.name });
      return {
        name: created.name,
        description: created.description,
        hasCoder: withCoder,
      };
    },
  );

  ipcMain.handle(IPC_CHANNELS.CLOUD_ADD_CODER_AGENT, async (_ev, rawWs: unknown) => {
    const wsName = z.string().min(1).parse(rawWs);
    const res = await apiClient.addDefaultCoderAgent(wsName);
    repos.saveAppSettings({ defaultCloudWorkspace: wsName });
    return res;
  });

  // --- Connectors / MCP ---
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_LIST_LOCAL, () => repos.listConnectors());
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_SAVE_LOCAL, (_ev, raw: unknown) => {
    const parsed = SaveConnectorSchema.parse(raw);
    return repos.saveConnector(parsed);
  });
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_DELETE_LOCAL, (_ev, rawId: unknown) => {
    repos.deleteConnector(z.string().min(1).parse(rawId));
  });
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_OAUTH_MCP, (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceName: z.string().min(1), serverName: z.string().optional() }).parse(raw);
    return cliOps.connectMcp(parsed.workspaceName, parsed.serverName);
  });
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_LIST_CLOUD, (_ev, rawWs: unknown) => {
    return apiClient.getConnections(z.string().min(1).parse(rawWs));
  });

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

  // --- Evals ---
  const EvalRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(300) });
  ipcMain.handle(IPC_CHANNELS.EVALS_LIST, (_ev, id: unknown) => listEvals(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.EVALS_READ, (_ev, raw: unknown) => {
    const p = EvalRef.parse(raw);
    return readEval(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_WRITE, (_ev, raw: unknown) => {
    const p = EvalRef.extend({ content: z.string() }).parse(raw);
    writeEval(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_CREATE, (_ev, raw: unknown) => {
    const p = z.object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), agent: z.string().min(1).max(64) }).parse(raw);
    return { path: createEval(workspaceRoot(p.workspaceId), p.name, p.agent) };
  });
  ipcMain.handle(IPC_CHANNELS.EVALS_RUN, (_ev, raw: unknown) => {
    const p = z.object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), lastOnly: z.boolean() }).parse(raw);
    return cliOps.runEval(workspaceRoot(p.workspaceId), p.name, p.lastOnly);
  });

  // --- The project's model and effort (agents/coder/agent.md) ---
  ipcMain.handle(IPC_CHANNELS.CODER_GET, (_ev, id: unknown) => readCoderSettings(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.CODER_SET, (_ev, raw: unknown) => {
    const p = z
      .object({ workspaceId: z.string().min(1), key: z.enum(['model', 'effort']), value: z.string().max(80).nullable() })
      .parse(raw);
    return setCoderSetting(workspaceRoot(p.workspaceId), p.key, p.value);
  });

  // --- Agents (agent.md) ---
  const AgentRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(300) });
  ipcMain.handle(IPC_CHANNELS.AGENTS_LIST, (_ev, id: unknown) => listAgents(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.AGENTS_READ, (_ev, raw: unknown) => {
    const p = AgentRef.parse(raw);
    return readAgent(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.AGENTS_WRITE, (_ev, raw: unknown) => {
    const p = AgentRef.extend({ content: z.string() }).parse(raw);
    writeAgent(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.AGENTS_CREATE, (_ev, raw: unknown) => {
    const p = z
      .object({ workspaceId: z.string().min(1), base: z.string().max(120), name: z.string().min(1).max(64) })
      .parse(raw);
    if (p.base !== '' && !/^workspaces\/[A-Za-z0-9._-]+$/.test(p.base)) throw new Error('Invalid location');
    return { path: createAgent(workspaceRoot(p.workspaceId), p.base, p.name) };
  });

  // --- Library gallery ---
  ipcMain.handle(IPC_CHANNELS.GALLERY_LIST, async (_ev, rawWs: unknown): Promise<GalleryEntry[]> => {
    const wsId = z.string().nullable().optional().parse(rawWs);
    const ws = wsId ? repos.getWorkspace(wsId) : null;
    const items = await apiClient.listGallery();
    return items.map((item) => ({
      name: item.name,
      kind: item.kind,
      title: item.title ?? item.name,
      description: item.description ?? '',
      accountCopy: item.installed ?? null,
      installedInProject:
        item.kind === 'skills' && ws && fs.existsSync(ws.localPath) ? isSkillInstalled(ws.localPath, item.name) : false,
      installable: item.kind === 'skills' && (item.files?.length ?? 0) > 0,
    }));
  });
  ipcMain.handle(IPC_CHANNELS.GALLERY_INSTALL, async (_ev, raw: unknown): Promise<GalleryInstallResult> => {
    const p = z
      .object({ workspaceId: z.string().min(1), name: z.string().min(1).max(64), overwrite: z.boolean().optional() })
      .parse(raw);
    const ws = repos.getWorkspace(p.workspaceId);
    if (!ws || !fs.existsSync(ws.localPath)) return { ok: false, reason: 'no-project' };
    const item = (await apiClient.listGallery()).find((g) => g.name === p.name && g.kind === 'skills');
    if (!item) return { ok: false, reason: 'not-found' };
    const res = installGallerySkill(ws.localPath, item.name, item.files ?? [], p.overwrite ?? false);
    return res.ok ? { ok: true, written: res.written.length } : { ok: false, reason: res.reason };
  });
  ipcMain.handle(IPC_CHANNELS.GALLERY_UPGRADE, (_ev, raw: unknown) =>
    cliOps.galleryUpgrade(z.string().min(1).max(64).parse(raw)),
  );

  // --- Project files (knowledge, memory, state, storage, AGENTS.md) ---
  const workspaceRoot = (id: unknown): string => {
    const ws = repos.getWorkspace(z.string().min(1).parse(id));
    if (!ws || !fs.existsSync(ws.localPath)) throw new Error('Project folder not found');
    return ws.localPath;
  };
  const FileRef = z.object({ workspaceId: z.string().min(1), path: z.string().min(1).max(500) });
  ipcMain.handle(IPC_CHANNELS.FILES_LIST, (_ev, id: unknown) => listProjectFiles(workspaceRoot(id)));
  ipcMain.handle(IPC_CHANNELS.FILES_READ, (_ev, raw: unknown) => {
    const p = FileRef.parse(raw);
    return readProjectFile(workspaceRoot(p.workspaceId), p.path);
  });
  ipcMain.handle(IPC_CHANNELS.FILES_WRITE, (_ev, raw: unknown) => {
    const p = FileRef.extend({ content: z.string() }).parse(raw);
    writeProjectFile(workspaceRoot(p.workspaceId), p.path, p.content);
    return { ok: true };
  });
  ipcMain.handle(IPC_CHANNELS.FILES_DELETE, (_ev, raw: unknown) => {
    const p = FileRef.parse(raw);
    deleteProjectFile(workspaceRoot(p.workspaceId), p.path);
    return { ok: true };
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

  // --- Skills ---
  ipcMain.handle(IPC_CHANNELS.SKILL_LIST, async (_ev, rawWsId: unknown): Promise<SkillSummary[]> => {
    const wsId = z.string().nullable().optional().parse(rawWsId);
    const localSkills: SkillSummary[] = [];
    const ws = wsId ? repos.getWorkspace(wsId) : null;
    localSkills.push(...cliOps.listLocalWorkspaceSkills(ws?.localPath ?? null));
    const cloudSkills: SkillSummary[] = [];
    if (secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN)) {
      try {
        const gallery = await apiClient.listGallery();
        for (const item of gallery) {
          if (item.kind !== 'skills') continue;
          const skillMd = item.files?.find((f) => f.file.endsWith('SKILL.md'))?.content ?? '';
          cloudSkills.push({
            name: item.name,
            scope: 'cloud',
            path: `cloud://gallery/${item.name}`,
            description: item.description ?? item.title ?? '',
            content: skillMd,
          });
        }
      } catch {
        // Offline or unauthorized: local skills remain accessible
      }
    }
    return [...localSkills, ...cloudSkills];
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_SAVE_LOCAL, (_ev, raw: unknown) => {
    const parsed = z
      .object({ workspaceId: z.string().min(1), name: z.string().min(1), content: z.string() })
      .parse(raw);
    const ws = repos.getWorkspace(parsed.workspaceId);
    if (!ws) throw new Error('Workspace not found');
    return cliOps.saveLocalWorkspaceSkill(ws.localPath, parsed.name, parsed.content);
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_PICK_ARCHIVE, async () => {
    const win = ctx.getWindow() ?? BrowserWindow.getFocusedWindow();
    if (!win) return null;
    const res = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Skill Archives', extensions: ['skill', 'zip'] }],
    });
    return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_IMPORT_DRY_RUN, (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceId: z.string().nullable(), source: z.string().min(1) }).parse(raw);
    const ws = parsed.workspaceId ? repos.getWorkspace(parsed.workspaceId) : null;
    return cliOps.importSkillDryRun(ws?.localPath ?? null, parsed.source);
  });

  ipcMain.handle(IPC_CHANNELS.SKILL_IMPORT_APPLY, (_ev, raw: unknown) => {
    const parsed = z
      .object({ workspaceId: z.string().nullable(), source: z.string().min(1), overwrite: z.boolean().optional() })
      .parse(raw);
    const ws = parsed.workspaceId ? repos.getWorkspace(parsed.workspaceId) : null;
    return cliOps.importSkillApply(ws?.localPath ?? null, parsed.source, parsed.overwrite ?? false);
  });

  // --- Flows, Runs & Inbox ---
  ipcMain.handle(IPC_CHANNELS.FLOW_LIST, (_ev, rawWs: unknown) => {
    return apiClient.listFlows(z.string().min(1).parse(rawWs));
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_CREATE, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        name: z.string().min(1),
        pattern: z.enum(['pipeline', 'review-loop', 'fan-out', 'debate', 'router']),
      })
      .parse(raw);
    return apiClient.createFlow(parsed.workspaceName, { name: parsed.name, pattern: parsed.pattern });
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_UPDATE, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        flowName: z.string().min(1),
        edit: z.record(z.unknown()),
      })
      .parse(raw);
    return apiClient.patchFlow(parsed.workspaceName, parsed.flowName, parsed.edit);
  });
  ipcMain.handle(IPC_CHANNELS.FLOW_RUN, (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        flowName: z.string().min(1),
        task: z.string().optional(),
        test: z.boolean().optional(),
      })
      .parse(raw);
    return apiClient.runFlow(parsed.workspaceName, parsed.flowName, {
      task: parsed.task,
      test: parsed.test,
    });
  });
  ipcMain.handle(IPC_CHANNELS.RUN_LIST, (_ev, rawWs: unknown) => {
    return apiClient.listRuns(z.string().min(1).parse(rawWs));
  });
  ipcMain.handle(IPC_CHANNELS.RUN_GET, (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceName: z.string().min(1), runId: z.string().min(1) }).parse(raw);
    return apiClient.getRun(parsed.workspaceName, parsed.runId);
  });
  ipcMain.handle(IPC_CHANNELS.RUN_STOP, async (_ev, raw: unknown) => {
    const parsed = z.object({ workspaceName: z.string().min(1), runId: z.string().min(1) }).parse(raw);
    await apiClient.stopRun(parsed.workspaceName, parsed.runId);
  });
  ipcMain.handle(IPC_CHANNELS.INBOX_LIST, (_ev, rawWs: unknown) => {
    const ws = z.string().optional().parse(rawWs);
    return apiClient.listInbox(ws);
  });
  ipcMain.handle(IPC_CHANNELS.INBOX_DECIDE, async (_ev, raw: unknown) => {
    const parsed = z
      .object({
        workspaceName: z.string().min(1),
        runId: z.string().optional(),
        inboxId: z.string().min(1),
        action: z.enum(['approve', 'deny', 'answer', 'dismiss']),
        answerText: z.string().optional(),
      })
      .parse(raw);
    if ((parsed.action === 'approve' || parsed.action === 'deny') && parsed.runId) {
      return apiClient.approveRun(parsed.workspaceName, parsed.runId, parsed.action);
    }
    if (parsed.action === 'answer' && parsed.runId && parsed.answerText) {
      return apiClient.answerRun(parsed.workspaceName, parsed.runId, parsed.answerText);
    }
    return apiClient.decideInbox(parsed.inboxId, 'dismiss');
  });
}
