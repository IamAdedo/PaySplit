import { createServer } from 'node:http';

// Placeholder health server for app containers until their real frameworks
// (NestJS, BullMQ worker, Next.js, Fastify fake provider) are wired up in
// T2.1, T2.2, T2.7 and T3.1.
const service = process.env.SERVICE ?? 'app';
const port = Number(process.env.PORT ?? 3000);

const server = createServer((request, response) => {
  if (request.url === '/health' || request.url === '/healthz') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ status: 'ok', service }));
    return;
  }
  response.writeHead(404, { 'content-type': 'application/json' });
  response.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(port, () => {
  console.log(`${service} placeholder listening on ${port}`);
});
