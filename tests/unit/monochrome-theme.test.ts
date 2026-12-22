import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(
  path.resolve(process.cwd(), 'src/renderer/src/styles/globals.css'),
  'utf8',
);

describe('monochrome black-and-white theme', () => {
  it('keeps the base light and dark primary tokens monochrome', () => {
    expect(css).toMatch(/:root\s*\{[^}]*--primary:\s*#18181b;/);
    expect(css).toMatch(/\.dark\s*\{[^}]*--primary:\s*#fafafa;[^}]*--primary-foreground:\s*#09090b;/);
  });

  it('remaps green/emerald utility colours onto neutral zinc so no green accent remains', () => {
    expect(css).toMatch(/--color-emerald-500:\s*#71717a;/);
    expect(css).toMatch(/--color-emerald-600:\s*#52525b;/);
    expect(css).toMatch(/--color-green-500:\s*#71717a;/);
    expect(css).toMatch(/--color-teal-500:\s*#71717a;/);
    expect(css).toMatch(/--color-lime-500:\s*#71717a;/);
  });

  it('has no green hex tokens left in the theme block', () => {
    const greenHexes = ['#16a34a', '#22c55e', '#15803d', '#4ade80', '#0f1713', '#f6f9f7', '#0c1411'];
    for (const hex of greenHexes) {
      expect(css.toLowerCase()).not.toContain(hex);
    }
  });
});
