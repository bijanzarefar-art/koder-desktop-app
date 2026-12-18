import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isEvalName, parseEvalOutput } from '../files/eval-files';
import { buildDeployArgs, parseRevisionIds } from './deploy-ops';
import type {
  DeployAction,
  DeployResult,
  EvalRunResult,
  ModelChoiceInput,
  ModelConfig,
  SkillImportDryRunResult,
  SkillSummary,
} from '../../shared/types';
import type { KoderRepositories } from '../db/repositories';
import { SECRET_KEYS, type SecretStore } from '../security/secret-store';
import { resolveKoderEntry } from './paths';
import { ProcessTreeManager } from './process-tree';

export class KoderCliOps {
  constructor(
    private readonly repos: KoderRepositories,
    private readonly secretStore: SecretStore,
    private readonly processTree: ProcessTreeManager,
  ) {}

  private runCli(
    args: string[],
    cwd: string,
    stdin?: string,
  ): Promise<{ code: number; stdout: string; stderr: string }> {
    return new Promise((resolve) => {
      const koderEntry = resolveKoderEntry();
      const settings = this.repos.getAppSettings();
      const token = this.secretStore.getSecret(SECRET_KEYS.FOLDRUN_TOKEN);

      const env: NodeJS.ProcessEnv = {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        FOLDRUN_URL: settings.serverUrl,
        ...(token ? { FOLDRUN_TOKEN: token } : {}),
      };

      const cmd = koderEntry === 'koder' ? 'koder' : process.execPath;
      const fullArgs = koderEntry === 'koder' ? args : [koderEntry, ...args];
      const child = this.processTree.spawnDetachedGroup(cmd, fullArgs, { cwd, env });

      if (stdin !== undefined) {
        child.stdin?.on('error', () => undefined);
        child.stdin?.end(stdin);
      }

      let stdout = '';
      let stderr = '';
      child.stdout?.on('data', (d: Buffer) => {
        stdout += d.toString('utf8');
      });
      child.stderr?.on('data', (d: Buffer) => {
        stderr += d.toString('utf8');
      });
      child.once('close', (code) => {
        resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
      });
    });
  }

  /** The account's model setup, from `account model --json` (read defensively: the shape is the platform's). */
  async getModelConfig(): Promise<ModelConfig> {
    const res = await this.runCli(['account', 'model', '--json'], os.tmpdir());
    if (res.code !== 0) {
      return { ok: false, error: redactSecrets(res.stderr || res.stdout || 'Could not read the model setup') };
    }
    try {
      return parseModelConfig(JSON.parse(res.stdout));
    } catch {
      return { ok: true, text: res.stdout.slice(0, 2000) };
    }
  }

  /** Switch the account's model. A key is handed over on stdin only, never as an argument. */
  async setModelChoice(input: ModelChoiceInput): Promise<{ ok: boolean; output: string }> {
    let args: string[];
    let stdin: string | undefined;
    if (input.kind === 'foldrun') {
      args = ['account', 'model', 'use', 'foldrun', '--provider', input.provider];
    } else if (input.kind === 'own') {
      args = ['account', 'model', 'use', 'own'];
    } else if (input.kind === 'remove-key') {
      args = ['account', 'model', 'remove'];
    } else {
      args = ['account', 'model', 'set', input.provider, '--key', '-'];
      if (input.use) args.push('--use');
      stdin = input.key;
    }
    if (input.kind !== 'key' && typeof input.ifVersion === 'number') {
      args.push('--if-version', String(input.ifVersion));
    }
    const res = await this.runCli(args, os.tmpdir(), stdin);
    const output = redactSecrets(res.stdout || res.stderr, input.kind === 'key' ? input.key : undefined);
    return { ok: res.code === 0, output };
  }

