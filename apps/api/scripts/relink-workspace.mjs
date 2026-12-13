import { existsSync, lstatSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * `materialize-deps.mjs` replaces the workspace symlinks in
 * `apps/api/node_modules/@paysplit` with real copies for the serverless
 * bundle. Vercel restores that directory from the previous deployment's build
 * cache, so `tsc` would compile against stale copies of the workspace
 * packages. Turn any such copy back into a symlink to `packages/<name>`
 * before compiling.
 */
const apiDir = resolve(import.meta.dirname, '..');
const scopeDir = join(apiDir, 'node_modules', '@paysplit');
const packagesDir = resolve(apiDir, '..', '..', 'packages');

if (existsSync(scopeDir)) {
  for (const name of readdirSync(scopeDir)) {
    const entry = join(scopeDir, name);
    const source = join(packagesDir, name);
    if (lstatSync(entry).isSymbolicLink() || !existsSync(source)) {
      continue;
    }
    rmSync(entry, { recursive: true, force: true });
    symlinkSync(relative(scopeDir, source), entry, 'dir');
    console.log(`relinked @paysplit/${name} to the workspace package`);
  }
}
