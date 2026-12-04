import { describe, expect, it } from 'vitest';
import type { Material, Product, StockLedger } from '../types';
import { buildStockReconciliation } from './stockReconciliation';

const material: Material = { id: 'm1', userId: 'u', name: 'Bottom', category: 'BOTTOM', unit: 'PCS', currentStock: 75, minStockAlert: 0, avgRate: 2, createdAt: '2026-01-01' };
const product: Product = { id: 'p1', userId: 'u', name: 'Box', size: '1 KG', category: 'SWEET_BOX', currentStock: 18, minStockAlert: 0, salePrice: 20, estCost: 10, createdAt: '2026-01-01' };
const movement = (id: string, itemType: 'MATERIAL' | 'BOX', itemId: string, type: StockLedger['type'], value: number, extra: Partial<StockLedger> = {}): StockLedger => ({
  id, userId: 'u', itemType, itemId, itemName: itemId, date: '2026-01-02', type, quantity: value,
  unit: 'PCS', balanceAfter: 0, createdAt: '2026-01-02', ...extra,
});

describe('stock reconciliation', () => {
  it('separates opening, purchase, consumption, production, sales and signed adjustments', () => {
    const ledger = [
      movement('open', 'MATERIAL', 'm1', 'IN', 100, { notes: 'Opening Stock' }),
      movement('purchase', 'MATERIAL', 'm1', 'IN', 50, { purchaseId: 'pur-1' } as any),
      movement('consume', 'MATERIAL', 'm1', 'OUT', 70, { productionBatchId: 'batch-1' }),
      movement('adjust', 'MATERIAL', 'm1', 'ADJUSTMENT', -5, { notes: 'Physical correction' }),
      movement('produce', 'BOX', 'p1', 'IN', 20, { productionBatchId: 'batch-1' }),
      movement('sale', 'BOX', 'p1', 'OUT', 2, { saleId: 'sale-1' }),
    ];
    const rows = buildStockReconciliation([material], [product], ledger);
    expect(rows.find((row) => row.itemId === 'm1')).toMatchObject({ openingStock: 100, purchased: 50, consumed: 70, adjustments: -5, ledgerStock: 75, currentStock: 75, difference: 0 });
    expect(rows.find((row) => row.itemId === 'p1')).toMatchObject({ produced: 20, sold: 2, ledgerStock: 18, currentStock: 18, difference: 0 });
  });

  it('shows discrepancies and missing masters without changing stock', () => {
    const rows = buildStockReconciliation([material], [], [movement('x', 'MATERIAL', 'm1', 'IN', 70), movement('y', 'BOX', 'old', 'IN', 3)]);
    expect(rows.find((row) => row.itemId === 'm1')?.difference).toBe(5);
    expect(rows.find((row) => row.itemId === 'old')).toMatchObject({ hasMaster: false, currentStock: 0, ledgerStock: 3, difference: -3 });
  });
});
