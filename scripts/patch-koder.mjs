#!/usr/bin/env node
/**
 * Koder Desktop's patch on the bundled koder CLI (foldrun 61.1.1).
 *
 * A scripted turn (stream-json, how the app runs a chat) has nobody to ask, so koder refuses
 * `bash_outside` — a command outside its sandbox: ssh, a server on the local network, … — with
 * "This turn runs from a script with no one to ask". The app's per-project setting
 * "run commands outside the sandbox in chat" (WorkspaceRecord.allowOutsideSandbox) sets
 * KODER_DESKTOP_OUTSIDE=1 on the chat process; this patch lets that turn's `bash_outside` call
 * through, under the same --yes check koder uses for file changes inside the folder. Every such
 * call is an ordinary tool call in the turn, so the chat shows its command and output.
 *
 * Everything else koder refuses in a scripted turn stays refused.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Must match OUTSIDE_SANDBOX_ENV in src/main/koder/permission-gate.ts. */
export const OUTSIDE_ENV = 'KODER_DESKTOP_OUTSIDE';

/** The first lines of the headless refusal branch in src/commands.mjs (the anchor is unique). */
const ANCHOR = `        const target = typeof file === "string" ? file : undefined;
        if (!child && target !== undefined && !inside) {`;

const ALLOW = `        // Koder Desktop: the person let this project's chat run commands outside the sandbox
        // (ssh, this computer's network); the app sets ${OUTSIDE_ENV}=1 for it. Only bash_outside
        // (scope "outside") comes here, and only with --yes, as file changes inside the folder do.
        if (scope === "outside" && !child && s.headless.yes === true && process.env.${OUTSIDE_ENV} === "1") {
          return { behavior: /** @type {const} */ ("allow"), updatedInput: input };
        }
`;

/**
 * The patched source and whether it changed. Applying it twice is a no-op; a source without the
 * anchor throws, so a foldrun upgrade that moves the code fails the bundle instead of shipping
 * an unpatched koder.
 */
export function patchCommandsSource(source) {
  if (source.includes(`process.env.${OUTSIDE_ENV}`)) return { source, changed: false };
  const at = source.indexOf(ANCHOR);
  if (at === -1) {
    throw new Error(
      'koder patch: the headless permission block was not found in src/commands.mjs — foldrun changed; update scripts/patch-koder.mjs',
    );
  }
  return { source: source.slice(0, at) + ALLOW + source.slice(at), changed: true };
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
