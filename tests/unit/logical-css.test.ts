import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN_PHYSICAL_CLASSES =
  /(?:^|[\s"'`])(?:ml|mr|pl|pr|left|right|text-left|text-right|border-l|border-r|rounded-l|rounded-r)(?:-[^\s"'`]+)?(?=$|[\s"'`])/g;

function collectRendererFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRendererFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Tailwind v4 logical CSS enforcement', () => {
  it('uses logical directional utilities instead of physical left/right classes across renderer source', () => {
    const rendererDir = path.resolve(process.cwd(), 'src/renderer/src');
    const files = collectRendererFiles(rendererDir);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (line.includes('rtl-allow-physical')) return;
        const matches = line.match(FORBIDDEN_PHYSICAL_CLASSES);
        if (matches) {
          violations.push(`${path.relative(process.cwd(), file)}:${idx + 1} -> ${matches.join(', ').trim()}`);
        }
      });
    }

    expect(violations).toEqual([]);
  });
});
