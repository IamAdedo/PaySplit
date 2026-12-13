#!/usr/bin/env node
// Scans tracked files for common secret patterns (PRD S13).
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PATTERNS = [
  { name: 'AWS access key', regex: /AKIA[0-9A-Z]{16}/ },
  { name: 'private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Paystack live key', regex: /sk_live_[0-9a-zA-Z]{16,}/ },
  { name: 'GitHub token', regex: /gh[pousr]_[A-Za-z0-9]{30,}/ },
  {
    name: 'secret assignment',
    regex: /(?:SECRET|PRIVATE_KEY|API_KEY)\s*[:=]\s*['"][A-Za-z0-9/+=_-]{24,}['"]/,
  },
];

// Values that are obviously placeholders or test-only.
const ALLOWLIST = /replace-with|dev-|test-|example|placeholder|localhost|rfc \d+ test vector/i;

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const findings = [];
for (const file of files) {
  let content;
  try {
    if (statSync(file).size > 1_000_000) continue;
    content = readFileSync(file);
  } catch {
    continue;
  }
  if (content.includes(0)) continue; // binary

  const lines = content.toString('utf8').split('\n');
  for (const [index, line] of lines.entries()) {
    for (const pattern of PATTERNS) {
      if (pattern.regex.test(line) && !ALLOWLIST.test(line)) {
        findings.push(`${file}:${index + 1}: possible ${pattern.name}`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error('Potential secrets found:');
  for (const finding of findings) console.error(` - ${finding}`);
  process.exit(1);
}
console.log(`Secret scan passed (${files.length} tracked files).`);
