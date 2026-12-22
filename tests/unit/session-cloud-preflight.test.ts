import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { CloudProjects } from '../../src/main/koder/cloud-target';
import { SessionManager } from '../../src/main/koder/session-manager';
import { missingCloudProject, missingCoderWorkspace } from '../../src/renderer/src/lib/error-actions';
import type {
  AppSettings,
  MessageRecord,
  RendererStreamPacket,
  SessionRecord,
  WorkspaceRecord,
} from '../../src/shared/types';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function setup(opts: {
  workspace?: Partial<WorkspaceRecord>;
  settings?: Partial<AppSettings>;
  projects?: CloudProjects;
  secrets?: string[];
  mode?: 'chat' | 'code';
} = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-preflight-'));
  dirs.push(dir);
  const workspace = {
    id: 'w1',
    name: 'node_modules',
    localPath: dir,
    cloudWorkspace: null,
    defaultMode: 'local',
    permissionPolicy: 'ask',
    resourcePreset: 'balanced',
    localOnly: false,
    ...opts.workspace,
  } as WorkspaceRecord;
  const session = {
    id: 's1',
    workspaceId: 'w1',
    mode: opts.mode ?? 'code',
    title: 'code one',
    koderContextId: null,
    crashed: false,
  } as SessionRecord;
  const messages: Array<{ sessionId: string; role: string; content: MessageRecord['content'] }> = [];
  const repos = {
    getSession: (id: string) => (id === session.id ? session : null),
    getWorkspace: (id: string) => (id === workspace.id ? workspace : null),
    getAppSettings: () =>
      ({ serverUrl: 'https://api.foldrun.io', defaultCloudWorkspace: null, ...opts.settings }) as AppSettings,
    addMessage: (input: { sessionId: string; role: string; content: MessageRecord['content'] }) => {
      messages.push(input);
      return { id: `m${messages.length}`, createdAt: 1, toolEvents: [], ...input } as unknown as MessageRecord;
    },
    updateSessionMeta: () => session,
  };
  const spawned: Array<{ cmd: string; args: string[]; env?: NodeJS.ProcessEnv; cwd?: string }> = [];
  const children: Array<EventEmitter & { stdout: EventEmitter; stderr: EventEmitter }> = [];
  const processTree = {
    spawnDetachedGroup: (cmd: string, args: string[], opts?: { cwd?: string; env?: NodeJS.ProcessEnv }) => {
      const child = new EventEmitter() as EventEmitter & {
        stdout: EventEmitter;
        stderr: EventEmitter;
        stdin: { write: () => void; end: () => void };
        pid: number;
      };
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.stdin = { write: () => undefined, end: () => undefined };
      child.pid = 4242;
      spawned.push({ cmd, args, env: opts?.env, cwd: opts?.cwd });
      children.push(child);
      return child;
    },
    killProcessTree: async () => undefined,
    killAll: async () => undefined,
  };
  const packets: RendererStreamPacket[] = [];
  const manager = new SessionManager(
    repos as never,
    { getSecret: () => 'tok-123', listAllSecretValues: () => opts.secrets ?? [] } as never,
    processTree as never,
    {
      onStreamEvent: (packet) => packets.push(packet),
      onDiffReady: () => undefined,
      onAuthRequired: () => undefined,
    },
    dir,
    opts.projects,
  );
  return { manager, workspace, messages, spawned, children, packets, dir };
}

const flags = (args: string[]) => args.slice(1).join(' ');

