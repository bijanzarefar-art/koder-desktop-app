import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  OUTSIDE_ENV,
  patchCodeSessionSource,
  patchCommandsSource,
  patchCoreEngineCommonSource,
  patchCoreEngineLoopSource,
  TOOL_IO_ENV,
} from '../../scripts/patch-koder.mjs';

const HEADLESS_BRANCH = [
  '      if (s.headless) {',
  '        if (scope === "changes" && !child && s.headless.yes === true) {',
  '          return { behavior: /** @type {const} */ ("allow"), updatedInput: input };',
  '        }',
  '        const target = typeof file === "string" ? file : undefined;',
  '        if (!child && target !== undefined && !inside) {',
  '          if (FILE_CHANGES.has(name)) return denied;',
  '        }',
  '        return { behavior: /** @type {const} */ ("deny"), message: "no one to ask" };',
  '      }',
].join('\n');

const STREAM_FEED = [
  '  const result = (b, now, t) => {',
  '    out({ type: "tool", text: o.tool, call: b.tool_use_id, ms: Math.max(0, now - o.at), ...(failed ? { error: true } : {}), t }, step);',
  '  };',
  '  const call = (b, now, t) => {',
  '    open.set(b.id, { tool: String(b.name), at: now });',
  '    out({ type: "tool", text: String(b.name), call: b.id, t }, step);',
  '  };',
].join('\n');

const GATEWAY_RUNS = [
  'function latestServerTools(header) {',
  '  for (const type of header.split(",").map(x => x.trim())) {',
  '    const name = /^([a-z_]+)_\\d{8}$/.exec(type)?.[1];',
  '    if (name && !name.startsWith("foldrun_")) latest.set(name, type);',
  '  }',
  '}',
].join('\n');

const SERVER_TOOLS_FOR = [
  '  const [second, web, docs] = await Promise.all([secondToolsFor(s, gateway, w1), webServerToolsFor(s, gateway, w2), docsToolFor(s, gateway, w3)]);',
  '  why.push(...w1, ...w2, ...w3);',
  '  return [...web, ...docs, ...second];',
].join('\n');

const WEB_TOOLS_FOR = [
  '/** @param {any} s @param {{ url: string, key: string } | null} gateway @param {string[]} why @returns {Promise<{ type: string, name: string }[]>} */',
  'async function webServerToolsFor(s, gateway, why) {',
].join('\n');

const SOURCE = `${HEADLESS_BRANCH}\n${STREAM_FEED}\n${GATEWAY_RUNS}\n${SERVER_TOOLS_FOR}\n${WEB_TOOLS_FOR}\n`;

const CORE_COMMON = `    const ok = { web_search: /^web_search_\\d{8}$/, web_fetch: /^web_fetch_\\d{8}$/, web_browse: /^web_browse_20251125$/ };\n`;

const CORE_LOOP = [
  '        ...(announced !== null ? { serverTools: announced.split(",").map((x) => x.trim()).filter((x) => /^[a-z_]+_\\d{8}$/.test(x)) } : {}),',
  '    const searchEnabled = options.toolSearch !== false',
  '        && !(Array.isArray(options.disallowedTools) && options.disallowedTools.includes(SEARCH_NAME));',
  '    // Server tools first (FOL-304): the cache mark stays on the last client tool.',
  '    const tools = [',
  '        ...(o.serverTools ?? []),',
  '        ...o.tools.map((t, i) => ({',
  '            name: t.name,',
  '            description: t.description,',
  '            input_schema: t.input_schema,',
  '            ...(i === o.tools.length - 1 ? mark : {}),',
  '        })),',
  '    ];',
].join('\n');

