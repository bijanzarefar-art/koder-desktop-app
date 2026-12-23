import fs from 'node:fs';
import path from 'node:path';
import type { AgentFileSummary } from '../../shared/types';
import { agentTemplate, AGENT_NAME, isAgentPath, summarizeAgent } from './agent-format';

export { agentTemplate, isAgentPath, splitFrontmatter, summarizeAgent } from './agent-format';

const MAX_BYTES = 256 * 1024;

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
  // foldrun repositories made before the rename keep their projects in workspaces/.
  for (const parent of ['projects', 'workspaces']) {
    const parentDir = path.join(root, parent);
    if (!fs.existsSync(parentDir)) continue;
    for (const d of fs.readdirSync(parentDir, { withFileTypes: true })) {
      if (d.isDirectory() && !d.name.startsWith('.')) scan(`${parent}/${d.name}`);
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

export function createAgent(root: string, base: string, name: string): string {
  if (!AGENT_NAME.test(name)) throw new Error('Use lowercase letters, digits and dashes');
  const rel = `${base ? `${base}/` : ''}agents/${name}/agent.md`;
  const abs = resolveAgent(root, rel);
  if (fs.existsSync(abs)) throw new Error('An agent with this name already exists');
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, agentTemplate(name), 'utf8');
  return rel;
}
