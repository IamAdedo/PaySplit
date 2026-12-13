import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

/**
 * On Vercel pnpm monorepo builds (services with `root: "apps/api"`), Vercel's
 * NestJS service packager places `apps/api/dist/*` directly at `/var/task/*`
 * without `apps/api/node_modules` or `<repo>/node_modules/.pnpm`, causing
 * `Cannot find module '@nestjs/common'` in `/var/task/app.module.js`.
 *
 * When running inside Vercel (`process.env.VERCEL`) or with `--force`:
 * 1. Materialize dereferenced production packages into `apps/api/node_modules`.
 * 2. Bundle `apps/api/dist/index.js` into a self-contained CJS artifact (with
 *    `.prisma/client` resolved and `argon2/prebuilds` copied into `dist/prebuilds`)
 *    and point `dist/main.js` at `./index.js` so `/var/task/` needs zero external JS
 *    packages at runtime.
 */
const FORCE = process.argv.includes('--force');
if (!process.env.VERCEL && !FORCE) {
  process.exit(0);
}

const apiDir = resolve(import.meta.dirname, '..');
const distDir = join(apiDir, 'dist');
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

function resolveEsbuild() {
  const apiReq = createRequire(join(apiDir, 'package.json'));
  try {
    const tsxPkg = apiReq.resolve('tsx/package.json');
    return createRequire(tsxPkg)('esbuild');
  } catch {
    return apiReq('esbuild');
  }
}

function bundleDistForVercel() {
  const indexEntry = join(distDir, 'index.js');
  if (!existsSync(indexEntry)) {
    throw new Error(`Expected compiled entrypoint at ${indexEntry}`);
  }

  const esbuild = resolveEsbuild();
  const bundledTmp = join(distDir, 'index.bundle.tmp.js');
  const dotPrismaParent = existsSync(join(targetNodeModules, '.prisma'))
    ? targetNodeModules
    : resolvePackageDir(apiDir, '@prisma/client');

  esbuild.buildSync({
    entryPoints: [indexEntry],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    outfile: bundledTmp,
    keepNames: true,
    nodePaths: dotPrismaParent ? [dotPrismaParent] : [],
    external: [
      '@nestjs/microservices',
      '@nestjs/microservices/*',
      '@nestjs/websockets',
      '@nestjs/websockets/*',
      '@nestjs/platform-express',
      '@fastify/multipart',
      '@fastify/static',
      '@fastify/view',
      'class-transformer',
      'class-validator',
      'pg-native',
      'cache-manager',
      'nats',
      'mqtt',
      'kafkajs',
      'amqplib',
      'amqp-connection-manager',
      '@grpc/grpc-js',
      '@grpc/proto-loader',
      'redis',
      'ioredis',
    ],
  });

  renameSync(bundledTmp, indexEntry);

  const argon2Prebuilds = join(targetNodeModules, 'argon2', 'prebuilds');
  if (existsSync(argon2Prebuilds)) {
    const destPrebuilds = join(distDir, 'prebuilds');
    rmSync(destPrebuilds, { recursive: true, force: true });
    cpSync(argon2Prebuilds, destPrebuilds, { recursive: true, dereference: true });
  }

  writeFileSync(
    join(distDir, 'main.js'),
    [
      "'use strict';",
      "const mod = require('./index.js');",
      'module.exports = mod;',
      "if (!process.env.VERCEL && require.main === module && typeof mod.start === 'function') {",
      '  void mod.start();',
      '}',
      '',
    ].join('\n'),
    'utf8',
  );
}

bundleDistForVercel();
