#!/usr/bin/env node
/**
 * Koder Desktop's patches on the bundled koder CLI (the installed foldrun package).
 *
 * A scripted turn (stream-json, how the app runs a chat) has nobody to ask, and koder leaves
 * the input and output of local tool calls out of its stream-json lines. Two opt-in patches,
 * both off unless the app sets their env var for a chat turn:
 *
 * 1. KODER_DESKTOP_OUTSIDE=1 — a headless turn with `--yes` may call `bash_outside` (a command
 *    outside koder's sandbox: ssh, the local network, …). Without the patch koder refuses it with
 *    "This turn runs from a script with no one to ask". The project setting
 *    ProjectRecord.allowOutsideSandbox controls the env var. Every such call is an ordinary
 *    tool call in the turn, so the chat shows its command and output.
 *
 * 2. KODER_DESKTOP_TOOL_IO=1 — the local stream-json events carry each tool call's input and
 *    each tool result's output (`input` / `output`, from localStreamFeed's io), so a tool row in
 *    the chat can be opened to see them. The app keeps a redacted, clipped preview.
 *
 * 3. Anthropic tool search (always on): a gateway that lists a tool_search server tool in its
 *    `foldrun-server-tools` header (GET /v1/models) gets it offered in `tools`, and the client
 *    tools beyond the core coding set go in with `defer_loading: true` so the model loads them
 *    only when tool search returns their tool_reference. The named type carries digits
 *    (tool_search_tool_bm25_20251119), which the old name filters dropped, and @foldrun/core's
 *    serverToolsOf refused. Patched in src/commands.mjs, src/code-session.mjs and the bundled
 *    @foldrun/core engine (engine-common.js, engine-loop.js).
 *
 * Everything else koder refuses in a scripted turn stays refused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Must match OUTSIDE_SANDBOX_ENV / CHAT_TOOL_IO_ENV in src/main/koder/permission-gate.ts. */
export const OUTSIDE_ENV = 'KODER_DESKTOP_OUTSIDE';
export const TOOL_IO_ENV = 'KODER_DESKTOP_TOOL_IO';

/** The first lines of the headless refusal branch in src/commands.mjs (the anchor is unique). */
const OUTSIDE_ANCHOR = `        const target = typeof file === "string" ? file : undefined;
        if (!child && target !== undefined && !inside) {`;

const OUTSIDE_ALLOW = `        // Koder Desktop: the person let this project's chat run commands outside the sandbox
        // (ssh, this computer's network); the app sets ${OUTSIDE_ENV}=1 for it. Only bash_outside
        // (scope "outside") comes here, and only with --yes, as file changes inside the folder do.
        if (scope === "outside" && !child && s.headless.yes === true && process.env.${OUTSIDE_ENV} === "1") {
          return { behavior: /** @type {const} */ ("allow"), updatedInput: input };
        }
`;

/** localStreamFeed's tool call line: the call's input (the block's input) travels with it when the env says so. */
const CALL_ANCHOR = `    out({ type: "tool", text: String(b.name), call: b.id, t }, step);`;
const CALL_PATCH = `    out({ type: "tool", text: String(b.name), call: b.id, t, ...(process.env.${TOOL_IO_ENV} === "1" && b.input !== undefined ? { io: { input: b.input } } : {}) }, step);`;

/** localStreamFeed's tool result line: the result's output (the block's content) travels with it when the env says so. */
const RESULT_ANCHOR = `    out({ type: "tool", text: o.tool, call: b.tool_use_id, ms: Math.max(0, now - o.at), ...(failed ? { error: true } : {}), t }, step);`;
const RESULT_PATCH = `    out({ type: "tool", text: o.tool, call: b.tool_use_id, ms: Math.max(0, now - o.at), ...(failed ? { error: true } : {}), ...(process.env.${TOOL_IO_ENV} === "1" && b.content !== undefined ? { io: { output: b.content } } : {}), t }, step);`;

