import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OUTSIDE_ENV,
  patchCommandsSource,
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

const SOURCE = `${HEADLESS_BRANCH}\n${STREAM_FEED}\n`;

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

  it('the staged resources/koder bundle is patched and parses', () => {
    const bundle = path.resolve(__dirname, '../../resources/koder/src/commands.mjs');
    if (!fs.existsSync(bundle)) return; // bundle:koder has not run in this checkout
    const source = fs.readFileSync(bundle, 'utf8');
    expect(source).toContain(`process.env.${OUTSIDE_ENV} === "1"`);
    expect(source).toContain(`process.env.${TOOL_IO_ENV} === "1" && b.input !== undefined`);
    expect(source).toContain(`process.env.${TOOL_IO_ENV} === "1" && b.content !== undefined`);
    expect(patchCommandsSource(source).changed).toBe(false);
  });
});
