import { describe, expect, it } from 'vitest';
import {
  getMasterItemReferenceImpact,
  moveMasterItemBetweenCollections,
  type MasterItemEditValues,
  type MasterItemRecord,
} from './masterItemConversion';

const edits: MasterItemEditValues = {
  name: 'Conversion Test Box',
  nameHindi: 'रूपांतरण परीक्षण डिब्बा',
  category: 'SWEET_BOX',
  size: '1 KG',
  unit: 'PCS',
  purchaseRate: 7.65,
  sellingRate: 12.35,
  minStockAlert: 20,
  isActive: true,
  hsnCode: '4819',
  notes: 'Preserve this note',
};

const raw: MasterItemRecord = {
  id: 'original-master-id',
  userId: 'original-user-id',
  name: 'Conversion Test Box',
  nameHindi: 'रूपांतरण परीक्षण डिब्बा',
  category: 'OTHER',
  unit: 'PCS',
  currentStock: 25.5,
  minStockAlert: 10,
  avgRate: 7.65,
  purchaseRate: 7.65,
  sellingRate: 12.35,
  hsnCode: '4819',
  notes: 'Preserve this note',
  piecesPerKg: 1200,
  isActive: true,
  createdAt: '2026-01-02T03:04:05.000Z',
};

describe('master item type conversion', () => {
  it('moves Raw Material to Ready Sweet Box with the same ID, stock and details', () => {
    const result = moveMasterItemBetweenCollections([raw], [], raw.id, 'PRODUCT', edits, '2026-11-14T00:00:00.000Z');

    expect(result.record.id).toBe(raw.id);
    expect(result.record.userId).toBe(raw.userId);
    expect(result.record.createdAt).toBe(raw.createdAt);
    expect(result.record.currentStock).toBe(25.5);
    expect(result.record.salePrice).toBe(12.35);
    expect(result.record.estCost).toBe(7.65);
    expect(result.record.sellingUnit).toBe('PCS');
    expect(result.record.hsnCode).toBe('4819');
    expect(result.record.piecesPerKg).toBe(1200);
    expect(result.materials).toHaveLength(0);
    expect(result.products.map((item) => item.id)).toEqual([raw.id]);
  });

  it('converts back to Raw Material without a duplicate or a second stock quantity', () => {
    const forward = moveMasterItemBetweenCollections([raw], [], raw.id, 'PRODUCT', edits, '2026-11-14T00:00:00.000Z');
    const back = moveMasterItemBetweenCollections(
      forward.materials,
      forward.products,
      raw.id,
      'MATERIAL',
      { ...edits, category: 'OTHER', size: '1 KG' },
      '2026-11-14T00:05:00.000Z',
    );

    expect(back.materials).toHaveLength(1);
    expect(back.products).toHaveLength(0);
    expect(back.materials[0].id).toBe(raw.id);
    expect(back.materials[0].currentStock).toBe(25.5);
    expect(back.materials[0].size).toBe('1 KG');
    expect(back.materials[0].salePrice).toBe(12.35);
    expect(back.materials[0].masterTypeHistory).toHaveLength(2);
  });

  it('stops instead of converting when the same ID already exists in both collections', () => {
    expect(() => moveMasterItemBetweenCollections([raw], [{ ...raw }], raw.id, 'PRODUCT', edits, 'now'))
      .toThrow('Duplicate master ID');
  });

  it('reports every linked record without modifying historical transactions or recipes', () => {
    const data = {
      purchases: [{ id: 'purchase-1', materialId: raw.id }, { id: 'purchase-2', items: [{ materialId: raw.id }] }],
      boms: [{ id: 'bom-1', productId: raw.id, items: [] }, { id: 'bom-2', productId: 'other', items: [{ materialId: raw.id }] }],
      products: [{ id: 'other', bottomMaterialId: raw.id }],
      productionBatches: [{ id: 'batch-1', productId: raw.id }, { id: 'batch-2', materialsConsumed: [{ materialId: raw.id }] }],
      sales: [{ id: 'sale-1', items: [{ productId: raw.id }] }],
      stockLedger: [{ id: 'ledger-1', itemId: raw.id }, { id: 'ledger-2', itemId: raw.id }],
    };
    const before = JSON.stringify(data);
    const impact = getMasterItemReferenceImpact(raw.id, data);

    expect(impact).toEqual({
      purchases: 2,
      bomRecipes: 2,
      productComponentLinks: 1,
      productionBatches: 2,
      sales: 1,
      stockLedgerEntries: 2,
      totalReferences: 10,
    });
    expect(JSON.stringify(data)).toBe(before);
  });
});