/** latestServerTools: the Gateway's `foldrun-server-tools` header, one dated type per tool. */
const GATEWAY_RUNS_ANCHOR = `    const name = /^([a-z_]+)_\\d{8}$/.exec(type)?.[1];`;
const GATEWAY_RUNS_PATCH = `    // Koder Desktop: a tool's name may carry digits (tool_search_tool_bm25_20251119), so its type is kept.
    const name = /^([a-z][a-z0-9_]*)_\\d{8}$/.exec(type)?.[1];`;

/** serverToolsFor: the server tools a turn offers, web + docs + second + tool search. */
const SERVER_TOOLS_ANCHOR = `  const [second, web, docs] = await Promise.all([secondToolsFor(s, gateway, w1), webServerToolsFor(s, gateway, w2), docsToolFor(s, gateway, w3)]);
  why.push(...w1, ...w2, ...w3);
  return [...web, ...docs, ...second];`;

const SERVER_TOOLS_PATCH = `  const [second, web, docs] = await Promise.all([secondToolsFor(s, gateway, w1), webServerToolsFor(s, gateway, w2), docsToolFor(s, gateway, w3)]);
  // Koder Desktop: tool_search (Anthropic's sixth server tool) is offered wherever the gateway runs it, with no web
  // grant needed — it finds the tools sent deferred (defer_loading), not only the web's.
  const toolSearch = await toolSearchToolsFor(s, gateway, w1);
  why.push(...w1, ...w2, ...w3);
  return [...web, ...docs, ...second, ...toolSearch];`;

/** webServerToolsFor's doc + signature: toolSearchToolsFor sits right before it. */
const WEB_TOOLS_ANCHOR = `/** @param {any} s @param {{ url: string, key: string } | null} gateway @param {string[]} why @returns {Promise<{ type: string, name: string }[]>} */
async function webServerToolsFor(s, gateway, why) {`;

const TOOL_SEARCH_FN = `/**
 * Anthropic's tool search server tool (Koder Desktop): tool_search_tool_regex_YYYYMMDD, tool_search_tool_bm25_YYYYMMDD
 * (or tool_search_YYYYMMDD). Offered when the gateway lists one, so the model can find the tools sent with defer_loading.
 * disallowedTools naming tool_search (or the exact name) turns it off.
 * @param {any} s @param {{ url: string, key: string } | null} gateway @param {string[]} why @returns {Promise<{ type: string, name: string }[]>}
 */
async function toolSearchToolsFor(s, gateway, why) {
  if (!gateway) return [];
  await askGateway(s, gateway, why);
  if (!Array.isArray(s.gatewayRuns)) return [];
  const offOther = await otherToolsOff(s);
  /** @type {{ type: string, name: string }[]} */
  const found = [];
  for (const t of s.gatewayRuns) {
    const m = /^(tool_search(?:_tool_(?:bm25|regex))?)_\\d{8}$/.exec(t);
    if (!m || offOther.has("*") || offOther.has(m[1]) || offOther.has("tool_search")) continue;
    found.push({ type: t, name: m[1] });
  }
  // The API answers 400 ("a request may name each server tool once") when the gateway's regex and bm25
  // tool_search are both sent, so one is offered: regex, else the first the gateway runs.
  const pick = found.find((x) => x.name === "tool_search_tool_regex") ?? found[0];
  return pick ? [pick] : [];
}

${WEB_TOOLS_ANCHOR}`;

/** code-session.mjs: serverToolSubject shows the regex of a tool search like the query of a web search. */
const SERVER_SUBJECT_ANCHOR = `  if (n === "web_fetch" || n === "web_browse" || n === "file_extract") return str(q.url);
  return str(q.query) || str(q.url);`;
const SERVER_SUBJECT_PATCH = `  if (n === "web_fetch" || n === "web_browse" || n === "file_extract") return str(q.url);
  // Koder Desktop: tool_search shows what it searched for (a regex or a query).
  if (n === "tool_search_tool_regex" || n === "tool_search_tool_bm25" || n === "tool_search") return str(q.regex) || str(q.query);
  return str(q.query) || str(q.url);`;

