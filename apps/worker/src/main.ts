import { createWorkerDeps } from './deps';
import { startWorkers } from './queue';

async function main(): Promise<void> {
  const deps = createWorkerDeps();
  const stop = await startWorkers(deps);

  const shutdown = async (): Promise<void> => {
    await stop();
    await deps.prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

void main();
