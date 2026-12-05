import type { Material, Product, Purchase, PurchaseItem, StockLedger } from '../types';
import { isReadyMadeProduct } from './productSourcing';

const EPSILON = 0.000001;
const round3 = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;
const number = (value: unknown) => Number(value) || 0;

export function assertPurchasePaymentAmountUnchanged(originalPaid: number, revisedPaid: number) {
  if (originalPaid !== revisedPaid) {
    throw new Error('Use Pay Bill or the audited supplier-payment Edit action to change paid amounts. No bill or payment was changed.');
  }
}

export function purchaseItems(purchase: Partial<Purchase>): PurchaseItem[] {
  if (purchase.items?.length) return purchase.items;
  if (!purchase.materialId && !purchase.materialName) return [];
  return [{
    materialId: purchase.materialId || '',
    materialName: purchase.materialName || 'Purchase Item',
    quantity: number(purchase.quantity),
    unit: purchase.unit || 'PCS',
    rate: number(purchase.rate),
    amount: number(purchase.totalAmount),
  }];
}

function stockUnit(item: Material | Product, readyMade: boolean) {
  return readyMade ? 'PCS' : ((item as Material).unit || 'PCS');
}

function isPatti(item: Material | Product, line?: PurchaseItem) {
  return Boolean((item as Material).isPatti || (item as Material).category === 'PATTI' || line?.isPatti || line?.isUnallocatedPatti);
}

export function purchaseQuantityInStockUnits(
  quantity: number,
  unit: string,
  item: Material | Product,
  line?: PurchaseItem,
): number {
  const readyMade = isReadyMadeProduct(item);
  const targetUnit = stockUnit(item, readyMade);
  if (unit === targetUnit || readyMade) return quantity;
  const piecesPerKg = Number((item as Material).piecesPerKg) || 0;
  if (isPatti(item, line) && piecesPerKg > 0) {
    if (unit === 'PCS' && targetUnit === 'KG') return round3(quantity / piecesPerKg);
    if (unit === 'KG' && targetUnit === 'PCS') return round3(quantity * piecesPerKg);
  }
  throw new Error(`${item.name}: cannot change ${unit} to ${targetUnit} without a configured conversion. No stock was changed.`);
}

export function purchaseRateInStockUnits(rate: number, unit: string, item: Material | Product, line?: PurchaseItem) {
  const targetUnit = stockUnit(item, isReadyMadeProduct(item));
  if (unit === targetUnit || isReadyMadeProduct(item)) return rate;
  const piecesPerKg = Number((item as Material).piecesPerKg) || 0;
  if (isPatti(item, line) && piecesPerKg > 0) {
    if (unit === 'PCS' && targetUnit === 'KG') return rate * piecesPerKg;
    if (unit === 'KG' && targetUnit === 'PCS') return rate / piecesPerKg;
  }
  throw new Error(`${item.name}: cannot use a ${unit} rate for ${targetUnit} stock without conversion.`);
}

function currentRevisionEntries(existing: Purchase, ledger: StockLedger[]) {
  const revision = number((existing as any).stockRevision);
  return ledger.filter((entry) => {
    if (entry.type !== 'IN' || (entry as any).reversalOf) return false;
    if ((entry as any).purchaseId === existing.id) return number((entry as any).purchaseRevision) === revision;
    return revision === 0 && entry.referenceNo === (existing.billNo || existing.id) && !(entry as any).purchaseRevision;
  });
}

export interface PurchaseStockUpdate {
  collection: 'materials' | 'products';
  id: string;
  expectedStock: number;
  expectedRate: number;
  delta: number;
  finalStock: number;
  updatedRate: number;
  readyMade: boolean;
}

