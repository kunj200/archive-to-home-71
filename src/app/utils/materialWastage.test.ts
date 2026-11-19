import { describe, expect, it } from 'vitest';
import { createMaterialWastagePlan, isMaterialWastageLedger, wastageStockQuantity } from './materialWastage';
import type { Material, StockLedger } from '../types';

const bottom: Material = { id: 'bottom-2', userId: 'owner', name: '2 KG Box Bottom', category: 'BOTTOM', unit: 'PCS', currentStock: 164, minStockAlert: 0, avgRate: 3.82, createdAt: '2026-01-01' };
const patti: Material = { id: 'patti-1', userId: 'owner', name: '1 KG Patti', category: 'PATTI', unit: 'KG', currentStock: 10, minStockAlert: 0, avgRate: 80, isPatti: true, piecesPerKg: 40, createdAt: '2026-01-01' };
const input = { date: '2026-11-19', materialId: bottom.id, boxSize: '2 KG', quantity: 1, unit: 'PCS', reason: 'Cutting damage', remarks: 'Corner torn' };
const ids = { ledgerId: 'waste-1', userId: 'owner', createdAt: '2026-11-19T10:00:00.000Z' };

describe('material wastage stock calculation', () => {
  it('creates exactly one separate 1 PCS OUT ledger entry for 2 KG Bottom with balance 164 → 163', () => {
    const plan = createMaterialWastagePlan(bottom, input, ids);
    expect(plan.stockQuantity).toBe(1);
    expect(plan.balanceAfter).toBe(163);
    expect(plan.ledger).toMatchObject({ id: 'waste-1', type: 'OUT', quantity: 1, unit: 'PCS', movementType: 'MATERIAL_WASTAGE', boxSize: '2 KG', enteredQuantity: 1, enteredUnit: 'PCS', wastageReason: 'Cutting damage', wastageRemarks: 'Corner torn' });
  });

  it('converts 100 Patti PCS at 40 PCS/KG to one 2.5 KG OUT movement', () => {
    const plan = createMaterialWastagePlan(patti, { ...input, materialId: patti.id, boxSize: '1 KG', quantity: 100, unit: 'PCS' }, ids);
    expect(plan.ledger).toMatchObject({ type: 'OUT', quantity: 2.5, unit: 'KG', balanceAfter: 7.5, enteredQuantity: 100, enteredUnit: 'PCS', piecesPerKgUsed: 40 });
  });

  it('keeps Patti KG input in KG and applies existing three-decimal rounding', () => {
    expect(wastageStockQuantity(patti, 1.23456, 'KG')).toBe(1.235);
  });

  it('blocks Patti PCS wastage when conversion is missing', () => {
    expect(() => wastageStockQuantity({ ...patti, piecesPerKg: undefined }, 1, 'PCS')).toThrow('conversion is not configured');
  });

  it('blocks stock deduction greater than actual available stock', () => {
    expect(() => createMaterialWastagePlan(bottom, { ...input, quantity: 165 }, ids)).toThrow('Insufficient stock');
  });

  it('rejects unsupported material categories and invalid dates', () => {
    expect(() => createMaterialWastagePlan({ ...bottom, category: 'GLUE', materialRole: undefined }, input, ids)).toThrow('Only Bottom, Folding and Patti');
    expect(() => createMaterialWastagePlan(bottom, { ...input, date: '2026-02-30' }, ids)).toThrow('valid wastage date');
  });

  it('recognizes new and existing reset wastage without including purchase or production movements', () => {
    const resetEntry: StockLedger = { ...createMaterialWastagePlan(bottom, input, ids).ledger, referenceNo: 'HISTORICAL-BOTTOM-WASTAGE-production_reset_20261119_final_tally_v2' };
    delete resetEntry.movementType;
    expect(isMaterialWastageLedger(resetEntry)).toBe(true);
    expect(isMaterialWastageLedger({ ...resetEntry, referenceNo: 'MB-02', type: 'IN' })).toBe(false);
    expect(isMaterialWastageLedger({ ...resetEntry, referenceNo: 'BATCH-2026-108' })).toBe(false);
  });
});
