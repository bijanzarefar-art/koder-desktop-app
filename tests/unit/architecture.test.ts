import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Architecture rules, checked from the import statements themselves.
 *
 * Dependencies point inwards: shared (types and pure rules) ← main / renderer / preload.
 * The renderer never reaches the main process, Electron or Node; the main process is layered
 * (leaf infrastructure ← application ← IPC controllers ← composition root).
 */
const SRC = path.resolve(__dirname, '../../src');

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

type Import = { spec: string; typeOnly: boolean };
function importsOf(file: string): Import[] {
  const text = fs.readFileSync(file, 'utf8');
  const out: Import[] = [];
  for (const m of text.matchAll(/^\s*(import|export)\s+(type\s+)?[^'"]*?from\s+'([^']+)'/gm)) {
    out.push({ spec: m[3] ?? '', typeOnly: Boolean(m[2]) });
  }
  for (const m of text.matchAll(/^\s*import\s+'([^']+)'/gm)) out.push({ spec: m[1] ?? '', typeOnly: false });
  return out;
}

/** The layer a file belongs to, e.g. `shared`, `renderer`, `main/db`, `main/index`. */
function layerOfFile(file: string): string {
  const rel = path.relative(SRC, file).split(path.sep);
  if (rel[0] === 'main') return rel.length > 2 ? `main/${rel[1]}` : 'main/index';
  return rel[0] ?? '';
}

/** The layer an import lands in, or `ext:<name>` for a package or Node builtin. */
function layerOfImport(file: string, spec: string): string | null {
  if (spec.startsWith('@shared')) return 'shared';
  if (spec.startsWith('@renderer')) return 'renderer';
  if (spec.startsWith('.')) return layerOfFile(path.resolve(path.dirname(file), spec) + '.ts');
  return `ext:${spec.replace(/^node:/, 'node:')}`;
}

const files = walk(SRC);
const graph = files.map((file) => ({
  file,
  rel: path.relative(SRC, file).split(path.sep).join('/'),
  layer: layerOfFile(file),
  imports: importsOf(file).map((i) => ({ ...i, layer: layerOfImport(file, i.spec) })),
}));

const isNodeOrNative = (l: string | null) =>
  l !== null && (l.startsWith('ext:node:') || l === 'ext:electron' || l === 'ext:better-sqlite3' || l === 'ext:node-pty' || l === 'ext:croner');

function violations(layer: string, allowed: (l: string) => boolean): string[] {
  return graph
    .filter((g) => g.layer === layer)
    .flatMap((g) =>
      g.imports
        .filter((i) => i.layer !== null && i.layer !== layer && !allowed(i.layer))
        .map((i) => `${g.rel} imports ${i.spec} (${i.layer})`),
    );
}

describe('dependency rule', () => {
  it('shared holds types and pure rules: it imports nothing from the apps, Electron or Node', () => {
    expect(violations('shared', () => false)).toEqual([]);
  });

  it('the renderer talks to the main process only through the typed preload API', () => {
    expect(violations('renderer', (l) => l === 'shared' || (l.startsWith('ext:') && !isNodeOrNative(l)))).toEqual([]);
  });

  it('the preload imports only shared and Electron', () => {
    expect(violations('preload', (l) => l === 'shared' || l === 'ext:electron')).toEqual([]);
  });

  // For each main layer, the layers it may depend on (besides shared and packages).
  const MAIN_MAY_USE: Record<string, string[]> = {
    'main/ports': [],
    'main/db': ['main/ports'],
    'main/security': [],
    'main/cloud': ['main/security'],
    'main/files': ['main/ports'],
    'main/status': [],
    'main/updater': [],
    'main/koder': ['main/files', 'main/ports', 'main/security'],
    'main/scheduler': ['main/koder', 'main/ports', 'main/security'],
    'main/tray': ['main/ports', 'main/scheduler'],
    'main/terminal': ['main/koder', 'main/ports'],
    'main/ipc': ['main/cloud', 'main/db', 'main/files', 'main/koder', 'main/ports', 'main/scheduler', 'main/security', 'main/terminal'],
  };
  for (const [layer, may] of Object.entries(MAIN_MAY_USE)) {
    it(`${layer} depends only on ${may.length ? may.join(', ') : 'shared'}`, () => {
      expect(
        violations(layer, (l) => l === 'shared' || may.includes(l) || (l.startsWith('ext:') && !l.startsWith('ext:@renderer'))),
      ).toEqual([]);
    });
  }

  it('only the composition root (main/index) imports the IPC controllers', () => {
    const offenders = graph.filter((g) => g.layer !== 'main/index' && g.imports.some((i) => i.layer === 'main/ipc' && g.layer !== 'main/ipc'));
    expect(offenders.map((g) => g.rel)).toEqual([]);
  });

  it('the renderer and shared never import the main process', () => {
    const offenders = graph.filter((g) => (g.layer === 'renderer' || g.layer === 'shared') && g.imports.some((i) => i.layer?.startsWith('main')));
    expect(offenders.map((g) => g.rel)).toEqual([]);
  });
});

describe('the renderer gets the main-process API injected', () => {
  it('only the composition root (main.tsx) and api/ApiContext.tsx touch window.koderApi', () => {
    const users = graph
      .filter((g) => g.layer === 'renderer' && !['renderer/src/main.tsx', 'renderer/src/api/ApiContext.tsx'].includes(g.rel))
      .filter((g) => fs.readFileSync(g.file, 'utf8').includes('window.koderApi'))
      .map((g) => g.rel);
    expect(users).toEqual([]);
  });
});

describe('remembered choices sit behind one module', () => {
  it('only lib/preferences.ts touches localStorage', () => {
    const users = graph
      .filter((g) => g.layer === 'renderer' && g.rel !== 'renderer/src/lib/preferences.ts')
      .filter((g) => fs.readFileSync(g.file, 'utf8').includes('localStorage'))
      .map((g) => g.rel);
    expect(users).toEqual([]);
  });
});

describe('pure rules stay pure', () => {
  // (main/koder/diff-engine.ts is not here yet: it runs git and reads files; its diff maths is still mixed in.)
  // These hold the product's rules (stream parsing, diffs, permission gate, deploy guards, resource
  // limits). They run with no disk, process, Electron or database, so they can be tested in a blink.
  const PURE = [
    'main/koder/stream-parser.ts',
    'main/koder/permission-gate.ts',
    'main/koder/deploy-ops.ts',
    'main/koder/diff-compute.ts',
    'main/files/agent-format.ts',
    'main/files/eval-format.ts',
    'main/files/coder-format.ts',
    'main/files/skill-paths.ts',
    'main/files/folder-registry.ts',
    'shared/resources.ts',
    'renderer/src/lib/comforts.ts',
  'renderer/src/lib/session-selection.ts',
  'renderer/src/lib/panel-size.ts',
  'renderer/src/lib/terminal-input.ts',
  'renderer/src/features/chat/live-stream.ts',
  'renderer/src/features/chat/slash-commands.ts',
  ];
  for (const rel of PURE) {
    it(`${rel} imports no Node, Electron or database`, () => {
      const g = graph.find((x) => x.rel === rel);
      expect(g, `${rel} exists`).toBeTruthy();
      expect(g!.imports.filter((i) => isNodeOrNative(i.layer)).map((i) => i.spec)).toEqual([]);
      expect(g!.imports.filter((i) => i.layer === 'main/db' && !i.typeOnly).map((i) => i.spec)).toEqual([]);
    });
  }
});

/**
 * Known debts. Each number is a ceiling that may only go down: when a refactor lowers it, lower the
 * ceiling in the same change. A test fails when the count rises, and when it falls without the ceiling.
 */
describe('architecture debts (ratchet)', () => {
  it('application code names the concrete SQLite repository class instead of a port', () => {
    const users = graph
      .filter((g) => g.layer !== 'main/index' && g.layer !== 'main/db')
      .filter((g) => g.imports.some((i) => i.layer === 'main/db'))
      .map((g) => g.rel)
      .filter((r) => !r.startsWith('main/ipc/'));
    expect(users.length).toBe(DEBT.repositoryUsers);
  });

  it('IPC controllers touch the disk and the OS themselves', () => {
    const users = graph
      .filter((g) => g.layer === 'main/ipc')
      .filter((g) => g.imports.some((i) => i.layer === 'ext:node:fs' || i.layer === 'ext:node:os'))
      .map((g) => g.rel);
    expect(users.length).toBe(DEBT.ipcDiskUsers);
  });
});

const DEBT = { repositoryUsers: 0, ipcDiskUsers: 0 };
