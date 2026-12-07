import { buildApp } from './app';

const port = Number(process.env.PORT ?? 4010);
const app = buildApp({ logger: true });

app.listen({ port, host: '0.0.0.0' }).catch((error: unknown) => {
  app.log.error(error);
  process.exit(1);
});
