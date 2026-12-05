import { describe, expect, it } from 'vitest';
import type { Material, Product, Purchase, PurchaseItem, StockLedger } from '../types';
import { assertPurchasePaymentAmountUnchanged, planPurchaseStockChange, purchaseItems, purchaseQuantityInStockUnits } from './purchaseStock';

const material: Material = {
  id: 'mat-1', userId: 'user-1', name: 'Bottom', category: 'BOTTOM', unit: 'PCS',
  currentStock: 150, minStockAlert: 0, avgRate: 2, createdAt: '2026-01-01',
};
const product: Product = {
  id: 'box-1', userId: 'user-1', name: '4 Laddu Box', size: '4', category: 'LADOO',
  currentStock: 20, minStockAlert: 0, salePrice: 20, estCost: 10, sourcingType: 'READY_MADE', createdAt: '2026-01-01',
};
const line = (quantity = 100, unit = 'PCS'): PurchaseItem => ({
  materialId: 'mat-1', materialName: 'Bottom', quantity, unit, rate: 2, amount: quantity * 2,
});
const purchase = (items = [line()]): Purchase => ({
  id: 'purchase-1', userId: 'user-1', billNo: 'B-1', date: '2026-01-02', vendorName: 'Supplier',
  taxPercent: 0, totalAmount: 200, amountPaid: 0, balanceDue: 200, paymentStatus: 'CREDIT', items, createdAt: '2026-01-02',
});
const ledger = (quantity = 100, unit = 'PCS'): StockLedger => ({
  id: 'source-1', userId: 'user-1', itemType: 'MATERIAL', itemId: 'mat-1', itemName: 'Bottom',
  date: '2026-01-02', type: 'IN', quantity, unit, balanceAfter: quantity, referenceNo: 'B-1', createdAt: '2026-01-02',
});
let nextId = 0;
const createId = () => `movement-${++nextId}`;
const plan = (existing: Purchase, nextItems: PurchaseItem[], entries: StockLedger[], currentMaterial = material) => planPurchaseStockChange({
  existing, nextItems, materials: [currentMaterial], products: [product], stockLedger: entries,
  userId: 'user-1', now: '2026-01-03T10:00:00.000Z', movementDate: '2026-01-03', createId,
});

describe('purchase stock corrections', () => {
  it('requires audited supplier-payment actions for paid-amount changes', () => {
    expect(() => assertPurchasePaymentAmountUnchanged(1000, 900)).toThrow('audited supplier-payment Edit action');
    expect(() => assertPurchasePaymentAmountUnchanged(1000, 1000)).not.toThrow();
  });

  it('reverses the original quantity once and applies the revised quantity', () => {
    const result = plan(purchase(), [line(60)], [ledger()]);
    expect(result.updates).toHaveLength(1);
    expect(result.updates[0]).toMatchObject({ delta: -40, finalStock: 110, expectedStock: 150 });
    expect(result.ledgerEntries.map((entry) => [entry.type, entry.quantity])).toEqual([['OUT', 100], ['IN', 60]]);
    expect(result.ledgerEntries[1]?.balanceAfter).toBe(110);
    expect(result.nextRevision).toBe(1);
  });

  it('blocks a correction that would make raw-material stock negative', () => {
    expect(() => plan(purchase(), [line(40)], [ledger()], { ...material, currentStock: 50 })).toThrow('already been consumed');
  });

  it('allows exact negative finished stock when cancelling a ready-made purchase', () => {
    const old: Purchase = { ...purchase(), items: [{ ...line(30), materialId: 'box-1', materialName: product.name, rate: 10 }] };
    const source: StockLedger = { ...ledger(30), itemType: 'BOX', itemId: 'box-1', itemName: product.name };
    const result = planPurchaseStockChange({
      existing: old, nextItems: [], materials: [material], products: [product], stockLedger: [source],
      userId: 'user-1', now: '2026-01-03T10:00:00.000Z', movementDate: '2026-01-03', createId, cancel: true,
    });
    expect(result.updates[0]).toMatchObject({ delta: -30, finalStock: -10, readyMade: true });
  });

  it('aggregates duplicate source lines and verifies their combined ledger quantity', () => {
    const existing = purchase([line(40), line(60)]);
    const entries = [ledger(40), { ...ledger(60), id: 'source-2' }];
    const result = plan(existing, [line(75)], entries);
    expect(result.updates[0]?.delta).toBe(-25);
    expect(result.ledgerEntries.map((entry) => entry.type)).toEqual(['OUT', 'OUT', 'IN']);
  });

  it('converts Patti PCS purchases into KG stock using configured piecesPerKg', () => {
    const patti: Material = { ...material, id: 'patti-1', name: 'Patti', category: 'PATTI', unit: 'KG', piecesPerKg: 1000, currentStock: 5, avgRate: 100 };
    const pattiLine: PurchaseItem = { ...line(500), materialId: 'patti-1', materialName: 'Patti', rate: 0.1, isPatti: true };
    expect(purchaseQuantityInStockUnits(500, 'PCS', patti, pattiLine)).toBe(0.5);
    const existing = { ...purchase([pattiLine]), stockRevision: 0 } as Purchase;
    const source: StockLedger = { ...ledger(0.5, 'KG'), itemId: 'patti-1', itemName: 'Patti', purchaseId: existing.id, purchaseRevision: 0 } as StockLedger;
    const result = planPurchaseStockChange({
      existing, nextItems: [{ ...pattiLine, quantity: 250, amount: 25 }], materials: [patti], products: [], stockLedger: [source],
      userId: 'user-1', now: '2026-01-03T10:00:00.000Z', movementDate: '2026-01-03', createId,
    });
    expect(result.updates[0]).toMatchObject({ delta: -0.25, finalStock: 4.75 });
    expect(result.ledgerEntries.map((entry) => [entry.type, entry.quantity, entry.unit])).toEqual([['OUT', 0.5, 'KG'], ['IN', 0.25, 'KG']]);
  });

  it('rejects arbitrary KG/PCS relabelling without conversion', () => {
    expect(() => purchaseQuantityInStockUnits(10, 'KG', material, line(10, 'KG'))).toThrow('without a configured conversion');
  });

  it('rejects a bill whose source ledger does not match its quantities', () => {
    expect(() => plan(purchase(), [line(60)], [ledger(99)])).toThrow('does not match its effective purchase ledger');
  });

  it('uses only the latest replacement revision on a repeated edit', () => {
    const first = plan(purchase(), [line(60)], [ledger()]);
    const revised: Purchase = { ...purchase([line(60)]), stockRevision: 1 } as Purchase;
    const second = plan(revised, [line(70)], [ledger(), ...first.ledgerEntries]);
    expect(second.updates[0]?.delta).toBe(10);
    expect(second.ledgerEntries.filter((entry) => entry.type === 'OUT')).toHaveLength(1);
    expect(second.ledgerEntries[0]?.quantity).toBe(60);
  });
});

describe('legacy purchase lines', () => {
  it('reads a single-item bill without changing its saved values', () => {
    const legacy = purchase();
    delete legacy.items;
    Object.assign(legacy, { materialId: 'mat-1', materialName: 'Bottom', quantity: 12, unit: 'PCS', rate: 2 });
    expect(purchaseItems(legacy)[0]).toMatchObject({ materialId: 'mat-1', quantity: 12, unit: 'PCS', rate: 2 });
  });
});
