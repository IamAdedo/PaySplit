import { Queue, Worker } from 'bullmq';

import type { WorkerDeps } from './deps';
import { executeDueCycles, scheduleDueCycles } from './scheduler';
import { processFailedPayouts } from './retry';
import { reconcileDaily } from './reconciliation';
import { executeCycle } from './executor';
import { dispatchPendingNotifications } from './notification-dispatcher';
import { processPendingSalaryPayins } from './payin-processor';
import { processPendingManualSplits } from './split-executor';
import { processPendingWalletMovements } from './wallet-movement-processor';

export const CYCLE_QUEUE = 'cycles';

export type QueueJob =
  | { name: 'scheduler-tick' }
  | { name: 'executor-tick' }
  | { name: 'retry-payouts' }
  | { name: 'execute-cycle'; data: { cycleId: string } };

function redisConnection(): { host: string; port: number; password?: string; db?: number } {
  const url = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
  const connection: { host: string; port: number; password?: string; db?: number } = {
    host: url.hostname,
    port: Number(url.port || 6379),
  };
  if (url.password) {
    connection.password = decodeURIComponent(url.password);
  }
  if (url.pathname.length > 1) {
    connection.db = Number(url.pathname.slice(1));
  }
  return connection;
}

/** Starts the BullMQ worker and the repeatable scheduler/executor/retry jobs. */
export async function startWorkers(deps: WorkerDeps): Promise<() => Promise<void>> {
  if (!process.env.REDIS_URL) {
    console.warn('[AI Studio] REDIS_URL not set — worker running without BullMQ/Redis');
    return async () => undefined;
  }

  const connection = redisConnection();
  const queue = new Queue(CYCLE_QUEUE, { connection });

  await queue.upsertJobScheduler('scheduler-tick', { every: 60_000 }, { name: 'scheduler-tick' });
  await queue.upsertJobScheduler('executor-tick', { every: 15_000 }, { name: 'executor-tick' });
  await queue.upsertJobScheduler('retry-payouts', { every: 60_000 }, { name: 'retry-payouts' });
  await queue.upsertJobScheduler(
    'reconcile-daily',
    { every: 24 * 60 * 60_000 },
    { name: 'reconcile-daily' },
  );
  await queue.upsertJobScheduler(
    'dispatch-notifications',
    { every: 60_000 },
    { name: 'dispatch-notifications' },
  );
  await queue.upsertJobScheduler('process-payins', { every: 60_000 }, { name: 'process-payins' });
  await queue.upsertJobScheduler(
    'process-manual-splits',
    { every: 15_000 },
    { name: 'process-manual-splits' },
  );
  await queue.upsertJobScheduler(
    'process-wallet-movements',
    { every: 30_000 },
    { name: 'process-wallet-movements' },
  );

  const worker = new Worker(
    CYCLE_QUEUE,
    async (job) => {
      switch (job.name) {
        case 'scheduler-tick':
          return scheduleDueCycles(deps);
        case 'executor-tick':
          return executeDueCycles(deps);
        case 'retry-payouts':
          return processFailedPayouts(deps);
        case 'reconcile-daily':
          return reconcileDaily(deps);
        case 'dispatch-notifications':
          return dispatchPendingNotifications(deps);
        case 'process-payins':
          return processPendingSalaryPayins(deps);
        case 'process-manual-splits':
          return processPendingManualSplits(deps);
        case 'process-wallet-movements':
          return processPendingWalletMovements(deps);
        case 'execute-cycle': {
          const data = job.data as { cycleId: string };
          return executeCycle(deps, data.cycleId);
        }
        default:
          throw new Error(`unknown job ${job.name}`);
      }
    },
    { connection },
  );

  return async () => {
    await worker.close();
    await queue.close();
  };
}
