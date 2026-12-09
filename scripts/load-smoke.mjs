#!/usr/bin/env node
// Dependency-free load smoke test for read endpoints (N1).
// Usage: node scripts/load-smoke.mjs [url]
const url = process.argv[2] ?? 'http://127.0.0.1:4000/v1/health';
const concurrency = Number(process.env.LOAD_CONCURRENCY ?? 100);
const durationMs = Number(process.env.LOAD_DURATION_MS ?? 10_000);
const p95BudgetMs = Number(process.env.LOAD_P95_BUDGET_MS ?? 400);

const latencies = [];
let errors = 0;
let requests = 0;
const deadline = Date.now() + durationMs;

async function virtualUser() {
  while (Date.now() < deadline) {
    const started = performance.now();
    try {
      const response = await fetch(url);
      await response.arrayBuffer();
      if (!response.ok) errors += 1;
    } catch {
      errors += 1;
    }
    latencies.push(performance.now() - started);
    requests += 1;
  }
}

await Promise.all(Array.from({ length: concurrency }, () => virtualUser()));

latencies.sort((a, b) => a - b);
const percentile = (p) =>
  latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] ?? 0;
const summary = {
  url,
  concurrency,
  durationMs,
  requests,
  errors,
  rps: Number((requests / (durationMs / 1000)).toFixed(1)),
  p50Ms: Number(percentile(50).toFixed(1)),
  p95Ms: Number(percentile(95).toFixed(1)),
  p99Ms: Number(percentile(99).toFixed(1)),
  p95BudgetMs,
};
console.log(JSON.stringify(summary, null, 2));

if (errors > 0) {
  console.error(`load smoke failed: ${errors} request errors`);
  process.exit(1);
}
if (summary.p95Ms > p95BudgetMs) {
  console.error(`load smoke failed: p95 ${summary.p95Ms}ms exceeds budget ${p95BudgetMs}ms`);
  process.exit(1);
}
