import { ProductionBatch, WageRecord, Worker } from '../types';

export interface WorkerLabourBalance {
  key: string;
  workerId?: string;
  workerName: string;
  isKnownWorker: boolean;
  isUnassigned: boolean;
  productionBatchCount: number;
  boxesProduced: number;
  labourEarned: number;
  wagePaymentsPaid: number;
  advancesPaid: number;
  remainingPayable: number;
  creditBalance: number;
}

export interface LabourPayrollReport {
  workers: WorkerLabourBalance[];
  totalLabourEarned: number;
  totalLabourPaid: number;
  totalAdvances: number;
  totalPendingPayable: number;
  totalCreditBalance: number;
}

type MutableBalance = Omit<WorkerLabourBalance, 'remainingPayable' | 'creditBalance'>;

const UNASSIGNED_KEY = 'unassigned';
const amount = (value: number | undefined) => Number.isFinite(value) ? Number(value) : 0;
const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;

/**
 * Builds a read-only labour ledger. Production labour is never inserted into
 * wages; paid wage and advance records only reduce the calculated payable.
 */
export function calculateLabourPayroll(
  workers: Worker[],
  productionBatches: ProductionBatch[],
  wages: WageRecord[],
): LabourPayrollReport {
  const rows = new Map<string, MutableBalance>();
  const workersById = new Map(workers.map((worker) => [worker.id, worker]));

  const ensureWorkerRow = (workerId: string, fallbackName?: string) => {
    const key = `worker:${workerId}`;
    const existing = rows.get(key);
    if (existing) return existing;

    const master = workersById.get(workerId);
    const row: MutableBalance = {
      key,
      workerId,
      workerName: master?.name || fallbackName || 'Worker not in Master',
      isKnownWorker: Boolean(master),
      isUnassigned: false,
      productionBatchCount: 0,
      boxesProduced: 0,
      labourEarned: 0,
      wagePaymentsPaid: 0,
      advancesPaid: 0,
    };
    rows.set(key, row);
    return row;
  };

  workers.forEach((worker) => ensureWorkerRow(worker.id, worker.name));

  productionBatches.forEach((batch) => {
    if ((batch as any).status === 'CANCELLED') return;
    let row: MutableBalance;

    if (batch.karigarId) {
      row = ensureWorkerRow(batch.karigarId, batch.karigarName);
    } else {
      const savedName = batch.karigarName?.trim();
      const exactMatches = savedName
        ? workers.filter((worker) => worker.name.trim() === savedName)
        : [];

      if (exactMatches.length === 1 && exactMatches[0]) {
        row = ensureWorkerRow(exactMatches[0].id, exactMatches[0].name);
      } else {
        let unassigned = rows.get(UNASSIGNED_KEY);
        if (!unassigned) {
          unassigned = {
            key: UNASSIGNED_KEY,
            workerName: 'Unassigned Worker Labour',
            isKnownWorker: false,
            isUnassigned: true,
            productionBatchCount: 0,
            boxesProduced: 0,
            labourEarned: 0,
            wagePaymentsPaid: 0,
            advancesPaid: 0,
          };
          rows.set(UNASSIGNED_KEY, unassigned);
        }
        row = unassigned;
      }
    }

    row.productionBatchCount += 1;
    row.boxesProduced = roundMoney(row.boxesProduced + amount(batch.quantityProduced));
    row.labourEarned = roundMoney(row.labourEarned + amount(batch.totalLabourCost));
  });

  wages.forEach((wage) => {
    const row = ensureWorkerRow(wage.workerId, wage.workerName);
    if (wage.status !== 'PAID') return;

    if (wage.type === 'WAGE_PAYMENT') {
      row.wagePaymentsPaid = roundMoney(row.wagePaymentsPaid + amount(wage.amount));
    } else if (wage.type === 'ADVANCE') {
      row.advancesPaid = roundMoney(row.advancesPaid + amount(wage.amount));
    }
  });

  const balances = Array.from(rows.values()).map((row): WorkerLabourBalance => {
    const netPayable = roundMoney(row.labourEarned - row.wagePaymentsPaid - row.advancesPaid);
    return {
      ...row,
      remainingPayable: Math.max(0, netPayable),
      creditBalance: Math.max(0, roundMoney(-netPayable)),
    };
  }).sort((a, b) => {
    if (a.isUnassigned) return 1;
    if (b.isUnassigned) return -1;
    if (a.isKnownWorker !== b.isKnownWorker) return a.isKnownWorker ? -1 : 1;
    return a.workerName.localeCompare(b.workerName, 'en', { sensitivity: 'base' });
  });

  return {
    workers: balances,
    totalLabourEarned: roundMoney(balances.reduce((sum, row) => sum + row.labourEarned, 0)),
    totalLabourPaid: roundMoney(balances.reduce((sum, row) => sum + row.wagePaymentsPaid, 0)),
    totalAdvances: roundMoney(balances.reduce((sum, row) => sum + row.advancesPaid, 0)),
    totalPendingPayable: roundMoney(balances.reduce((sum, row) => sum + row.remainingPayable, 0)),
    totalCreditBalance: roundMoney(balances.reduce((sum, row) => sum + row.creditBalance, 0)),
  };
}
