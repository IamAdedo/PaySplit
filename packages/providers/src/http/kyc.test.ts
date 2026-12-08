import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HttpKycProvider } from './kyc';

type Received = { path: string; body: Record<string, unknown> };

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

let server: ReturnType<typeof createServer>;
let baseUrl: string;
let provider: HttpKycProvider;
const received: Received[] = [];
let failNext = false;

beforeAll(async () => {
  server = createServer((request, response) => {
    void (async () => {
      const raw = await readBody(request);
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      received.push({ path: request.url ?? '', body });

      if (failNext) {
        response.writeHead(500);
        response.end('boom');
        return;
      }

      response.writeHead(200, { 'content-type': 'application/json' });
      if (request.url === '/kyc/bvn') {
        response.end(
          JSON.stringify({ verified: true, legal_name: 'SALARIED SOLA', reference: 'r1' }),
        );
      } else if (request.url === '/kyc/nin') {
        response.end(JSON.stringify({ verified: false, legal_name: null, reference: 'r2' }));
      } else {
        response.end(JSON.stringify({ matched: true, score: 0.95 }));
      }
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}/`;
  provider = new HttpKycProvider({ baseUrl });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('HttpKycProvider', () => {
  it('verifies a BVN and maps the response', async () => {
    const result = await provider.verifyBvn({ bvn: '12345678901' });
    expect(result).toEqual({ verified: true, legalName: 'SALARIED SOLA', reference: 'r1' });
    expect(received.at(-1)).toEqual({ path: '/kyc/bvn', body: { bvn: '12345678901' } });
  });

  it('maps a failed NIN verification', async () => {
    const result = await provider.verifyNin({ nin: '10987654321' });
    expect(result).toEqual({ verified: false, legalName: null, reference: 'r2' });
  });

  it('matches names with the provider', async () => {
    const result = await provider.matchName({
      firstName: 'Salaried',
      lastName: 'Sola',
      bvn: '12345678901',
    });
    expect(result).toEqual({ matched: true, score: 0.95 });
    expect(received.at(-1)?.body).toEqual({
      first_name: 'Salaried',
      last_name: 'Sola',
      bvn: '12345678901',
    });
  });

  it('throws when the provider responds with an error', async () => {
    failNext = true;
    await expect(provider.verifyBvn({ bvn: '12345678901' })).rejects.toThrow(/status 500/);
    failNext = false;
  });
});