/** @foldrun/core engine-common.js serverToolsOf: the known server tool types, now with tool_search (dated or plain). */
const CORE_SERVER_TOOLS_ANCHOR = `    const ok = { web_search: /^web_search_\\d{8}$/, web_fetch: /^web_fetch_\\d{8}$/, web_browse: /^web_browse_20251125$/ };`;
const CORE_SERVER_TOOLS_PATCH = `    // Koder Desktop: Anthropic's tool_search server tool, dated or plain, is a known type like web_search.
    const ok = { web_search: /^web_search_\\d{8}$/, web_fetch: /^web_fetch_\\d{8}$/, web_browse: /^web_browse_20251125$/, tool_search: /^tool_search(?:_\\d{8})?$/, tool_search_tool_bm25: /^tool_search_tool_bm25(?:_\\d{8})?$/, tool_search_tool_regex: /^tool_search_tool_regex(?:_\\d{8})?$/ };`;

/** @foldrun/core engine-loop.js: the gateway header read again on each model response. */
const CORE_HEADER_ANCHOR = `        ...(announced !== null ? { serverTools: announced.split(",").map((x) => x.trim()).filter((x) => /^[a-z_]+_\\d{8}$/.test(x)) } : {}),`;
const CORE_HEADER_PATCH = `        // Koder Desktop: digits inside a tool's name (tool_search_tool_bm25_20251119) keep the announced type.
        ...(announced !== null ? { serverTools: announced.split(",").map((x) => x.trim()).filter((x) => /^[a-z][a-z0-9_]*_\\d{8}$/.test(x)) } : {}),`;

/** @foldrun/core engine-loop.js foldrunQuery: the engine's own client-side ToolSearch steps aside when the gateway offers
 *  Anthropic's tool_search server tool, so the model has one search tool. */
const CORE_LOCAL_SEARCH_ANCHOR = `    const searchEnabled = options.toolSearch !== false
        && !(Array.isArray(options.disallowedTools) && options.disallowedTools.includes(SEARCH_NAME));`;
const CORE_LOCAL_SEARCH_PATCH = `    // Koder Desktop — Anthropic's tool search: a gateway tool_search server tool replaces the engine's local one.
    const searchEnabled = options.toolSearch !== false
        && !(Array.isArray(options.disallowedTools) && options.disallowedTools.includes(SEARCH_NAME))
        && !(o.serverTools ?? []).some((t) => t && typeof t.name === "string" && t.name.startsWith("tool_search"));`;

/** @foldrun/core engine-loop.js buildRequest: defer the client tools beyond the core coding set when tool search is on. */
const CORE_BUILD_TOOLS_ANCHOR = `    // Server tools first (FOL-304): the cache mark stays on the last client tool.
    const tools = [
        ...(o.serverTools ?? []),
        ...o.tools.map((t, i) => ({
            name: t.name,
            description: t.description,
            input_schema: t.input_schema,
            ...(i === o.tools.length - 1 ? mark : {}),
        })),
    ];`;
const CORE_BUILD_TOOLS_PATCH = `    // Koder Desktop — Anthropic's tool search: when the gateway offers a tool_search server tool, the client tools
    // beyond the core coding set go in deferred (defer_loading) and are loaded only when tool search returns them.
    const toolSearch = (o.serverTools ?? []).some((t) => t && typeof t.name === "string" && t.name.startsWith("tool_search"));
    const LOADED_ALWAYS = new Set(["Read", "Write", "Edit", "Bash", "Glob", "Grep"]);
    const deferred = (t) => toolSearch && !LOADED_ALWAYS.has(t.name);
    // Server tools first (FOL-304): the cache mark stays on the last client tool that is not deferred; the API answers
    // 400 to a tool with both defer_loading and cache_control.
    const marked = o.tools.findLastIndex((t) => !deferred(t));
    const tools = [
        ...(o.serverTools ?? []),
        ...o.tools.map((t, i) => ({
            name: t.name,
            description: t.description,
            input_schema: t.input_schema,
            ...(deferred(t) ? { defer_loading: true } : {}),
            ...(i === marked ? mark : {}),
        })),
    ];`;