describe('bundled koder patches (outside-sandbox commands and tool input/output in chat)', () => {
  it('lets a headless --yes turn call bash_outside only when the app set the env var', () => {
    const { source, changed } = patchCommandsSource(SOURCE);
    expect(changed).toBe(true);
    const allow = `if (scope === "outside" && !child && s.headless.yes === true && process.env.${OUTSIDE_ENV} === "1")`;
    expect(source).toContain(allow);
    // Inside the headless branch, after the --yes file-change allow and before the refusal.
    expect(source.indexOf(allow)).toBeGreaterThan(source.indexOf('scope === "changes"'));
    expect(source.indexOf(allow)).toBeLessThan(source.indexOf('const target = typeof file === "string"'));
    expect(OUTSIDE_ENV).toBe('KODER_DESKTOP_OUTSIDE');
  });

  it('carries a local tool call\'s input and result\'s output only when the app set the env var', () => {
    const { source } = patchCommandsSource(SOURCE);
    expect(TOOL_IO_ENV).toBe('KODER_DESKTOP_TOOL_IO');
    expect(source).toContain(
      `text: String(b.name), call: b.id, t, ...(process.env.${TOOL_IO_ENV} === "1" && b.input !== undefined ? { io: { input: b.input } } : {}) }, step);`,
    );
    expect(source).toContain(
      `...(failed ? { error: true } : {}), ...(process.env.${TOOL_IO_ENV} === "1" && b.content !== undefined ? { io: { output: b.content } } : {}), t }, step);`,
    );
    // The call line still sends tool and call; the result line still sends tool, call, ms and error.
    expect(source).toContain('text: String(b.name), call: b.id');
    expect(source).toContain('ms: Math.max(0, now - o.at)');
  });

  it('is idempotent: a second run changes nothing', () => {
    const once = patchCommandsSource(SOURCE).source;
    const twice = patchCommandsSource(once);
    expect(twice.changed).toBe(false);
    expect(twice.source).toBe(once);
  });

  it('fails loudly when foldrun moved the headless block (so a bundle cannot ship unpatched)', () => {
    expect(() => patchCommandsSource('if (s.headless) { return deny; }')).toThrow(/headless permission block|outside-sandbox commands/);
  });

  it('fails loudly when foldrun moved the local stream feed', () => {
    expect(() => patchCommandsSource(HEADLESS_BRANCH)).toThrow(/tool call input/);
  });

  it('fails loudly when foldrun moved the server tools code or the core engine', () => {
    expect(() => patchCommandsSource(`${HEADLESS_BRANCH}\n${STREAM_FEED}\n`)).toThrow(/server-tool names with digits/);
    expect(() => patchCoreEngineCommonSource('export function serverToolsOf() {}')).toThrow(/tool_search server tool type/);
    expect(() => patchCoreEngineLoopSource('export function buildRequest() {}')).toThrow(/server-tool header names with digits/);
  });
});