  /** Replace the account's own copy of a gallery tool or skill with the current one (the old copy stays a revision back). */
  async galleryUpgrade(name: string): Promise<{ ok: boolean; output: string }> {
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(name)) return { ok: false, output: 'Invalid name' };
    const res = await this.runCli(['gallery', 'upgrade', name], os.tmpdir());
    return { ok: res.code === 0, output: redactSecrets(res.stdout || res.stderr) };
  }

  /** Run one eval on this computer (spends model credits), or read the latest results for free. */
  async runEval(workspacePath: string, name: string, lastOnly: boolean): Promise<EvalRunResult> {
    if (!isEvalName(name)) return { ok: false, error: true, cases: [], output: 'Invalid eval name' };
    const args = lastOnly ? ['eval', name, '--last'] : ['eval', name];
    const res = await this.runCli(args, workspacePath);
    const output = redactSecrets(res.stdout || res.stderr || '');
    return { ok: res.code === 0, error: res.code > 1, cases: parseEvalOutput(output), output };
  }

  /** Status, history, preview, deploy and restore of the project. Deploy and restore need the name typed back. */
  async deployAction(workspacePath: string, action: DeployAction): Promise<DeployResult> {
    let args: string[];
    try {
      args = buildDeployArgs(action);
    } catch (e) {
      return { ok: false, output: e instanceof Error ? e.message : 'Refused', revisions: [] };
    }
    const res = await this.runCli(args, workspacePath);
    const output = redactSecrets([res.stdout, res.stderr].filter(Boolean).join('\n'));
    return { ok: res.code === 0, output, revisions: action.kind === 'history' ? parseRevisionIds(output) : [] };
  }

  async listModelPrices(): Promise<{ ok: boolean; output: string }> {
    const res = await this.runCli(['account', 'model', 'prices'], os.tmpdir());
    return { ok: res.code === 0, output: res.stdout || res.stderr };
  }

  async checkWorkspace(workspacePath: string): Promise<{ ok: boolean; output: string }> {
    const res = await this.runCli(['check', workspacePath, '--json'], workspacePath);
    return {
      ok: res.code === 0,
      output: res.stdout || res.stderr || 'Check completed',
    };
  }

  async connectMcp(workspaceName: string, serverName?: string): Promise<{ ok: boolean; output: string }> {
    const args = ['connect', '--mcp', '--to', workspaceName];
    if (serverName) args.push(serverName);
    const res = await this.runCli(args, os.tmpdir());
    return {
      ok: res.code === 0,
      output: res.stdout || res.stderr,
    };
  }

  async importSkillDryRun(
    workspacePath: string | null,
    source: string,
  ): Promise<SkillImportDryRunResult> {
    const cwd = workspacePath && fs.existsSync(workspacePath) ? workspacePath : os.tmpdir();
    const res = await this.runCli(['import', source, '--kind', 'skill', '--dry-run', '--json'], cwd);
    try {
      return JSON.parse(res.stdout) as SkillImportDryRunResult;
    } catch {
      return {
        kind: 'skill',
        dryRun: true,
        name: path.basename(source),
        source,
        files: [],
        findings: [
          {
            rule: 'dry-run-parse',
            level: res.code === 0 ? 'info' : 'block',
            file: source,
            message: res.stderr || res.stdout || 'Unable to inspect skill package',
          },
        ],
        installable: res.code === 0,
        refusal: res.code === 0 ? null : res.stderr || 'Dry-run failed',
      };
    }
  }

  async importSkillApply(
    workspacePath: string | null,
    source: string,
    overwrite = false,
  ): Promise<{ ok: boolean; output: string }> {
    const cwd = workspacePath && fs.existsSync(workspacePath) ? workspacePath : os.tmpdir();
    const args = ['import', source, '--kind', 'skill'];
    if (overwrite) args.push('--overwrite');
    const res = await this.runCli(args, cwd);
    return {
      ok: res.code === 0,
      output: res.stdout || res.stderr,
    };
  }

  /**
   * Skills and commands koder can start with `/<name>`: the folders koder reads
   * (`skills/`, `.claude/skills`, `.agents/skills`, `library/skills`,
   * `.claude/commands`) in the workspace, plus the user-level ones in the home folder.
   * A skill with `user-invocable: false` is left out, as koder leaves it out of its `/` list.
   */
  listLocalWorkspaceSkills(workspacePath: string | null): SkillSummary[] {
    const roots: Array<{ dir: string; kind: 'skill' | 'command' }> = [];
    if (workspacePath) {
      roots.push(
        { dir: path.join(workspacePath, 'skills'), kind: 'skill' },
        { dir: path.join(workspacePath, '.claude', 'skills'), kind: 'skill' },
        { dir: path.join(workspacePath, '.agents', 'skills'), kind: 'skill' },
        { dir: path.join(workspacePath, 'library', 'skills'), kind: 'skill' },
        { dir: path.join(workspacePath, '.claude', 'commands'), kind: 'command' },
      );
    }
    const home = os.homedir();
    roots.push(
      { dir: path.join(home, '.claude', 'skills'), kind: 'skill' },
      { dir: path.join(home, '.agents', 'skills'), kind: 'skill' },
      { dir: path.join(home, '.claude', 'commands'), kind: 'command' },
    );

    const results: SkillSummary[] = [];
    const seen = new Set<string>();
    const add = (name: string, file: string, kind: 'skill' | 'command') => {
      if (seen.has(name)) return;
      let content: string;
      try {
        content = fs.readFileSync(file, 'utf8');
      } catch {
        return;
      }
      if (/^user-invocable:\s*false\s*$/m.test(content)) return;
      const descMatch = content.match(/^description:\s*(.+)$/m);
      const hintMatch = content.match(/^argument-hint:\s*(.+)$/m);
      seen.add(name);
      results.push({
        name,
        scope: 'local',
        kind,
        path: file,
        description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, '') : '',
        argumentHint: hintMatch ? hintMatch[1].trim().replace(/^["']|["']$/g, '') : undefined,
        content,
      });
    };

    for (const { dir, kind } of roots) {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (kind === 'skill' && entry.isDirectory()) {
          const file = path.join(dir, entry.name, 'SKILL.md');
          if (fs.existsSync(file)) add(entry.name, file, 'skill');
        } else if (kind === 'command' && entry.isFile() && entry.name.endsWith('.md')) {
          add(entry.name.slice(0, -3), path.join(dir, entry.name), 'command');
        }
      }
    }
    return results;
  }

  saveLocalWorkspaceSkill(workspacePath: string, name: string, content: string): SkillSummary {
    const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '-');
    const skillDir = path.join(workspacePath, 'skills', safeName);
    fs.mkdirSync(skillDir, { recursive: true });
    const skillFile = path.join(skillDir, 'SKILL.md');
    fs.writeFileSync(skillFile, content, 'utf8');
    const descMatch = content.match(/^description:\s*(.+)$/m);
    return {
      name: safeName,
      scope: 'local',
      path: skillFile,
      description: descMatch ? descMatch[1].trim() : '',
      content,
    };
  }
}

