import { ipcMain } from 'electron';
import { z } from 'zod';
import { IPC_CHANNELS } from '../../shared/ipc';
import type { AuthStatus, CloudProjectOption } from '../../shared/types';
import { FoldrunApiError } from '../cloud/openapi-client';
import { SECRET_KEYS } from '../security/secret-store';
import { validateExternalUrl } from '../security/url-policy';
import type { CloudIpcContext } from './ipc-helpers';
import { registerPlatformIpcHandlers } from './register-platform';
import { registerProjectIpcHandlers } from './register-project';
import { registerSkillsFlowsIpcHandlers } from './register-skills-flows';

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

export function registerCloudIpcHandlers(ctx: CloudIpcContext): void {
  const { repos, secretStore, apiClient, cliOps } = ctx;
  const cloudProjectsChanged = () => ctx.cloudProjects?.invalidate();

  const listCloudProjectsWithCoder = async (): Promise<CloudProjectOption[]> => {
    const projects = await apiClient.listProjects();
    const checked = await Promise.all(
      projects.slice(0, 10).map(async (ws): Promise<CloudProjectOption> => {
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
      ...projects.slice(10).map((ws) => ({
        name: ws.name,
        description: ws.description,
        hasCoder: false,
      })),
    ];
  };

  const ensureDefaultCloudProject = async (): Promise<void> => {
    try {
      const options = await listCloudProjectsWithCoder();
      if (options.length === 0) return;
      const currentName = repos.getAppSettings().defaultCloudProject;
      const currentEntry = currentName ? options.find((w) => w.name === currentName) : undefined;
      if (currentEntry?.hasCoder) return;

      const withCoder = options.find((w) => w.hasCoder);
      const chosen = withCoder?.name ?? currentEntry?.name ?? options[0].name;
      if (chosen && chosen !== currentName) {
        repos.saveAppSettings({ defaultCloudProject: chosen });
      }
    } catch {
      // best-effort fallback when offline or account has no projects yet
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
      await ensureDefaultCloudProject();
      return {
        connected: true,
        serverUrl: settings.serverUrl,
        account: me.organization ?? me.account,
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
    cloudProjectsChanged();
    try {
      const me = await apiClient.getMe();
      await ensureDefaultCloudProject();
      return {
        connected: true,
        serverUrl: validatedUrl,
        account: me.organization ?? me.account,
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
    return apiClient.startCliLogin();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_POLL_DEVICE_LOGIN, async (_ev, rawInput: unknown) => {
    const parsed = z.object({ serverUrl: z.string().min(1), id: z.string().min(1) }).parse(rawInput);
    repos.saveAppSettings({ serverUrl: validateExternalUrl(parsed.serverUrl).toString().replace(/\/+$/, '') });
    const res = await apiClient.pollCliLogin(parsed.id);
    if (res.status === 'approved' && res.token) {
      secretStore.setSecret(SECRET_KEYS.FOLDRUN_TOKEN, res.token);
      cloudProjectsChanged();
      await ensureDefaultCloudProject();
      return {
        status: 'approved' as const,
        auth: {
          connected: true,
          serverUrl: repos.getAppSettings().serverUrl,
          account: res.organization ?? res.account,
          email: res.email,
          role: res.role,
        },
      };
    }
    return { status: res.status };
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_SIGN_OUT, () => {
    secretStore.deleteSecret(SECRET_KEYS.FOLDRUN_TOKEN);
    cloudProjectsChanged();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_LIST_PROJECTS, async () => {
    return listCloudProjectsWithCoder();
  });

  ipcMain.handle(
    IPC_CHANNELS.CLOUD_CREATE_PROJECT,
    async (_ev, raw: unknown): Promise<CloudProjectOption> => {
      const parsed = z
        .object({ name: z.string().min(1).max(80), withCoder: z.boolean().optional() })
        .parse(raw);
      const withCoder = parsed.withCoder !== false;
      const created = await apiClient.createProject(parsed.name, { template: true, withCoder });
      repos.saveAppSettings({ defaultCloudProject: created.name });
      cloudProjectsChanged();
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
    repos.saveAppSettings({ defaultCloudProject: wsName });
    cloudProjectsChanged();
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
    const parsed = z.object({ projectName: z.string().min(1), serverName: z.string().optional() }).parse(raw);
    return cliOps.connectMcp(parsed.projectName, parsed.serverName);
  });
  ipcMain.handle(IPC_CHANNELS.CONNECTOR_LIST_CLOUD, (_ev, rawWs: unknown) => {
    return apiClient.getConnections(z.string().min(1).parse(rawWs));
  });

  registerPlatformIpcHandlers(ctx);
  registerProjectIpcHandlers(ctx);
  registerSkillsFlowsIpcHandlers(ctx);
}
