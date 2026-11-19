import { ProductionBatch, Worker } from '../types';

export function isDemoWorker(worker?: Pick<Worker, 'name'> | null): boolean {
  return /^ready box(?:\s+\d+)?$/i.test(worker?.name.trim() || '');
}

export function assertNewLabourWorkerEligible(worker?: Pick<Worker, 'name'> | null): void {
  if (isDemoWorker(worker)) throw new Error('Demo workers cannot receive new labour entries. Their historical records are preserved.');
}

/** Only active, genuine Worker Master records may be assigned to a new production run. */
export function getActiveProductionWorkers(workers: Worker[]): Worker[] {
  return workers
    .filter((worker) => worker.active && !isDemoWorker(worker))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

/** Resolve a selection only by its immutable worker ID; names are display text. */
export function getSelectedProductionWorker(workers: Worker[], workerId: string): Worker | undefined {
  return workers.find((worker) => worker.id === workerId && worker.active);
}

/**
 * Restore the saved ID when editing. Older batches may contain only a name; a
 * unique exact-name match can recover its ID, otherwise a legacy placeholder
 * keeps the old name visible until the user chooses an active worker.
 */
export function getSavedProductionWorkerId(
  batch: Pick<ProductionBatch, 'id' | 'karigarId' | 'karigarName'>,
  workers: Worker[],
): string {
  if (batch.karigarId) return batch.karigarId;

  const savedName = batch.karigarName?.trim().toLocaleLowerCase();
  if (!savedName) return '';

  const matches = workers.filter((worker) => worker.name.trim().toLocaleLowerCase() === savedName);
  return matches.length === 1 && matches[0] ? matches[0].id : `legacy:${batch.id}`;
}
