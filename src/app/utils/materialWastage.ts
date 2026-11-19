import type { Material, StockLedger } from '../types';

export interface MaterialWastageInput {
  date: string;
  materialId: string;
  boxSize: string;
  quantity: number;
  unit: string;
  reason: string;
  remarks?: string;
}

export type WastageMaterial = Pick<Material, 'id' | 'name' | 'category' | 'unit' | 'currentStock'> & {
  materialRole?: Material['materialRole'] | undefined;
  isPatti?: boolean | undefined;
  piecesPerKg?: number | undefined;
  isUnallocatedPatti?: boolean | undefined;
  pattiCategory?: string | undefined;
};

const roundStock = (value: number) => Math.round((value + Number.EPSILON) * 1000) / 1000;
const validEntryDate = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
};

export function wastageMaterialKind(material: WastageMaterial): 'BOTTOM' | 'FOLDING' | 'PATTI' | null {
  if (material.isPatti || material.category === 'PATTI' || material.materialRole === 'PATTI') return 'PATTI';
  if (material.category === 'BOTTOM' || material.materialRole === 'BOTTOM') return 'BOTTOM';
  if (material.category === 'FOLDING' || material.materialRole === 'FOLDING') return 'FOLDING';
  return null;
}

export function inferWastageBoxSize(material: Pick<WastageMaterial, 'name' | 'pattiCategory' | 'isUnallocatedPatti'>): string {
  if (material.isUnallocatedPatti || /general|unallocated/i.test(material.name)) return 'GENERAL';
  const match = material.name.match(/(1\/2 KG|1\/4 KG|2 KG|1 KG)/i);
  if (match?.[1]) return match[1].toUpperCase();
  const categorySizes: Record<string, string> = {
    '2_KG_PATTI': '2 KG',
    '1_KG_PATTI': '1 KG',
    HALF_KG_PATTI: '1/2 KG',
    QUARTER_KG_PATTI: '1/4 KG',
  };
  return categorySizes[material.pattiCategory || ''] || '';
}

export function wastageStockQuantity(material: WastageMaterial, quantity: number, unit: string): number {
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error('Enter a wastage quantity greater than zero.');
  const kind = wastageMaterialKind(material);
  if (!kind) throw new Error('Only Bottom, Folding and Patti materials can be entered as wastage.');
  const stockUnit = kind === 'PATTI' ? 'KG' : material.unit || 'PCS';
  let stockQuantity: number;
  if (kind === 'PATTI' && unit === 'PCS') {
    if (!(material.piecesPerKg && material.piecesPerKg > 0)) {
      throw new Error(`Patti KG/PCS conversion is not configured for ${material.name}.`);
    }
    stockQuantity = quantity / material.piecesPerKg;
  } else {
    if (unit !== stockUnit) throw new Error(`Enter ${material.name} in ${stockUnit}.`);
    stockQuantity = quantity;
  }
  const rounded = roundStock(stockQuantity);
  if (!(rounded > 0)) throw new Error('Quantity is too small after KG/PCS conversion.');
  return rounded;
}

export function createMaterialWastagePlan(
  material: WastageMaterial,
  input: MaterialWastageInput,
  ids: { ledgerId: string; userId: string; createdAt: string },
) {
  if (!validEntryDate(input.date)) throw new Error('Enter a valid wastage date.');
  if (material.id !== input.materialId) throw new Error('Selected material does not match the entry.');
  if (!input.boxSize.trim()) throw new Error('Select a box size.');
  if (!input.reason.trim()) throw new Error('Enter a wastage reason.');
  const kind = wastageMaterialKind(material);
  if (!kind) throw new Error('Only Bottom, Folding and Patti materials can be entered as wastage.');
  const stockUnit = kind === 'PATTI' ? 'KG' : material.unit || 'PCS';
  const stockQuantity = wastageStockQuantity(material, input.quantity, input.unit);
  if (!Number.isFinite(material.currentStock)) throw new Error('Current material stock is unavailable.');
  if (stockQuantity > material.currentStock) {
    throw new Error(`Insufficient stock: ${material.name} has ${material.currentStock} ${stockUnit}; requested ${stockQuantity} ${stockUnit}.`);
  }
  const balanceAfter = roundStock(material.currentStock - stockQuantity);
  const remarks = input.remarks?.trim() || '';
  const ledger: StockLedger = {
    id: ids.ledgerId,
    userId: ids.userId,
    itemType: 'MATERIAL',
    itemId: material.id,
    itemName: material.name,
    date: input.date,
    type: 'OUT',
    quantity: stockQuantity,
    unit: stockUnit,
    balanceAfter,
    referenceNo: `WASTAGE-${ids.ledgerId}`,
    notes: `Material Wastage: ${input.reason.trim()}${remarks ? ` — ${remarks}` : ''}`,
    createdAt: ids.createdAt,
    movementType: 'MATERIAL_WASTAGE',
    materialCategory: kind,
    boxSize: input.boxSize,
    enteredQuantity: input.quantity,
    enteredUnit: input.unit,
    wastageReason: input.reason.trim(),
    ...(remarks ? { wastageRemarks: remarks } : {}),
    ...(kind === 'PATTI' && input.unit === 'PCS' && material.piecesPerKg ? { piecesPerKgUsed: material.piecesPerKg } : {}),
  };
  return { ledger, stockQuantity, balanceAfter, stockUnit };
}

export function isMaterialWastageLedger(entry: StockLedger): boolean {
  return entry.itemType === 'MATERIAL' && entry.type === 'OUT' && (
    entry.movementType === 'MATERIAL_WASTAGE' ||
    Boolean(entry.referenceNo?.startsWith('HISTORICAL-BOTTOM-WASTAGE-'))
  );
}
