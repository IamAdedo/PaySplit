import { createWorkerDeps } from './deps';
import { executeDueCycles, scheduleDueCycles } from './scheduler';
import { processFailedPayouts } from './retry';
import { dispatchPendingNotifications } from './notification-dispatcher';
import { processPendingSalaryPayins } from './payin-processor';
import { processPendingManualSplits } from './split-executor';
import { processPendingWalletMovements } from './wallet-movement-processor';
import { startWorkers } from './queue';

async function main(): Promise<void> {
  const deps = createWorkerDeps();

  if (process.argv.includes('--once')) {
    await scheduleDueCycles(deps);
    await executeDueCycles(deps);
    await processFailedPayouts(deps);
    await dispatchPendingNotifications(deps);
    await processPendingSalaryPayins(deps);
    await processPendingManualSplits(deps);
    await processPendingWalletMovements(deps);
    await deps.prisma.$disconnect();
    return;
  }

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
