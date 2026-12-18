import fs from 'node:fs';
import path from 'node:path';
import type { AgentFileSummary } from '../../shared/types';

const AGENT_PATH = /^(?:workspaces\/[A-Za-z0-9._-]+\/)?agents\/([a-z0-9][a-z0-9-]{0,63})\/agent\.md$/;
const MAX_BYTES = 256 * 1024;

export function isAgentPath(rel: string): boolean {
  return AGENT_PATH.test(rel.replace(/\\/g, '/'));
}

/** The frontmatter block and the body of an agent file. */
export function splitFrontmatter(text: string): { front: string; body: string } | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*))?$/.exec(text);
  return m ? { front: m[1] ?? '', body: m[2] ?? '' } : null;
}

function scalar(front: string, key: string): string | undefined {
  const m = new RegExp(`^${key}:[ \\t]*(.+)$`, 'm').exec(front);
  const v = m?.[1]?.trim().replace(/^["']|["']$/g, '');
  return v || undefined;
}

function listOf(front: string, key: string): string[] {
  const inline = new RegExp(`^${key}:[ \\t]*\\[(.*)\\]`, 'm').exec(front);
  if (inline) return (inline[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const block = new RegExp(`^${key}:[ \\t]*\\r?\\n((?:[ \\t]+-[^\\n]*\\r?\\n?)+)`, 'm').exec(front);
  if (!block) return [];
  return (block[1] ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^[ \t]*-[ \t]*/, '').trim())
    .filter(Boolean);
}

export function summarizeAgent(rel: string, text: string): AgentFileSummary {
  const folder = AGENT_PATH.exec(rel)?.[1] ?? rel;
  const parts = splitFrontmatter(text);
  const front = parts?.front ?? '';
  return {
    path: rel,
    folder,
    name: scalar(front, 'name') ?? folder,
    description: scalar(front, 'description') ?? '',
    model: scalar(front, 'model'),
    tools: listOf(front, 'tools'),
    hasFrontmatter: parts !== null,
    nameMatchesFolder: (scalar(front, 'name') ?? '') === folder,
  };
}

export function listAgents(root: string): AgentFileSummary[] {
  const found: AgentFileSummary[] = [];
  const scan = (base: string): void => {
    const dir = path.join(root, base, 'agents');
    if (!fs.existsSync(dir)) return;
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const rel = `${base ? `${base}/` : ''}agents/${d.name}/agent.md`;
      const abs = path.join(root, rel);
      if (!isAgentPath(rel) || !fs.existsSync(abs) || fs.lstatSync(abs).isSymbolicLink()) continue;
      found.push(summarizeAgent(rel, fs.readFileSync(abs, 'utf8').slice(0, MAX_BYTES)));
    }
  };
  scan('');
  const wsDir = path.join(root, 'workspaces');
  if (fs.existsSync(wsDir)) {
    for (const d of fs.readdirSync(wsDir, { withFileTypes: true })) {
      if (d.isDirectory() && !d.name.startsWith('.')) scan(`workspaces/${d.name}`);
    }
  }
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

function resolveAgent(root: string, rel: string): string {
  const norm = rel.replace(/\\/g, '/');
  if (!isAgentPath(norm)) throw new Error('Not an agent file');
  const abs = path.resolve(root, norm);
  const rootReal = fs.realpathSync(root);
  let probe = abs;
  while (!fs.existsSync(probe)) probe = path.dirname(probe);
  const real = fs.realpathSync(probe);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) throw new Error('Path is outside the project');
  return abs;
}

export function readAgent(root: string, rel: string): string {
  const abs = resolveAgent(root, rel);
  if (fs.statSync(abs).size > MAX_BYTES) throw new Error('Agent file is too large');
  return fs.readFileSync(abs, 'utf8');
}

/** Save an agent file. Refuses a file whose `name:` does not match its folder: the platform would too. */
export function writeAgent(root: string, rel: string, content: string): void {
  if (Buffer.byteLength(content, 'utf8') > MAX_BYTES) throw new Error('Agent file is too large');
  const abs = resolveAgent(root, rel);
  const s = summarizeAgent(rel.replace(/\\/g, '/'), content);
  if (!s.hasFrontmatter) throw new Error('The file must start with a --- frontmatter block');
  if (!s.nameMatchesFolder) throw new Error(`name: must be "${s.folder}" to match the folder`);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
}

export function agentTemplate(name: string): string {
  return `---\nname: ${name}\ndescription: What this agent does, and when to use it.\nmodel: sonnet\ntools: []\n---\n\nYou are ${name}. Write your instructions here, as to a colleague.\n`;
}

export function createAgent(root: string, base: string, name: string): string {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('Use lowercase letters, digits and dashes');
  const rel = `${base ? `${base}/` : ''}agents/${name}/agent.md`;
  const abs = resolveAgent(root, rel);
  if (fs.existsSync(abs)) throw new Error('An agent with this name already exists');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, agentTemplate(name), 'utf8');
  return rel;
}
