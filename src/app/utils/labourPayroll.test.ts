import { describe, expect, it } from 'vitest';
import { ProductionBatch, WageRecord, Worker } from '../types';
import { calculateLabourPayroll } from './labourPayroll';

const worker = (id: string, name: string): Worker => ({
  id, userId: 'owner-1', name, role: 'SUPERVISOR', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01',
});

const batch = (id: string, labour: number, boxes: number, workerId?: string, workerName?: string): ProductionBatch => ({
  id, userId: 'owner-1', batchNumber: id, date: '2026-11-14', productId: 'product-1', productName: 'Sweet Box',
  quantityProduced: boxes, ...(workerId ? { karigarId: workerId } : {}), ...(workerName ? { karigarName: workerName } : {}), totalLabourCost: labour, totalMaterialCost: 0,
  unitCost: 0, createdAt: '2026-11-14',
});

const wage = (id: string, workerId: string, type: WageRecord['type'], value: number, status: WageRecord['status'] = 'PAID'): WageRecord => ({
  id, userId: 'owner-1', workerId, workerName: workerId, date: '2026-11-14', type, amount: value, status, createdAt: '2026-11-14',
});

describe('worker-wise labour payable', () => {
  it('calculates multiple workers, partial paid wages, paid advances, credits, and excludes pending payments', () => {
    const report = calculateLabourPayroll(
      [worker('w-1', 'Amit'), worker('w-2', 'Zoya')],
      [batch('b-1', 100, 100, 'w-1', 'Amit'), batch('b-2', 50.5, 200, 'w-1', 'Amit'), batch('b-3', 75, 50, 'w-2', 'Zoya')],
      [wage('pay-1', 'w-1', 'WAGE_PAYMENT', 50), wage('adv-1', 'w-1', 'ADVANCE', 20), wage('pending-1', 'w-1', 'WAGE_PAYMENT', 100, 'PENDING'), wage('pay-2', 'w-2', 'WAGE_PAYMENT', 100)],
    );

    const amit = report.workers.find((row) => row.workerId === 'w-1');
    const zoya = report.workers.find((row) => row.workerId === 'w-2');
    expect(amit).toMatchObject({ productionBatchCount: 2, boxesProduced: 300, labourEarned: 150.5, wagePaymentsPaid: 50, advancesPaid: 20, remainingPayable: 80.5, creditBalance: 0 });
    expect(zoya).toMatchObject({ productionBatchCount: 1, boxesProduced: 50, labourEarned: 75, wagePaymentsPaid: 100, advancesPaid: 0, remainingPayable: 0, creditBalance: 25 });
    expect(report).toMatchObject({ totalLabourEarned: 225.5, totalLabourPaid: 150, totalAdvances: 20, totalPendingPayable: 80.5, totalCreditBalance: 25 });
  });

  it('uses worker IDs even when names are similar and matches historical name-only batches only by one exact name', () => {
    const report = calculateLabourPayroll(
      [worker('w-1', 'Amit'), worker('w-2', 'Amit Kumar')],
      [batch('b-1', 40, 10, 'w-2', 'Amit'), batch('b-2', 30, 20, undefined, 'Amit'), batch('b-3', 20, 30, undefined, 'Ami')],
      [],
    );
    expect(report.workers.find((row) => row.workerId === 'w-1')).toMatchObject({ labourEarned: 30, productionBatchCount: 1 });
    expect(report.workers.find((row) => row.workerId === 'w-2')).toMatchObject({ labourEarned: 40, productionBatchCount: 1 });
    expect(report.workers.find((row) => row.isUnassigned)).toMatchObject({ labourEarned: 20, productionBatchCount: 1, boxesProduced: 30 });
  });

  it('does not merge ambiguous duplicate exact names in historical batches', () => {
    const report = calculateLabourPayroll(
      [worker('w-1', 'Amit'), worker('w-2', 'Amit')],
      [batch('b-1', 25, 10, undefined, 'Amit')],
      [],
    );
    expect(report.workers.find((row) => row.workerId === 'w-1')?.labourEarned).toBe(0);
    expect(report.workers.find((row) => row.workerId === 'w-2')?.labourEarned).toBe(0);
    expect(report.workers.find((row) => row.isUnassigned)?.labourEarned).toBe(25);
  });

  it('updates the remaining payable when a new paid wage is included, without adding production labour as a wage', () => {
    const workers = [worker('w-1', 'Amit')];
    const batches = [batch('b-1', 100.01, 100, 'w-1', 'Amit')];
    const before = calculateLabourPayroll(workers, batches, [wage('pay-1', 'w-1', 'WAGE_PAYMENT', 0.02)]);
    const after = calculateLabourPayroll(workers, batches, [wage('pay-1', 'w-1', 'WAGE_PAYMENT', 0.02), wage('pay-2', 'w-1', 'WAGE_PAYMENT', 50)]);
    expect(before.workers[0]?.remainingPayable).toBe(99.99);
    expect(after.workers[0]?.remainingPayable).toBe(49.99);
    expect(after.totalLabourEarned).toBe(100.01);
    expect(after.totalLabourPaid).toBe(50.02);
  });

  it('does not subtract pending advances, bonuses, or attendance entries from payable', () => {
    const report = calculateLabourPayroll(
      [worker('w-1', 'Amit')], [batch('b-1', 100, 100, 'w-1', 'Amit')],
      [wage('a-1', 'w-1', 'ADVANCE', 30, 'PENDING'), wage('b-1', 'w-1', 'BONUS', 20), wage('d-1', 'w-1', 'ATTENDANCE_DAY', 500)],
    );
    expect(report.workers[0]).toMatchObject({ wagePaymentsPaid: 0, advancesPaid: 0, remainingPayable: 100 });
  });

  it('reconciles the approved 8,632 manufactured boxes to ₹8,041 once, with ready-made labour at zero', () => {
    const report = calculateLabourPayroll(
      [worker('vishnu', 'Vishnu Parik'), worker('demo', 'READY BOX')],
      [
        batch('2kg', 535, 535, 'vishnu', 'Vishnu Parik'),
        batch('1kg', 2632, 2632, 'vishnu', 'Vishnu Parik'),
        batch('halfkg', 4480, 4480, 'vishnu', 'Vishnu Parik'),
        batch('quarterkg', 394, 985, 'vishnu', 'Vishnu Parik'),
        batch('ready-made', 0, 1200, 'demo', 'READY BOX'),
      ],
      [],
    );
    expect(report.workers.find((row) => row.workerId === 'vishnu')).toMatchObject({ boxesProduced: 8632, labourEarned: 8041, wagePaymentsPaid: 0, advancesPaid: 0, remainingPayable: 8041 });
    expect(report.workers.find((row) => row.workerId === 'demo')?.labourEarned).toBe(0);
    expect(report.totalLabourEarned).toBe(8041);
    expect(report.totalPendingPayable).toBe(8041);
  });

  it('recalculates payable after edit and deletion while preserving actual payments and advances', () => {
    const workers = [worker('w-1', 'Amit')];
    const original = batch('b-1', 1000, 1000, 'w-1', 'Amit');
    const payments = [wage('pay-1', 'w-1', 'WAGE_PAYMENT', 200), wage('adv-1', 'w-1', 'ADVANCE', 100)];
    expect(calculateLabourPayroll(workers, [original], payments).workers[0]).toMatchObject({ labourEarned: 1000, remainingPayable: 700, creditBalance: 0 });

    const edited = { ...original, quantityProduced: 400, totalLabourCost: 400 };
    expect(calculateLabourPayroll(workers, [edited], payments).workers[0]).toMatchObject({ labourEarned: 400, remainingPayable: 100, creditBalance: 0 });

    const deleted = calculateLabourPayroll(workers, [], payments);
    expect(deleted.workers[0]).toMatchObject({ labourEarned: 0, wagePaymentsPaid: 200, advancesPaid: 100, remainingPayable: 0, creditBalance: 300 });
  });
});