describe('bundled koder patches (Anthropic tool search)', () => {
  it('keeps server-tool names with digits and offers tool_search when the gateway runs it', () => {
    const { source } = patchCommandsSource(SOURCE);
    expect(source).toContain('const name = /^([a-z][a-z0-9_]*)_\\d{8}$/.exec(type)?.[1];');
    expect(source).toContain('const toolSearch = await toolSearchToolsFor(s, gateway, w1);');
    expect(source).toContain('return [...web, ...docs, ...second, ...toolSearch];');
    expect(source).toContain('async function toolSearchToolsFor(s, gateway, why) {');
    expect(source).toContain('const m = /^(tool_search(?:_tool_(?:bm25|regex))?)_\\d{8}$/.exec(t);');
  });

  it('offers only one tool_search server tool when the gateway lists both regex and bm25', async () => {
    const patched = patchCommandsSource(SOURCE).source;
    const start = patched.indexOf('async function toolSearchToolsFor(');
    const end = patched.indexOf('async function webServerToolsFor(', start);
    const load = (disallowed: string[]) =>
      new Function(
        'askGateway',
        'otherToolsOff',
        `${patched.slice(start, end)}\nreturn toolSearchToolsFor;`,
      )(async () => undefined, async () => new Set(disallowed)) as (
        s: { gatewayRuns: string[] },
        gateway: { url: string } | null,
        why: string[],
      ) => Promise<Array<{ type: string; name: string }>>;

    const runs = ['web_search_20250305', 'tool_search_tool_regex_20251119', 'tool_search_tool_bm25_20251119'];
    const gateway = { url: 'https://api.foldrun.io' };
    expect(await load([])({ gatewayRuns: runs }, gateway, [])).toEqual([
      { type: 'tool_search_tool_regex_20251119', name: 'tool_search_tool_regex' },
    ]);
    expect(await load(['tool_search_tool_regex'])({ gatewayRuns: runs }, gateway, [])).toEqual([
      { type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' },
    ]);
    expect(await load(['tool_search'])({ gatewayRuns: runs }, gateway, [])).toEqual([]);
  });

  it('patches the code session so a tool search shows its regex', () => {
    const source = '  if (n === "web_fetch" || n === "web_browse" || n === "file_extract") return str(q.url);\n  return str(q.query) || str(q.url);\n';
    const r = patchCodeSessionSource(source);
    expect(r.changed).toBe(true);
    expect(r.source).toContain(
      'if (n === "tool_search_tool_regex" || n === "tool_search_tool_bm25" || n === "tool_search") return str(q.regex) || str(q.query);',
    );
    expect(patchCodeSessionSource(r.source).changed).toBe(false);
  });

  it('patches the core engine: tool_search types, header filter and deferred client tools', () => {
    const common = patchCoreEngineCommonSource(CORE_COMMON);
    expect(common.changed).toBe(true);
    expect(common.source).toContain('tool_search_tool_bm25: /^tool_search_tool_bm25(?:_\\d{8})?$/');
    expect(common.source).toContain('tool_search_tool_regex: /^tool_search_tool_regex(?:_\\d{8})?$/');
    expect(patchCoreEngineCommonSource(common.source).changed).toBe(false);

    const loop = patchCoreEngineLoopSource(CORE_LOOP);
    expect(loop.changed).toBe(true);
    expect(loop.source).toContain('/^[a-z][a-z0-9_]*_\\d{8}$/.test(x)');
    expect(loop.source).toContain('const LOADED_ALWAYS = new Set(["Read", "Write", "Edit", "Bash", "Glob", "Grep"]);');
    expect(loop.source).toContain('...(deferred(t) ? { defer_loading: true } : {}),');
    // The engine's own client-side tool_search steps aside when the gateway offers Anthropic's server tool.
    expect(loop.source).toContain(
      '&& !(o.serverTools ?? []).some((t) => t && typeof t.name === "string" && t.name.startsWith("tool_search"));',
    );
    expect(patchCoreEngineLoopSource(loop.source).changed).toBe(false);
  });

  it('the staged bundle is patched, parses, and its engine accepts tool_search and defers other tools', async () => {
    const dir = path.resolve(__dirname, '../../resources/koder');
    const files = [
      'src/commands.mjs',
      'src/code-session.mjs',
      'node_modules/@foldrun/core/dist/src/engine-common.js',
      'node_modules/@foldrun/core/dist/src/engine-loop.js',
    ].map((rel) => path.join(dir, ...rel.split('/')));
    if (!files.every((f) => fs.existsSync(f))) return; // bundle:koder has not run in this checkout
    const [commands, session, common, loop] = files.map((f) => fs.readFileSync(f, 'utf8'));
    expect(commands).toContain('toolSearchToolsFor');
    expect(session).toContain('tool_search_tool_regex');
    expect(patchCommandsSource(commands).changed).toBe(false);
    expect(patchCodeSessionSource(session).changed).toBe(false);
    expect(patchCoreEngineCommonSource(common).changed).toBe(false);
    expect(patchCoreEngineLoopSource(loop).changed).toBe(false);

    const engine = await import(pathToFileURL(files[3]).href);
    const accepted = engine.serverToolsOf([{ type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' }]);
    expect(accepted).toEqual([{ type: 'tool_search_tool_bm25_20251119', name: 'tool_search_tool_bm25' }]);
    const build = (serverTools: unknown[]) => engine.buildRequest(
      {
        model: 'claude-sonnet-5-6',
        systemPrompt: 'x',
        env: {},
        serverTools,
        tools: [
          { name: 'Read', description: 'r', input_schema: { type: 'object' } },
          { name: 'web', description: 'w', input_schema: { type: 'object' } },
        ],
      },
      [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    );
    const req = build(accepted);
    const web = req.tools.find((t: { name?: string }) => t.name === 'web');
    const read = req.tools.find((t: { name?: string }) => t.name === 'Read');
    expect(web?.defer_loading).toBe(true);
    expect(read?.defer_loading).toBeUndefined();
    // The API refuses a tool with both: the cache mark sits on the last tool that is not deferred.
    expect(web?.cache_control).toBeUndefined();
    expect(read?.cache_control).toEqual({ type: 'ephemeral' });
    const plain = build([]);
    expect(plain.tools.at(-1)).toMatchObject({ name: 'web', cache_control: { type: 'ephemeral' } });
    expect(plain.tools.at(-1).defer_loading).toBeUndefined();
  });
});
