import { describe, expect, it } from 'vitest';
import { ProductionBatch, Worker } from '../types';
import {
  getActiveProductionWorkers,
  getSavedProductionWorkerId,
  getSelectedProductionWorker,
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
