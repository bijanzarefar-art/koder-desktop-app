#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_PATTERN = /\b(GPL|AGPL|LGPL|SSPL|EUPL|OSL|CPL)\b/i;
const ALLOWED_PATTERN = /\b(MIT|Apache-2\.0|Apache 2\.0|BSD|ISC|0BSD|CC0-1\.0|CC-BY-4\.0|Unlicense|Python-2\.0|BlueOak-1\.0\.0|MPL-2\.0|WTFPL|Zlib)\b/i;

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const directDeps = {
  ...(pkg.dependencies ?? {}),
  ...(pkg.devDependencies ?? {}),
};

const violations = [];
const warnings = [];

for (const depName of Object.keys(directDeps)) {
  const pkgJsonPath = path.join(root, 'node_modules', depName, 'package.json');
  if (!fs.existsSync(pkgJsonPath)) {
    warnings.push(`${depName}: package.json not found in node_modules`);
    continue;
  }
  const depPkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const license =
    typeof depPkg.license === 'string'
      ? depPkg.license
      : typeof depPkg.license?.type === 'string'
        ? depPkg.license.type
        : Array.isArray(depPkg.licenses)
          ? depPkg.licenses.map((l) => l.type ?? String(l)).join(' OR ')
          : 'UNKNOWN';

  if (FORBIDDEN_PATTERN.test(license)) {
    violations.push(`${depName}: forbidden license "${license}"`);
  } else if (!ALLOWED_PATTERN.test(license)) {
    warnings.push(`${depName}: unrecognized license "${license}"`);
  }
}

// Scan transitive node_modules for copyleft licenses
const nmDir = path.join(root, 'node_modules');
function walkNodeModules(dir, depth = 0) {
  if (depth > 4 || !fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === '.bin') continue;
    if (entry.name.startsWith('@')) {
      walkNodeModules(path.join(dir, entry.name), depth + 1);
      continue;
    }
    const pkgPath = path.join(dir, entry.name, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const lic = typeof meta.license === 'string' ? meta.license : meta.license?.type ?? '';
        if (FORBIDDEN_PATTERN.test(lic) && !ALLOWED_PATTERN.test(lic)) {
          violations.push(`${meta.name ?? entry.name}: forbidden transitive license "${lic}"`);
        }
      } catch {
        // ignore malformed transitive metadata
      }
    }
  }
}

walkNodeModules(path.join(nmDir, '.pnpm'));
walkNodeModules(nmDir);

if (warnings.length > 0) {
  console.warn('License warnings:\n' + warnings.map((w) => `  - ${w}`).join('\n'));
}

if (violations.length > 0) {
  console.error('License check FAILED:\n' + violations.map((v) => `  - ${v}`).join('\n'));
  process.exit(1);
}

console.log(`License check passed for ${Object.keys(directDeps).length} direct dependencies (0 copyleft violations).`);
