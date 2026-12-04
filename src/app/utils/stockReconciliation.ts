import type { Material, Product, StockLedger } from '../types';

export interface StockReconciliationRow {
  itemId: string;
  itemName: string;
  itemType: 'MATERIAL' | 'BOX';
  unit: string;
  openingStock: number;
  purchased: number;
  consumed: number;
  produced: number;
  sold: number;
  adjustments: number;
  otherMovements: number;
  currentStock: number;
  ledgerStock: number;
  difference: number;
  hasMaster: boolean;
}

const quantity = (entry: StockLedger) => {
  const value = Number(entry.quantity) || 0;
  if (entry.type === 'IN') return value;
  if (entry.type === 'OUT') return -value;
  return value; // ADJUSTMENT stores a signed delta.
};
const round = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;
const isOpening = (entry: StockLedger) => /opening stock|शुरुआती/i.test(entry.notes || '');
const isPurchase = (entry: StockLedger) => Boolean((entry as any).purchaseId) || (/purchase/i.test(entry.notes || '') && !(entry as any).reversalOf);
const isProduction = (entry: StockLedger) => Boolean(entry.productionBatchId) && !(entry as any).reversalOf;
const isSale = (entry: StockLedger) => Boolean(entry.saleId) || (/sales invoice|sale invoice/i.test(entry.notes || ''));

export function buildStockReconciliation(materials: Material[], products: Product[], ledger: StockLedger[]): StockReconciliationRow[] {
  const masters = new Map<string, StockReconciliationRow>();
  for (const item of materials) {
    const unit = item.isPatti ? 'KG' : item.unit || 'PCS';
    masters.set(`${item.id}:${unit}`, { itemId: item.id, itemName: item.name, itemType: 'MATERIAL', unit, openingStock: 0, purchased: 0, consumed: 0, produced: 0, sold: 0, adjustments: 0, otherMovements: 0, currentStock: Number(item.currentStock) || 0, ledgerStock: 0, difference: 0, hasMaster: true });
  }
  for (const item of products) {
    const unit = 'PCS';
    masters.set(`${item.id}:${unit}`, { itemId: item.id, itemName: item.name, itemType: 'BOX', unit, openingStock: 0, purchased: 0, consumed: 0, produced: 0, sold: 0, adjustments: 0, otherMovements: 0, currentStock: Number(item.currentStock) || 0, ledgerStock: 0, difference: 0, hasMaster: true });
  }

  for (const entry of ledger) {
    const key = `${entry.itemId}:${entry.unit}`;
    let row = masters.get(key);
    if (!row) {
      row = { itemId: entry.itemId, itemName: entry.itemName, itemType: entry.itemType, unit: entry.unit, openingStock: 0, purchased: 0, consumed: 0, produced: 0, sold: 0, adjustments: 0, otherMovements: 0, currentStock: 0, ledgerStock: 0, difference: 0, hasMaster: false };
      masters.set(key, row);
    }
    const signed = quantity(entry);
    row.ledgerStock = round(row.ledgerStock + signed);
    if (isOpening(entry)) row.openingStock = round(row.openingStock + signed);
    else if (entry.type === 'ADJUSTMENT' || entry.movementType === 'MATERIAL_WASTAGE' || /manual stock|adjustment|wastage|correction/i.test(entry.notes || '')) row.adjustments = round(row.adjustments + signed);
    else if (isPurchase(entry)) row.purchased = round(row.purchased + signed);
    else if (isSale(entry)) row.sold = round(row.sold - signed);
    else if (isProduction(entry) && entry.itemType === 'MATERIAL') row.consumed = round(row.consumed - signed);
    else if (isProduction(entry) && entry.itemType === 'BOX') row.produced = round(row.produced + signed);
    else row.otherMovements = round(row.otherMovements + signed);
  }

  return [...masters.values()].map((row) => ({ ...row, difference: round(row.currentStock - row.ledgerStock) }))
    .sort((a, b) => a.itemType.localeCompare(b.itemType) || a.itemName.localeCompare(b.itemName) || a.unit.localeCompare(b.unit));
}