/** Replace `anchor` with `replacement` once; a missing anchor throws (foldrun moved the code). */
function patchOnce(source, name, anchor, replacement, file = 'src/commands.mjs') {
  if (source.includes(replacement)) return { source, changed: false };
  const at = source.indexOf(anchor);
  if (at === -1) {
    throw new Error(
      `koder patch (${name}): its anchor was not found in ${file} — foldrun changed; update scripts/patch-koder.mjs`,
    );
  }
  return { source: source.slice(0, at) + replacement + source.slice(at + anchor.length), changed: true };
}

function applyAll(source, file, patches) {
  let out = source;
  let changed = false;
  for (const [name, anchor, replacement] of patches) {
    const r = patchOnce(out, name, anchor, replacement, file);
    out = r.source;
    changed = changed || r.changed;
  }
  return { source: out, changed };
}

/**
 * The patched source and whether it changed. Applying it twice is a no-op; a source without an
 * anchor throws, so a foldrun upgrade that moves the code fails the bundle instead of shipping
 * an unpatched koder.
 */
export function patchCommandsSource(source) {
  return applyAll(source, 'src/commands.mjs', [
    ['outside-sandbox commands', OUTSIDE_ANCHOR, OUTSIDE_ALLOW + OUTSIDE_ANCHOR],
    ['tool call input', CALL_ANCHOR, CALL_PATCH],
    ['tool result output', RESULT_ANCHOR, RESULT_PATCH],
    ['server-tool names with digits', GATEWAY_RUNS_ANCHOR, GATEWAY_RUNS_PATCH],
    ['tool_search offered', SERVER_TOOLS_ANCHOR, SERVER_TOOLS_PATCH],
    ['tool_search builder', WEB_TOOLS_ANCHOR, TOOL_SEARCH_FN],
  ]);
}

export function patchCodeSessionSource(source) {
  return applyAll(source, 'src/code-session.mjs', [['tool_search subject', SERVER_SUBJECT_ANCHOR, SERVER_SUBJECT_PATCH]]);
}

export function patchCoreEngineCommonSource(source) {
  return applyAll(source, 'node_modules/@foldrun/core/dist/src/engine-common.js', [
    ['tool_search server tool type', CORE_SERVER_TOOLS_ANCHOR, CORE_SERVER_TOOLS_PATCH],
  ]);
}

export function patchCoreEngineLoopSource(source) {
  return applyAll(source, 'node_modules/@foldrun/core/dist/src/engine-loop.js', [
    ['server-tool header names with digits', CORE_HEADER_ANCHOR, CORE_HEADER_PATCH],
    ['local tool search off when the gateway runs tool_search', CORE_LOCAL_SEARCH_ANCHOR, CORE_LOCAL_SEARCH_PATCH],
    ['defer client tools for tool search', CORE_BUILD_TOOLS_ANCHOR, CORE_BUILD_TOOLS_PATCH],
  ]);
}

/** Patch one bundled koder directory: its CLI sources and the bundled @foldrun/core engine. */
export function patchKoderDir(dir) {
  const targets = [
    ['src/commands.mjs', patchCommandsSource],
    ['src/code-session.mjs', patchCodeSessionSource],
    ['node_modules/@foldrun/core/dist/src/engine-common.js', patchCoreEngineCommonSource],
    ['node_modules/@foldrun/core/dist/src/engine-loop.js', patchCoreEngineLoopSource],
  ];
  let first = null;
  let changed = false;
  const files = [];
  for (const [rel, patch] of targets) {
    const file = path.join(dir, ...rel.split('/'));
    if (!fs.existsSync(file)) {
      throw new Error(`koder patch: ${file} is missing — run pnpm bundle:koder from a complete foldrun package`);
    }
    const before = fs.readFileSync(file, 'utf8');
    const r = patch(before);
    if (r.changed) fs.writeFileSync(file, r.source);
    changed = changed || r.changed;
    files.push(file);
    if (!first) first = file;
  }
  return { file: first, changed, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(process.cwd(), 'resources', 'koder');
  const { files, changed } = patchKoderDir(dir);
  console.log(`${changed ? 'Patched' : 'Already patched'}: ${files.length} files in ${dir}`);
}
