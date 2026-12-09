#!/usr/bin/env node
// Starts the fake provider and API, runs the load smoke against a read endpoint,
// then shuts both servers down. Usage: node scripts/run-load-smoke.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const root = process.cwd();
const env = {
  ...process.env,
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://paysplit:paysplit@localhost:5432/paysplit_dev',
  JWT_ACCESS_SECRET: 'load-smoke-secret',
  FIELD_ENCRYPTION_KEY: 'load-smoke-field-key',
  FAKE_PROVIDER_URL: 'http://127.0.0.1:4010',
  PORT: '4000',
};

const children = [];
function start(args, childEnv = env) {
  const child = spawn(process.execPath, args, { cwd: root, env: childEnv, stdio: 'ignore' });
  children.push(child);
  return child;
}

async function waitFor(url) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await sleep(500);
  }
  throw new Error(`server did not become ready: ${url}`);
}

try {
  start(['apps/fake-provider/dist/server.js'], { ...env, PORT: '4010' });
  await waitFor('http://127.0.0.1:4010/health');

  start(['apps/api/dist/main.js']);
  await waitFor('http://127.0.0.1:4000/v1/health');

  const load = spawn(
    process.execPath,
    ['scripts/load-smoke.mjs', 'http://127.0.0.1:4000/v1/banks'],
    { cwd: root, env, stdio: 'inherit' },
  );
  process.exitCode = await new Promise((resolve) => load.on('exit', resolve));
} finally {
  for (const child of children) {
    child.kill();
  }
}
