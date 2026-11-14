export type MasterItemType = 'MATERIAL' | 'PRODUCT';

export interface MasterItemEditValues {
  name: string;
  nameHindi?: string;
  category: string;
  size?: string;
  unit: string;
  purchaseRate: number;
  sellingRate: number;
  minStockAlert: number;
  isActive: boolean;
  hsnCode?: string;
  notes?: string;
}

export interface MasterItemRecord {
  id: string;
  userId: string;
  name: string;
  nameHindi?: string;
  category: string;
  size?: string;
  unit?: string;
  sellingUnit?: string;
  currentStock: number;
  minStockAlert: number;
  avgRate?: number;
  purchaseRate?: number;
  sellingRate?: number;
  salePrice?: number;
  estCost?: number;
  isActive?: boolean;
  hsnCode?: string;
  notes?: string;
  piecesPerKg?: number;
  materialRole?: string;
  createdAt: string;
  updatedAt?: string;
  masterType?: MasterItemType;
  masterTypeHistory?: Array<{ from: MasterItemType; to: MasterItemType; changedAt: string }>;
  [key: string]: unknown;
}

/**
 * Build the target master without discarding source-only fields. Keeping the original ID and
 * complete field set lets historical references and a later reverse conversion remain intact.
 */
export function convertMasterItemRecord(
  source: MasterItemRecord,
  sourceType: MasterItemType,
  targetType: MasterItemType,
  edits: MasterItemEditValues,
  changedAt: string,
): MasterItemRecord {
  if (sourceType === targetType) throw new Error('Item is already the selected master type');

  const shared: MasterItemRecord = {
    ...source,
    id: source.id,
    userId: source.userId,
    createdAt: source.createdAt,
    updatedAt: changedAt,
    name: edits.name.trim(),
    nameHindi: edits.nameHindi?.trim() || '',
    category: edits.category,
    size: edits.size?.trim() || source.size || '',
    currentStock: source.currentStock,
    minStockAlert: edits.minStockAlert,
    purchaseRate: edits.purchaseRate,
    sellingRate: edits.sellingRate,
    isActive: edits.isActive,
    hsnCode: edits.hsnCode?.trim() || '',
    notes: edits.notes ?? source.notes ?? '',
    masterType: targetType,
    masterTypeHistory: [
      ...(source.masterTypeHistory || []),
      { from: sourceType, to: targetType, changedAt },
    ],
  };

  if (targetType === 'PRODUCT') {
    return {
      ...shared,
      size: edits.size?.trim() || source.size || 'Standard',
      sellingUnit: edits.unit || source.sellingUnit || source.unit || 'PCS',
      salePrice: edits.sellingRate,
      estCost: edits.purchaseRate,
    };
  }

  const previousAverage = source.avgRate ?? source.estCost ?? 0;
  return {
    ...shared,
    unit: edits.unit || source.unit || source.sellingUnit || 'PCS',
    avgRate: edits.purchaseRate > 0 ? edits.purchaseRate : previousAverage,
    isPatti: edits.category === 'PATTI' || edits.unit === 'KG',
    materialRole: edits.category === 'PATTI' ? 'PATTI' : source.materialRole,
  };
}

/** Pure move used by the atomic data write and by integrity tests. */
export function moveMasterItemBetweenCollections(
  materials: MasterItemRecord[],
  products: MasterItemRecord[],
  id: string,
  targetType: MasterItemType,
  edits: MasterItemEditValues,
  changedAt: string,
) {
  const material = materials.find((item) => item.id === id);
  const product = products.find((item) => item.id === id);
  if (material && product) throw new Error('Duplicate master ID already exists; conversion stopped');
  if (!material && !product) throw new Error('Master item not found');

  const sourceType: MasterItemType = material ? 'MATERIAL' : 'PRODUCT';
  const source = (material || product)!;
  if (sourceType === targetType) throw new Error('Item is already the selected master type');

  const record = convertMasterItemRecord(source, sourceType, targetType, edits, changedAt);
  return {
    sourceType,
    record,
    materials: targetType === 'MATERIAL'
      ? [...materials.filter((item) => item.id !== id), record]
      : materials.filter((item) => item.id !== id),
    products: targetType === 'PRODUCT'
      ? [...products.filter((item) => item.id !== id), record]
      : products.filter((item) => item.id !== id),
  };
}

export interface MasterItemReferenceImpact {
  purchases: number;
  bomRecipes: number;
  productComponentLinks: number;
  productionBatches: number;
  sales: number;
  stockLedgerEntries: number;
  totalReferences: number;
}

/** Counts affected records for the mandatory warning; it never changes those records. */
export function getMasterItemReferenceImpact(
  id: string,
  data: {
    purchases?: any[];
    boms?: any[];
    products?: any[];
    productionBatches?: any[];
    sales?: any[];
    stockLedger?: any[];
  },
): MasterItemReferenceImpact {
  const purchases = (data.purchases || []).filter((purchase) =>
    purchase.materialId === id || (purchase.items || []).some((item: any) => item.materialId === id)
  ).length;
  const bomRecipes = (data.boms || []).filter((bom) =>
    bom.productId === id || (bom.items || []).some((item: any) => item.materialId === id)
  ).length;
  const productComponentLinks = (data.products || []).filter((product) =>
    product.id !== id && [product.bottomMaterialId, product.foldingMaterialId, product.pattiMaterialId].includes(id)
  ).length;
  const productionBatches = (data.productionBatches || []).filter((batch) =>
    batch.productId === id || (batch.materialsConsumed || []).some((item: any) => item.materialId === id)
  ).length;
  const sales = (data.sales || []).filter((sale) =>
    (sale.items || []).some((item: any) => item.productId === id)
  ).length;
  const stockLedgerEntries = (data.stockLedger || []).filter((entry) => entry.itemId === id).length;

  return {
    purchases,
    bomRecipes,
    productComponentLinks,
    productionBatches,
    sales,
    stockLedgerEntries,
    totalReferences: purchases + bomRecipes + productComponentLinks + productionBatches + sales + stockLedgerEntries,
  };
}
