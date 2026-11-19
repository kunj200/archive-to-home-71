import { describe, expect, it } from 'vitest';
import { ProductionBatch, Worker } from '../types';
import {
  assertNewLabourWorkerEligible,
  getActiveProductionWorkers,
  getSavedProductionWorkerId,
  getSelectedProductionWorker,
  isDemoWorker,
} from './productionWorkers';

const worker = (id: string, name: string, active = true): Worker => ({
  id,
  userId: 'owner-1',
  name,
  role: 'SUPERVISOR',
  phone: '',
  wageType: 'DAILY',
  rate: 500,
  active,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const batch = (overrides: Partial<ProductionBatch> = {}): Pick<ProductionBatch, 'id' | 'karigarId' | 'karigarName'> => ({
  id: 'batch-1',
  ...overrides,
});

describe('production worker selection', () => {
  it('lists every active worker and excludes inactive workers without changing the source records', () => {
    const workers = [worker('w-2', 'Zoya'), worker('w-3', 'Inactive', false), worker('w-1', 'Amit')];
    expect(getActiveProductionWorkers(workers).map((w) => w.id)).toEqual(['w-1', 'w-2']);
    expect(workers.map((w) => w.id)).toEqual(['w-2', 'w-3', 'w-1']);
  });

  it('excludes demo workers from new production but preserves their historical IDs', () => {
    const workers = [worker('vishnu', 'Vishnu Parik'), worker('demo-1', 'READY BOX'), worker('demo-2', 'READY BOX 0')];
    expect(getActiveProductionWorkers(workers).map((worker) => worker.id)).toEqual(['vishnu']);
    expect(getSavedProductionWorkerId(batch({ karigarId: 'demo-1', karigarName: 'READY BOX' }), workers)).toBe('demo-1');
    expect(workers.map((worker) => worker.name)).toEqual(['Vishnu Parik', 'READY BOX', 'READY BOX 0']);
  });

  it('blocks new wage, advance and bonus entries for demo workers without blocking Vishnu', () => {
    expect(isDemoWorker(worker('demo', 'ready box 0'))).toBe(true);
    expect(() => assertNewLabourWorkerEligible(worker('demo', 'READY BOX'))).toThrow('Demo workers cannot receive new labour entries');
    expect(() => assertNewLabourWorkerEligible(worker('vishnu', 'Vishnu Parik'))).not.toThrow();
  });

  it('does not select the first worker for an empty selection', () => {
    const workers = [worker('w-1', 'Amit'), worker('w-2', 'Zoya')];
    expect(getSelectedProductionWorker(workers, '')).toBeUndefined();
  });

  it('resolves a valid active selection by ID so its current ID and exact name are saved together', () => {
    const workers = [worker('w-1', 'Amit'), worker('w-2', 'Zoya')];
    const selected = getSelectedProductionWorker(workers, 'w-2');
    expect({ karigarId: selected?.id, karigarName: selected?.name }).toEqual({
      karigarId: 'w-2',
      karigarName: 'Zoya',
    });
  });

  it('restores a previously saved worker ID even when that worker is now inactive', () => {
    const workers = [worker('w-1', 'Amit', false)];
    expect(getSavedProductionWorkerId(batch({ karigarId: 'w-1', karigarName: 'Amit' }), workers)).toBe('w-1');
    expect(getSelectedProductionWorker(workers, 'w-1')).toBeUndefined();
  });

  it('recovers an older name-only batch only when exactly one worker name matches', () => {
    expect(getSavedProductionWorkerId(batch({ karigarName: ' Amit ' }), [worker('w-1', 'Amit')])).toBe('w-1');
    expect(getSavedProductionWorkerId(batch({ karigarName: 'Amit' }), [worker('w-1', 'Amit'), worker('w-2', 'Amit')])).toBe('legacy:batch-1');
  });
});
