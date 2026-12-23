import type { AgentFileSummary } from '../../shared/types';

/** Reading an agent file's text: no disk. */

export const AGENT_PATH = /^(?:(?:projects|workspaces)\/[A-Za-z0-9._-]+\/)?agents\/([a-z0-9][a-z0-9-]{0,63})\/agent\.md$/;
export const AGENT_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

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

export function agentTemplate(name: string): string {
  return `---\nname: ${name}\ndescription: What this agent does, and when to use it.\nmodel: sonnet\ntools: []\n---\n\nYou are ${name}. Write your instructions here, as to a colleague.\n`;
}