/** Hide a key (and anything shaped like one) from text that may reach the UI or a log. */
export function redactSecrets(text: string, known?: string): string {
  let out = text;
  if (known && known.length >= 6) out = out.split(known).join('••••');
  return out.replace(/\b(sk-[A-Za-z0-9_-]{8,}|fr_[A-Za-z0-9_-]{16,})\b/g, '••••');
}

function pickString(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v) return v;
  }
  return undefined;
}

export function parseModelConfig(data: unknown): ModelConfig {
  if (typeof data !== 'object' || data === null) return { ok: true, text: String(data) };
  const o = data as Record<string, unknown>;
  const nested = (typeof o.model === 'object' && o.model !== null ? o.model : o) as Record<string, unknown>;
  const source = pickString(nested, 'source', 'choice');
  const keyLast4 = pickString(nested, 'keyLast4', 'last4', 'keyHint');
  const byok = nested.byok ?? o.byok ?? nested.byokEnabled ?? o.byokEnabled;
  const version = nested.choiceVersion ?? o.choiceVersion;
  return {
    ok: true,
    source: source === 'foldrun' || source === 'own' ? source : undefined,
    supply: pickString(nested, 'supply', 'foldrunProvider'),
    provider: pickString(nested, 'provider', 'name'),
    keyLast4,
    byokEnabled: typeof byok === 'boolean' ? byok : undefined,
    choiceVersion: typeof version === 'number' ? version : undefined,
  };
}
