import { describe, expect, it } from 'vitest';
import { calculatePurchaseTotals } from './purchaseTotals';
import { originalProductionConsumption, planConsumptionEdit, planFinishedStockEdit, toStockUnits } from './productionEdit';

describe('purchase bill edit totals', () => {
  it('applies item-wise % and ₹ discounts', () => {
    const t = calculatePurchaseTotals({
      lines: [
        { quantity: 100, rate: 5, discountType: 'PERCENTAGE', discountValue: 10 },
        { quantity: 10, rate: 20, discountType: 'FIXED', discountValue: 25 },
      ],
      billDiscountType: 'FIXED', billDiscountValue: 0,
    });
    expect(t.gross).toBe(700);
    expect(t.itemDiscountTotal).toBe(75);
    expect(t.finalPayable).toBe(625);
  });

  it('applies bill-level % after item discounts plus additional charges', () => {
    const t = calculatePurchaseTotals({
      lines: [{ quantity: 100, rate: 10, discountType: 'FIXED', discountValue: 100 }],
      billDiscountType: 'PERCENTAGE', billDiscountValue: 10, additionalCharges: 50,
    });
    expect(t.billDiscount).toBe(90);
    expect(t.totalDiscount).toBe(190);
    expect(t.finalPayable).toBe(860);
  });

  it('keeps partial payment and settlement discount in balance due', () => {
    const t = calculatePurchaseTotals({
      lines: [{ quantity: 100, rate: 10 }],
      billDiscountType: 'FIXED', billDiscountValue: 100, amountPaid: 500, settlementDiscountTotal: 20,
    });
    expect(t.finalPayable).toBe(900);
    expect(t.balanceDue).toBe(380);
  });
});

describe('production batch edit stock', () => {
  const materials = [
    { id: 'bottom', name: 'Bottom', currentStock: 0, unit: 'PCS' },
    { id: 'patti', name: 'Patti 1 KG', currentStock: 1, isPatti: true, piecesPerKg: 200 },
  ];

  it('restores 1000-pc consumption then applies 800-pc consumption', () => {
    const oldC = toStockUnits([{ materialId: 'bottom', materialName: 'B', quantity: 1000, unit: 'PCS' }, { materialId: 'patti', materialName: 'P', quantity: 1000, unit: 'PCS', role: 'PATTI' }], materials);
    const newC = toStockUnits([{ materialId: 'bottom', materialName: 'B', quantity: 800, unit: 'PCS' }, { materialId: 'patti', materialName: 'P', quantity: 800, unit: 'PCS', role: 'PATTI' }], materials);
    expect(newC.get('patti')).toBe(4);
    const plan = planConsumptionEdit(oldC, newC, materials);
    expect(plan.deltas.get('bottom')).toBe(200);
    expect(plan.deltas.get('patti')).toBe(1);
    expect(plan.shortages).toEqual([]);
  });

  it('reports exact shortage when restored stock cannot cover the new quantity', () => {
    const plan = planConsumptionEdit(new Map([['bottom', 1000]]), new Map([['bottom', 1200]]), materials);
    expect(plan.shortages[0]?.shortBy).toBe(200);
  });

  it('reduces finished boxes by the 200-pc difference', () => {
    const p = planFinishedStockEdit('box', 1000, 'box', 800, [{ id: 'box', name: 'Box', currentStock: 1000 }]);
    expect(p.deltas.get('box')).toBe(-200);
  });

  it('moves output between products when the size changes', () => {
    const p = planFinishedStockEdit('a', 500, 'b', 500, [{ id: 'a', name: 'A', currentStock: 300 }, { id: 'b', name: 'B', currentStock: 0 }]);
    expect(p.deltas.get('a')).toBe(-500);
    expect(p.deltas.get('b')).toBe(500);
    expect(p.shortages[0]?.shortBy).toBe(200);
  });

  it('reverses the full finished quantity on deletion when all boxes remain', () => {
    const p = planFinishedStockEdit('box', 1000, 'box', 0, [{ id: 'box', name: 'Box', currentStock: 1000 }]);
    expect(p.deltas.get('box')).toBe(-1000);
    expect(p.shortages).toEqual([]);
  });

  it('keeps the full deletion reversal when 400 PCS were already consumed', () => {
    const p = planFinishedStockEdit('box', 1000, 'box', 0, [{ id: 'box', name: 'Box', currentStock: 600 }]);
    expect(p.deltas.get('box')).toBe(-1000);
    expect(600 + (p.deltas.get('box') || 0)).toBe(-400);
    expect(p.shortages[0]).toMatchObject({ available: 600, required: 1000, shortBy: 400, unit: 'PCS' });
  });

  it('uses the stable batch ID instead of another batch with the same number and date', () => {
    const batch = { id: 'batch-a', batchNumber: 'SHARED', date: '2026-11-14', productId: 'box', materialsConsumed: [] };
    const ledger = [
      { id: 'l-a', productionBatchId: 'batch-a', itemType: 'MATERIAL', itemId: 'bottom', type: 'OUT', quantity: 1000, date: '2026-11-14', referenceNo: 'SHARED', notes: 'Consumed in batch SHARED' },
      { id: 'l-b', productionBatchId: 'batch-b', itemType: 'MATERIAL', itemId: 'bottom', type: 'OUT', quantity: 9999, date: '2026-11-14', referenceNo: 'SHARED', notes: 'Consumed in batch SHARED' },
    ] as any;
    expect(originalProductionConsumption(batch, ledger, materials).get('bottom')).toBe(1000);
  });
});
