import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * On Vercel pnpm monorepo builds (services with `root: "apps/api"`), runtime
 * packages in `apps/api/node_modules` are symlinks into `<repo>/node_modules/.pnpm`
 * or hoisted outside `apps/api`. When Vercel packages `apps/api` into `/var/task`,
 * external symlinks/hoisted modules can be omitted, causing `Cannot find module '@nestjs/common'`.
 *
 * When running inside Vercel (`process.env.VERCEL`), materialize every production
 * dependency of `@paysplit/api` (plus Prisma's generated `.prisma` client) as
 * real dereferenced directories inside `apps/api/node_modules`.
 */
const FORCE = process.argv.includes('--force');
if (!process.env.VERCEL && !FORCE) {
  process.exit(0);
}

const apiDir = resolve(import.meta.dirname, '..');
const targetNodeModules = join(apiDir, 'node_modules');
const rootPkg = JSON.parse(readFileSync(join(apiDir, 'package.json'), 'utf8'));

function findPackageRoot(resolvedEntryPath, pkgName) {
  const parts = pkgName.split('/');
  let dir = dirname(resolvedEntryPath);
  while (dir !== dirname(dir)) {
    const pkgJsonPath = join(dir, 'package.json');
    if (existsSync(pkgJsonPath)) {
      try {
        const parsed = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
        if (parsed.name === pkgName) {
          return dir;
        }
      } catch {
        // Ignore malformed package.json while walking up.
      }
    }
    const suffix = join(...parts);
    if (dir.endsWith(suffix) && existsSync(pkgJsonPath)) {
      return dir;
    }
    dir = dirname(dir);
  }
  return null;
}

function resolvePackageDir(fromDir, pkgName) {
  const req = createRequire(join(fromDir, 'package.json'));
  try {
    const pkgJson = req.resolve(`${pkgName}/package.json`);
    return realpathSync(dirname(pkgJson));
  } catch {
    try {
      const entry = req.resolve(pkgName);
      const found = findPackageRoot(realpathSync(entry), pkgName);
      return found ? realpathSync(found) : null;
    } catch {
      return null;
    }
  }
}

function copyPackage(srcDir, destDir) {
  if (existsSync(destDir)) {
    const stat = lstatSync(destDir);
    if (!stat.isSymbolicLink() && realpathSync(destDir) === srcDir) {
      return;
    }
    rmSync(destDir, { recursive: true, force: true });
  }
  mkdirSync(dirname(destDir), { recursive: true });
  cpSync(srcDir, destDir, {
    recursive: true,
    dereference: true,
    filter: (src) => {
      if (src === srcDir) return true;
      const rel = src.slice(srcDir.length + 1);
      return !(
        rel === 'node_modules' ||
        rel.startsWith('node_modules/') ||
        rel.startsWith('node_modules\\')
      );
    },
  });
}

function findPrismaRuntimeDir(prismaClientRealDir) {
  const candidates = [
    join(dirname(dirname(prismaClientRealDir)), '.prisma'),
    join(apiDir, 'node_modules', '.prisma'),
    join(resolve(apiDir, '..', '..'), 'node_modules', '.prisma'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return realpathSync(candidate);
    }
  }
  return null;
}

const topLevelPlaced = new Map(); // pkgName -> version
const visited = new Set(); // `${realPkgDir}::${scopeNodeModules}`

function walk(fromDir, scopeNodeModules, pkgNames) {
  for (const pkgName of pkgNames) {
    const realDir = resolvePackageDir(fromDir, pkgName);
    if (!realDir) continue;

    const visitKey = `${realDir}::${scopeNodeModules}`;
    if (visited.has(visitKey)) continue;
    visited.add(visitKey);

    const pkgJson = JSON.parse(readFileSync(join(realDir, 'package.json'), 'utf8'));
    const version = String(pkgJson.version ?? '0.0.0');

    let destDir;
    const topVersion = topLevelPlaced.get(pkgName);
    if (!topVersion || topVersion === version) {
      topLevelPlaced.set(pkgName, version);
      destDir = join(targetNodeModules, ...pkgName.split('/'));
    } else {
      destDir = join(scopeNodeModules, ...pkgName.split('/'));
    }

    copyPackage(realDir, destDir);

    if (pkgName === '@prisma/client') {
      const prismaDir = findPrismaRuntimeDir(realDir);
      if (prismaDir) {
        copyPackage(prismaDir, join(targetNodeModules, '.prisma'));
      }
    }

    const nextDeps = new Set([
      ...Object.keys(pkgJson.dependencies ?? {}),
      ...Object.keys(pkgJson.optionalDependencies ?? {}),
      ...Object.keys(pkgJson.peerDependencies ?? {}),
    ]);
    if (nextDeps.size > 0) {
      walk(realDir, join(destDir, 'node_modules'), [...nextDeps]);
    }
  }
}

const initialDeps = [
  ...Object.keys(rootPkg.dependencies ?? {}),
  ...Object.keys(rootPkg.optionalDependencies ?? {}),
];
walk(apiDir, targetNodeModules, initialDeps);
