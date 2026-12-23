import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createAgent, isAgentPath, listAgents, readAgent, summarizeAgent, writeAgent } from '../../src/main/files/agent-files';

let root = '';
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-ag-'));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const doc = (name: string) => `---\nname: ${name}\ndescription: "Watches sites"\nmodel: sonnet\ntools:\n  - web\n  - [[price]]\n---\nBody`;

describe('agent files', () => {
  it('parses summary fields, block and inline lists', () => {
    const s = summarizeAgent('agents/w/agent.md', doc('w'));
    expect(s).toMatchObject({ name: 'w', description: 'Watches sites', model: 'sonnet', nameMatchesFolder: true });
    expect(s.tools).toEqual(['web', '[[price]]']);
    expect(summarizeAgent('agents/x/agent.md', '---\nname: x\ntools: [a, b]\n---\n').tools).toEqual(['a', 'b']);
    expect(summarizeAgent('agents/x/agent.md', 'no front').hasFrontmatter).toBe(false);
  });

  it('lists agents at the root and under projects/* (workspaces/* in older repositories)', () => {
    createAgent(root, '', 'alpha');
    createAgent(root, 'projects/p1', 'beta');
    createAgent(root, 'workspaces/old', 'gamma');
    expect(listAgents(root).map((a) => a.path)).toEqual(['agents/alpha/agent.md', 'projects/p1/agents/beta/agent.md', 'workspaces/old/agents/gamma/agent.md']);
  });

  it('only allows agent.md paths and keeps name equal to folder', () => {
    for (const bad of ['agents/../x/agent.md', 'agents/a/other.md', '../agents/a/agent.md', 'src/agent.md', 'agents/A B/agent.md']) {
      expect(isAgentPath(bad), bad).toBe(false);
      expect(() => readAgent(root, bad), bad).toThrow();
    }
    createAgent(root, '', 'a');
    expect(() => writeAgent(root, 'agents/a/agent.md', doc('other'))).toThrow(/match the folder/);
    expect(() => writeAgent(root, 'agents/a/agent.md', 'plain')).toThrow(/frontmatter/);
    writeAgent(root, 'agents/a/agent.md', doc('a'));
    expect(readAgent(root, 'agents/a/agent.md')).toContain('Watches sites');
    expect(() => createAgent(root, '', 'a')).toThrow(/exists/);
    expect(() => createAgent(root, '', 'Bad Name')).toThrow();
  });

  it('refuses a symlinked folder that leaves the project', () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'koder-out-'));
    fs.symlinkSync(out, path.join(root, 'agents'));
    expect(() => createAgent(root, '', 'evil')).toThrow();
    expect(fs.readdirSync(out)).toEqual([]);
    fs.rmSync(out, { recursive: true, force: true });
  });
});