export function planPurchaseStockChange({
  existing,
  nextItems,
  materials,
  products,
  stockLedger,
  userId,
  now,
  movementDate,
  createId,
  cancel = false,
}: {
  existing: Purchase;
  nextItems: PurchaseItem[];
  materials: Material[];
  products: Product[];
  stockLedger: StockLedger[];
  userId: string;
  now: string;
  movementDate: string;
  createId: () => string;
  cancel?: boolean;
}) {
  if ((existing as any).status === 'CANCELLED') throw new Error('This purchase bill is already cancelled.');
  const oldItems = purchaseItems(existing);
  const newItems = cancel ? [] : nextItems;
  const allItems = [...materials, ...products];
  const itemFor = (line: PurchaseItem) => {
    const item = allItems.find((candidate) => candidate.id === line.materialId);
    if (!item) throw new Error(`${line.materialName || line.materialId}: master item was not found. Refresh before saving.`);
    return item;
  };
  const sourceEntries = currentRevisionEntries(existing, stockLedger);
  const oldGroups = new Map<string, PurchaseItem[]>();
  for (const line of oldItems) oldGroups.set(line.materialId, [...(oldGroups.get(line.materialId) || []), line]);

  // Verify that the source ledger represents the bill quantities before reversing anything.
  for (const [itemId, lines] of oldGroups) {
    const item = itemFor(lines[0]!);
    for (const line of lines) purchaseQuantityInStockUnits(number(line.quantity), line.unit || 'PCS', item, line);
    const unit = stockUnit(item, isReadyMadeProduct(item));
    const expected = lines.reduce((sum, line) => sum + purchaseQuantityInStockUnits(number(line.quantity), line.unit || unit, item, line), 0);
    const actual = sourceEntries
      .filter((entry) => entry.itemId === itemId)
      .reduce((sum, entry) => sum + purchaseQuantityInStockUnits(number(entry.quantity), entry.unit || unit, item, lines[0]), 0);
    if (Math.abs(actual - expected) > EPSILON) {
      throw new Error(`${item.name}: bill quantity ${expected} ${unit} does not match its effective purchase ledger ${actual} ${unit}. Reconcile the source before editing; no records were changed.`);
    }
  }

  const deltas = new Map<string, number>();
  const rateAdjustments = new Map<string, { oldCost: number; newCost: number }>();
  const addDelta = (itemId: string, quantity: number) => deltas.set(itemId, number(deltas.get(itemId)) + quantity);
  for (const line of oldItems) {
    const item = itemFor(line);
    const quantity = purchaseQuantityInStockUnits(number(line.quantity), line.unit || 'PCS', item, line);
    const rate = purchaseRateInStockUnits(number(line.rate), line.unit || 'PCS', item, line);
    addDelta(item.id, -quantity);
    const costs = rateAdjustments.get(item.id) || { oldCost: 0, newCost: 0 };
    costs.oldCost += quantity * rate;
    rateAdjustments.set(item.id, costs);
  }
  for (const line of newItems) {
    if (!line.materialId || !(number(line.quantity) > 0) || !Number.isFinite(number(line.rate)) || number(line.rate) < 0) {
      throw new Error('Every purchase line needs an item, a positive quantity and a valid non-negative rate.');
    }
    const item = itemFor(line);
    const quantity = purchaseQuantityInStockUnits(number(line.quantity), line.unit || 'PCS', item, line);
    const rate = purchaseRateInStockUnits(number(line.rate), line.unit || 'PCS', item, line);
    addDelta(item.id, quantity);
    const costs = rateAdjustments.get(item.id) || { oldCost: 0, newCost: 0 };
    costs.newCost += quantity * rate;
    rateAdjustments.set(item.id, costs);
  }

  const updates: PurchaseStockUpdate[] = [];
  const workingBalances = new Map<string, number>();
  for (const [itemId, delta] of deltas) {
    const item = allItems.find((candidate) => candidate.id === itemId)!;
    const readyMade = isReadyMadeProduct(item);
    const expectedStock = number(item.currentStock);
    const finalStock = round3(expectedStock + delta);
    if (!readyMade && finalStock < -EPSILON) {
      throw new Error(`${item.name}: reversing this purchase would leave ${finalStock} ${stockUnit(item, false)}. Purchased material has already been consumed; no records were changed.`);
    }
    const expectedRate = number(readyMade ? (item as Product).estCost : (item as Material).avgRate);
    const costs = rateAdjustments.get(itemId) || { oldCost: 0, newCost: 0 };
    const calculatedRate = finalStock !== 0
      ? (expectedStock * expectedRate - costs.oldCost + costs.newCost) / finalStock
      : expectedRate;
    const updatedRate = Number.isFinite(calculatedRate) && calculatedRate >= 0 ? round3(calculatedRate) : expectedRate;
    updates.push({
      collection: readyMade ? 'products' : 'materials',
      id: itemId,
      expectedStock,
      expectedRate,
      delta,
      finalStock,
      updatedRate,
      readyMade,
    });
    workingBalances.set(itemId, expectedStock);
  }

  const ledgerEntries: StockLedger[] = [];
  const revision = number((existing as any).stockRevision);
  const nextRevision = cancel ? revision : revision + 1;
  const addLedger = (line: PurchaseItem, type: 'IN' | 'OUT', reversalOf?: string[]) => {
    const item = itemFor(line);
    const readyMade = isReadyMadeProduct(item);
    const unit = stockUnit(item, readyMade);
    const quantity = purchaseQuantityInStockUnits(number(line.quantity), line.unit || unit, item, line);
    const rate = purchaseRateInStockUnits(number(line.rate), line.unit || unit, item, line);
    const nextBalance = round3(number(workingBalances.get(item.id)) + (type === 'IN' ? quantity : -quantity));
    workingBalances.set(item.id, nextBalance);
    const id = createId();
    const entry: StockLedger = {
      id,
      userId,
      itemType: readyMade ? 'BOX' : 'MATERIAL',
      itemId: item.id,
      itemName: line.materialName || item.name,
      date: movementDate,
      type,
      quantity,
      unit,
      balanceAfter: nextBalance,
      referenceNo: existing.billNo || existing.id,
      notes: type === 'OUT'
        ? `Reversal of purchase ${existing.billNo || existing.id}${cancel ? ' cancellation' : ' before edit'}`
        : `Replacement purchase ${existing.billNo || existing.id} after edit @ ₹${rate}/${unit}`,
      createdAt: now,
    };
    Object.assign(entry, {
      purchaseId: existing.id,
      purchaseRevision: type === 'IN' ? nextRevision : revision,
      reversalOf,
      enteredQuantity: number(line.quantity),
      enteredUnit: line.unit || unit,
      purchaseRate: rate,
    });
    ledgerEntries.push(entry);
  };

  for (const [itemId, lines] of oldGroups) {
    const sourceIds = sourceEntries.filter((entry) => entry.itemId === itemId).map((entry) => entry.id);
    for (const line of lines) addLedger(line, 'OUT', sourceIds);
  }
  for (const line of newItems) addLedger(line, 'IN');

  return { updates, ledgerEntries, nextRevision };
}
