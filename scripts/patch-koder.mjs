#!/usr/bin/env node
/**
 * Koder Desktop's patches on the bundled koder CLI (foldrun 61.1.1).
 *
 * A scripted turn (stream-json, how the app runs a chat) has nobody to ask, and koder leaves
 * the input and output of local tool calls out of its stream-json lines. Two opt-in patches,
 * both off unless the app sets their env var for a chat turn:
 *
 * 1. KODER_DESKTOP_OUTSIDE=1 — a headless turn with `--yes` may call `bash_outside` (a command
 *    outside koder's sandbox: ssh, the local network, …). Without the patch koder refuses it with
 *    "This turn runs from a script with no one to ask". The project setting
 *    WorkspaceRecord.allowOutsideSandbox controls the env var. Every such call is an ordinary
 *    tool call in the turn, so the chat shows its command and output.
 *
 * 2. KODER_DESKTOP_TOOL_IO=1 — the local stream-json events carry each tool call's input and
 *    each tool result's output (`input` / `output`, from localStreamFeed's io), so a tool row in
 *    the chat can be opened to see them. The app keeps a redacted, clipped preview.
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

/** Replace `anchor` with `replacement` once; a missing anchor throws (foldrun moved the code). */
function patchOnce(source, name, anchor, replacement) {
  if (source.includes(replacement)) return { source, changed: false };
  const at = source.indexOf(anchor);
  if (at === -1) {
    throw new Error(
      `koder patch (${name}): its anchor was not found in src/commands.mjs — foldrun changed; update scripts/patch-koder.mjs`,
    );
  }
  return { source: source.slice(0, at) + replacement + source.slice(at + anchor.length), changed: true };
}

/**
 * The patched source and whether it changed. Applying it twice is a no-op; a source without an
 * anchor throws, so a foldrun upgrade that moves the code fails the bundle instead of shipping
 * an unpatched koder.
 */
export function patchCommandsSource(source) {
  let out = source;
  let changed = false;
  for (const [name, anchor, replacement] of [
    ['outside-sandbox commands', OUTSIDE_ANCHOR, OUTSIDE_ALLOW + OUTSIDE_ANCHOR],
    ['tool call input', CALL_ANCHOR, CALL_PATCH],
    ['tool result output', RESULT_ANCHOR, RESULT_PATCH],
  ]) {
    const r = patchOnce(out, name, anchor, replacement);
    out = r.source;
    changed = changed || r.changed;
  }
  return { source: out, changed };
}

/** Patch one bundled koder directory (its src/commands.mjs). */
export function patchKoderDir(dir) {
  const file = path.join(dir, 'src', 'commands.mjs');
  const before = fs.readFileSync(file, 'utf8');
  const { source, changed } = patchCommandsSource(before);
  if (changed) fs.writeFileSync(file, source);
  return { file, changed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(process.cwd(), 'resources', 'koder');
  const { file, changed } = patchKoderDir(dir);
  console.log(`${changed ? 'Patched' : 'Already patched'}: ${file}`);
}