describe('SessionManager cloud project preflight', () => {
  it('stops before koder when the bound Foldrun project does not exist, with a create offer', async () => {
    const { manager, messages, spawned, packets } = setup({
      workspace: { cloudWorkspace: 'koder' },
      projects: { listNames: async () => ['other'], hasCoderAgent: async () => true },
    });

    const res = await manager.sendMessage({ sessionId: 's1', text: 'add ponytail to my koder' });

    expect(res).toEqual({ accepted: false });
    expect(spawned).toHaveLength(0); // koder never starts, so --yes cannot create the project by itself
    const reply = messages[messages.length - 1]!;
    expect(reply.role).toBe('assistant');
    expect(reply.content.error).toContain('There is no Foldrun project "koder" on https://api.foldrun.io.');
    expect(missingCloudProject(reply.content.error!)).toBe('koder');
    expect(packets).toHaveLength(1);
    expect(packets[0]!.event).toMatchObject({ type: 'result', status: 'failed', is_error: true });
  });

  it('stops with the account default when it is gone from the account', async () => {
    const { manager, messages, spawned } = setup({
      settings: { defaultCloudWorkspace: 'koder' },
      projects: { listNames: async () => ['other'], hasCoderAgent: async () => true },
    });

    await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(spawned).toHaveLength(0);
    const error = messages[messages.length - 1]!.content.error!;
    expect(error).toContain("(this project's account default)");
    expect(missingCloudProject(error)).toBe('koder');
  });

  it('asks before a coder agent is added under Ask, and sends --yes once the project is ready', async () => {
    const missing = setup({
      workspace: { cloudWorkspace: 'proj' },
      projects: { listNames: async () => ['proj'], hasCoderAgent: async () => false },
    });
    await missing.manager.sendMessage({ sessionId: 's1', text: 'change a file' });
    expect(missing.spawned).toHaveLength(0);
    const error = missing.messages[missing.messages.length - 1]!.content.error!;
    expect(missingCoderWorkspace(error)).toBe('proj');

    const ready = setup({
      workspace: { cloudWorkspace: 'proj' },
      projects: { listNames: async () => ['proj'], hasCoderAgent: async () => true },
    });
    await ready.manager.sendMessage({ sessionId: 's1', text: 'change a file' });
    expect(ready.spawned).toHaveLength(1);
    const args = flags(ready.spawned[0]!.args);
    expect(args).toContain('--to proj');
    expect(args).toContain('--yes'); // scripted Ask turn: koder may edit; the app's diff gate approves or reverts
    expect(args).toContain('--input-format stream-json');
    expect(ready.messages.filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('lets an auto-approve project add its coder agent itself, still with --yes', async () => {
    const { manager, spawned, messages } = setup({
      workspace: { cloudWorkspace: 'proj', permissionPolicy: 'auto_approve' },
      projects: { listNames: async () => ['proj'], hasCoderAgent: async () => false },
    });

    await manager.sendMessage({ sessionId: 's1', text: 'change a file' });

    expect(spawned).toHaveLength(1);
    expect(flags(spawned[0]!.args)).toContain('--yes');
    expect(messages.filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('passes the bound project through when the account cannot be asked (offline)', async () => {
    const { manager, spawned } = setup({
      workspace: { cloudWorkspace: 'koder' },
      projects: { listNames: async () => null, hasCoderAgent: async () => null },
    });

    await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(spawned).toHaveLength(1);
    expect(flags(spawned[0]!.args)).toContain('--to koder');
  });
});

describe('SessionManager home-folder workspaces', () => {
  it('runs a chat turn in the app chat folder instead of the home folder koder refuses', async () => {
    const { manager, spawned, dir } = setup({
      mode: 'chat',
      workspace: { localPath: os.homedir() },
    });

    const res = await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(res).toEqual({ accepted: true });
    expect(spawned).toHaveLength(1);
    expect(spawned[0]!.cwd).toBe(dir);
    expect(spawned[0]!.cwd).not.toBe(os.homedir());
  });

  it('refuses a code turn in the home folder up front with a helpful message', async () => {
    const { manager, spawned, messages, packets } = setup({
      mode: 'code',
      workspace: { localPath: os.homedir() },
    });

    const res = await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(res).toEqual({ accepted: false });
    expect(spawned).toHaveLength(0);
    expect(messages.at(-1)!.content.error).toContain("can't run in your home folder");
    expect(packets.at(-1)!.event).toMatchObject({ type: 'result', status: 'failed', is_error: true });
  });
});

describe('SessionManager outside-sandbox commands in chat', () => {
  it('tells the bundled koder a chat turn may run commands outside its sandbox (ssh, local network)', async () => {
    const { manager, spawned } = setup();

    await manager.sendMessage({ sessionId: 's1', text: 'ssh "Gheis Badri@192.168.11.50"' });

    expect(spawned).toHaveLength(1);
    expect(spawned[0]!.args).toContain('--yes');
    expect(spawned[0]!.env?.KODER_DESKTOP_OUTSIDE).toBe('1');
  });

  it('leaves it out when the project turned the setting off', async () => {
    const { manager, spawned } = setup({ workspace: { allowOutsideSandbox: false } });

    await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(spawned).toHaveLength(1);
    expect(spawned[0]!.env?.KODER_DESKTOP_OUTSIDE).toBeUndefined();
  });
});

describe('SessionManager tool input/output previews for the chat drill-down', () => {
  const line = (o: unknown) => `${JSON.stringify(o)}\n`;

  it('asks koder for tool input/output on a chat turn', async () => {
    const { manager, spawned } = setup();

    await manager.sendMessage({ sessionId: 's1', text: 'hi' });

    expect(spawned[0]!.env?.KODER_DESKTOP_TOOL_IO).toBe('1');
  });

  it('stores redacted input/output previews on the turn\'s tool events and forwards previews live', async () => {
    const { manager, children, messages, packets } = setup({ secrets: ['super-secret-token'] });

    await manager.sendMessage({ sessionId: 's1', text: 'run it' });
    const child = children[0]!;
    child.stdout.emit(
      'data',
      Buffer.from(
        line({ type: 'tool_call', agent: 'coder', tool: 'Bash', call: 'c1', input: { command: 'curl -H "x: super-secret-token" host' } }) +
          line({ type: 'tool_result', agent: 'coder', tool: 'Bash', call: 'c1', ms: 12, output: [{ type: 'text', text: 'Milan-HP2 super-secret-token' }] }) +
          line({ type: 'result', status: 'completed', is_error: false, result: 'done' }),
      ),
    );
    child.emit('close', 0);
    await new Promise((r) => setTimeout(r, 10));

    const reply = messages.filter((m) => m.role === 'assistant').at(-1) as unknown as {
      toolEvents?: Array<{ tool: string; status: string; inputPreview?: string; outputPreview?: string }>;
    };
    const tool = reply.toolEvents?.[0];
    expect(tool).toMatchObject({ tool: 'Bash', status: 'completed' });
    expect(tool?.inputPreview).toContain('curl');
    expect(tool?.inputPreview).toContain('[REDACTED]');
    expect(tool?.inputPreview).not.toContain('super-secret-token');
    expect(tool?.outputPreview).toBe('Milan-HP2 [REDACTED]');

    const callPacket = packets.find((p) => p.event.type === 'tool_call')!;
    const resultPacket = packets.find((p) => p.event.type === 'tool_result')!;
    expect(callPacket.event.type === 'tool_call' && callPacket.event.input).toEqual(
      expect.stringContaining('"command"'),
    );
    expect(JSON.stringify(callPacket.event)).not.toContain('super-secret-token');
    expect(resultPacket.event).toMatchObject({ tool: 'Bash', ms: 12 });
    expect(resultPacket.event.type === 'tool_result' && resultPacket.event.output).toBe('Milan-HP2 [REDACTED]');
  });
});
