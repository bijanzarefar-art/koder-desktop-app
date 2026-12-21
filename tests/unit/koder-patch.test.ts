import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { OUTSIDE_ENV, patchCommandsSource } from '../../scripts/patch-koder.mjs';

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

describe('bundled koder patch (outside-sandbox commands in chat)', () => {
  it('lets a headless --yes turn call bash_outside only when the app set the env var', () => {
    const { source, changed } = patchCommandsSource(HEADLESS_BRANCH);
    expect(changed).toBe(true);
    const allow = `if (scope === "outside" && !child && s.headless.yes === true && process.env.${OUTSIDE_ENV} === "1")`;
    expect(source).toContain(allow);
    // Inside the headless branch, after the --yes file-change allow and before the refusal.
    expect(source.indexOf(allow)).toBeGreaterThan(source.indexOf('scope === "changes"'));
    expect(source.indexOf(allow)).toBeLessThan(source.indexOf('const target = typeof file === "string"'));
    expect(OUTSIDE_ENV).toBe('KODER_DESKTOP_OUTSIDE');
  });

  it('is idempotent: a second run changes nothing', () => {
    const once = patchCommandsSource(HEADLESS_BRANCH).source;
    const twice = patchCommandsSource(once);
    expect(twice.changed).toBe(false);
    expect(twice.source).toBe(once);
  });

  it('fails loudly when foldrun moved the headless block (so a bundle cannot ship unpatched)', () => {
    expect(() => patchCommandsSource('if (s.headless) { return deny; }')).toThrow(/headless permission block/);
  });

  it('the staged resources/koder bundle is patched and parses', () => {
    const bundle = path.resolve(__dirname, '../../resources/koder/src/commands.mjs');
    if (!fs.existsSync(bundle)) return; // bundle:koder has not run in this checkout
    const source = fs.readFileSync(bundle, 'utf8');
    expect(source).toContain(`process.env.${OUTSIDE_ENV} === "1"`);
    expect(patchCommandsSource(source).changed).toBe(false);
  });
});
