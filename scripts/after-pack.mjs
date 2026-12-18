import fs from 'node:fs';
import path from 'node:path';

export default async function afterPack(context) {
  const srcKoder = path.resolve(process.cwd(), 'resources', 'koder');
  if (!fs.existsSync(path.join(srcKoder, 'bin', 'koder.mjs'))) {
    throw new Error(`Missing staged koder bundle at ${srcKoder}. Run pnpm bundle:koder first.`);
  }

  const resourcesDir =
    context.electronPlatformName === 'darwin'
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          'Contents',
          'Resources',
        )
      : path.join(context.appOutDir, 'resources');

  const destKoder = path.join(resourcesDir, 'koder');
  fs.rmSync(destKoder, { recursive: true, force: true });
  fs.cpSync(srcKoder, destKoder, {
    recursive: true,
    dereference: true,
    force: true,
  });

  const entryCheck = path.join(destKoder, 'bin', 'koder.mjs');
  const corePkgCheck = path.join(destKoder, 'node_modules', '@foldrun', 'core', 'package.json');
  if (!fs.existsSync(entryCheck) || !fs.existsSync(corePkgCheck)) {
    throw new Error(
      `Packaged koder verification failed: entry=${fs.existsSync(entryCheck)} core=${fs.existsSync(corePkgCheck)}`,
    );
  }
  console.log(`afterPack: verified koder + node_modules/@foldrun/core at ${destKoder}`);
}
