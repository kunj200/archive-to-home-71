import type { WorkBook } from '@e965/xlsx';
import { collection, db, getDocs, query } from '../lib/docstore';

export const EXPORT_COLLECTIONS = [
  'purchases',
  'sales',
  'production_batches',
  'production_lines',
  'production_reset_archive',
  'production_reset_runs',
  'materials',
  'products',
  'boms',
  'stock_ledger',
  'customer_payments',
  'supplier_payments',
  'wages',
  'expenses',
  'workers',
  'customers',
  'suppliers',
  'business_profile',
] as const;

export type ExportCollectionName = (typeof EXPORT_COLLECTIONS)[number];
export type ExportRecord = Record<string, unknown>;
export type ExportData = Record<ExportCollectionName, ExportRecord[]>;
export type ExcelCell = string | number | boolean | null;
export type ExcelRow = Record<string, ExcelCell>;

export interface ExportSheet {
  name: string;
  rows: ExcelRow[];
}

export interface ExportProgress {
  completed: number;
  total: number;
  collection: ExportCollectionName;
}

export interface GeneratedExcelFile {
  blob: Blob;
  fileName: string;
  sourceRecordCount: number;
  sheetCount: number;
}

const EXCEL_CELL_LIMIT = 30_000;

function isRecord(value: unknown): value is ExportRecord {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function records(value: unknown): ExportRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

function idOf(record: ExportRecord, fallback?: unknown): string {
  return text(record['id'] ?? fallback);
}

function json(value: unknown): string {
  return JSON.stringify(value ?? null);
}

function assignCell(row: ExcelRow, key: string, value: ExcelCell | undefined) {
  if (value === undefined) return;
  if (typeof value !== 'string' || value.length <= EXCEL_CELL_LIMIT) {
    row[key] = value;
    return;
  }
  const parts = Math.ceil(value.length / EXCEL_CELL_LIMIT);
  for (let part = 0; part < parts; part += 1) {
    const partKey = part === 0 ? key : `${key} (part ${part + 1})`;
    row[partKey] = value.slice(part * EXCEL_CELL_LIMIT, (part + 1) * EXCEL_CELL_LIMIT);
  }
}

function recordToRow(
  record: ExportRecord,
  metadata: ExcelRow,
  fullRecord: unknown = record,
): ExcelRow {
  const row: ExcelRow = { ...metadata };
  for (const [key, value] of Object.entries(record)) {
    if (value !== null && typeof value === 'object') assignCell(row, key, json(value));
    else assignCell(row, key, value as ExcelCell | undefined);
  }
  assignCell(row, 'Full Record JSON', json(fullRecord));
  return row;
}

function collectionRows(
  sourceCollection: ExportCollectionName,
  sourceRecords: ExportRecord[],
  extra: (record: ExportRecord) => ExcelRow = () => ({}),
): ExcelRow[] {
  return sourceRecords.map((record) => recordToRow(record, {
    'Source Collection': sourceCollection,
    'Document ID': idOf(record),
    ...extra(record),
  }));
}

function itemRows(
  parents: ExportRecord[],
  sourceCollection: ExportCollectionName,
  itemsKey: string,
  referenceKey: string,
  legacyItem?: (parent: ExportRecord) => ExportRecord | undefined,
): ExcelRow[] {
  const rows: ExcelRow[] = [];
  for (const parent of parents) {
    const parentId = idOf(parent);
    const items = records(parent[itemsKey]);
    const legacy = items.length === 0 ? legacyItem?.(parent) : undefined;
    const exportItems = items.length ? items : legacy ? [legacy] : [];
    exportItems.forEach((item, index) => {
      rows.push(recordToRow(item, {
        'Source Collection': sourceCollection,
        'Document ID': idOf(item),
        'Parent Document ID': parentId,
        'Parent Reference': text(parent[referenceKey]),
        'Item Index': index + 1,
        'Export Row ID': `${parentId}#${itemsKey}-${index + 1}`,
        'Item Origin': items.length ? `Embedded ${itemsKey}` : 'Legacy parent fields',
      }));
    });
  }
  return rows;
}

function legacyPurchaseItem(parent: ExportRecord): ExportRecord | undefined {
  if (!parent['materialId'] && !parent['materialName']) return undefined;
  const item: ExportRecord = {};
  for (const key of ['materialId', 'materialName', 'quantity', 'unit', 'rate', 'purchaseUnit', 'secondaryQuantity', 'secondaryUnit', 'ratePerKg', 'ratePerPiece']) {
    if (parent[key] !== undefined) item[key] = parent[key];
  }
  return item;
}

function productionParentRows(data: ExportData): ExcelRow[] {
  const active = collectionRows('production_batches', data.production_batches, () => ({ 'Record Status': 'ACTIVE' }));
  const archived = data.production_reset_archive.map((archive) => {
    const original = isRecord(archive['originalData']) ? archive['originalData'] : {};
    return recordToRow(original, {
      'Source Collection': 'production_reset_archive',
      'Document ID': idOf(original, archive['originalId']),
      'Archive Document ID': idOf(archive),
      'Record Status': 'ARCHIVED',
      'Archived At': text(archive['archivedAt']),
      'Replacement Batch ID': text(archive['replacementBatchId']),
      'Archive Reason': text(archive['reason']),
    });
  });
  return [...active, ...archived];
}

function fallbackProductionLines(batch: ExportRecord): ExportRecord[] {
  const embedded = records(batch['lines']);
  if (embedded.length) return embedded;
  if (!batch['productId'] && !batch['productName']) return [];
  const line: ExportRecord = { id: `${idOf(batch)}:legacy` };
  for (const key of ['productId', 'productName', 'quantityProduced', 'bomId', 'karigarId', 'karigarName', 'labourRatePerUnit', 'totalLabourCost', 'totalMaterialCost', 'unitCost', 'materialsConsumed']) {
    if (batch[key] !== undefined) line[key] = batch[key];
  }
  return [line];
}

function productionItemRows(data: ExportData): ExcelRow[] {
  const rows = collectionRows('production_lines', data.production_lines, (line) => ({
    'Parent Document ID': text(line['productionBatchId']),
    'Parent Reference': text(line['batchNumber']),
    'Item Origin': 'Dedicated production_lines record',
  }));
  const coveredBatchIds = new Set(data.production_lines.map((line) => text(line['productionBatchId'])).filter(Boolean));

  for (const batch of data.production_batches) {
    const batchId = idOf(batch);
    if (coveredBatchIds.has(batchId)) continue;
    fallbackProductionLines(batch).forEach((line, index) => {
      rows.push(recordToRow(line, {
        'Source Collection': 'production_batches',
        'Document ID': idOf(line),
        'Parent Document ID': batchId,
        'Parent Reference': text(batch['batchNumber']),
        'Item Index': index + 1,
        'Item Origin': records(batch['lines']).length ? 'Embedded batch lines' : 'Legacy batch fields',
      }));
    });
  }

  for (const archive of data.production_reset_archive) {
    const original = isRecord(archive['originalData']) ? archive['originalData'] : {};
    const originalId = idOf(original, archive['originalId']);
    const storedLines = records(archive['originalLines']);
    const lines = storedLines.length ? storedLines : fallbackProductionLines(original);
    lines.forEach((line, index) => {
      rows.push(recordToRow(line, {
        'Source Collection': 'production_reset_archive',
        'Document ID': idOf(line),
        'Parent Document ID': originalId,
        'Parent Reference': text(original['batchNumber']),
        'Archive Document ID': idOf(archive),
        'Item Index': index + 1,
        'Item Origin': storedLines.length ? 'Archived originalLines' : 'Archived batch fields/lines',
      }));
    });
  }
  return rows;
}

function paymentRows(data: ExportData): ExcelRow[] {
  const rows = [
    ...collectionRows('customer_payments', data.customer_payments, () => ({ 'Payment Category': 'CUSTOMER_RECEIPT' })),
    ...collectionRows('supplier_payments', data.supplier_payments, () => ({ 'Payment Category': 'SUPPLIER_PAYMENT' })),
    ...collectionRows('wages', data.wages, (wage) => ({ 'Payment Category': text(wage['type']) || 'WORKER_WAGE' })),
  ];

  const embedded = (
    parents: ExportRecord[],
    sourceCollection: 'purchases' | 'sales',
    referenceKey: 'billNo' | 'invoiceNo',
    category: string,
  ) => {
    for (const parent of parents) {
      for (const [key, kind] of [['payments', 'PAYMENT'], ['settlementDiscounts', 'SETTLEMENT_DISCOUNT']] as const) {
        records(parent[key]).forEach((entry, index) => {
          rows.push(recordToRow(entry, {
            'Source Collection': sourceCollection,
            'Document ID': idOf(entry),
            'Parent Document ID': idOf(parent),
            'Parent Reference': text(parent[referenceKey]),
            'Payment Category': category,
            'Payment Entry Kind': kind,
            'Item Index': index + 1,
          }));
        });
      }
    }
  };
  embedded(data.purchases, 'purchases', 'billNo', 'PURCHASE_BILL_ENTRY');
  embedded(data.sales, 'sales', 'invoiceNo', 'SALES_INVOICE_ENTRY');
  return rows;
}

function stockAdjustmentRows(data: ExportData): ExcelRow[] {
  const adjustments = data.stock_ledger.filter((entry) =>
    entry['type'] === 'ADJUSTMENT' || entry['movementType'] !== undefined
  );
  return collectionRows('stock_ledger', adjustments, () => ({ 'Adjustment Export': 'YES' }));
}

export function buildExportSheets(data: ExportData): ExportSheet[] {
  const sheets: ExportSheet[] = [
    { name: 'Purchases', rows: collectionRows('purchases', data.purchases) },
    { name: 'Purchase Items', rows: itemRows(data.purchases, 'purchases', 'items', 'billNo', legacyPurchaseItem) },
    { name: 'Sales', rows: collectionRows('sales', data.sales) },
    { name: 'Sales Items', rows: itemRows(data.sales, 'sales', 'items', 'invoiceNo') },
    { name: 'Production', rows: productionParentRows(data) },
    { name: 'Production Items', rows: productionItemRows(data) },
    { name: 'Raw Material Stock', rows: collectionRows('materials', data.materials) },
    { name: 'Finished Goods Stock', rows: collectionRows('products', data.products) },
    { name: 'Stock Adjustments', rows: stockAdjustmentRows(data) },
    { name: 'Stock Ledger', rows: collectionRows('stock_ledger', data.stock_ledger) },
    { name: 'Payments', rows: paymentRows(data) },
    { name: 'Expenses', rows: collectionRows('expenses', data.expenses) },
    { name: 'Raw Material Master', rows: collectionRows('materials', data.materials) },
    { name: 'Product Master', rows: collectionRows('products', data.products) },
    { name: 'BOM Master', rows: collectionRows('boms', data.boms) },
    { name: 'BOM Items', rows: itemRows(data.boms, 'boms', 'items', 'boxName') },
    { name: 'Worker Master', rows: collectionRows('workers', data.workers) },
    { name: 'Customer Master', rows: collectionRows('customers', data.customers) },
    { name: 'Supplier Master', rows: collectionRows('suppliers', data.suppliers) },
    { name: 'Production Archive', rows: collectionRows('production_reset_archive', data.production_reset_archive) },
    { name: 'Production Reset Runs', rows: collectionRows('production_reset_runs', data.production_reset_runs) },
    { name: 'Business Profile', rows: collectionRows('business_profile', data.business_profile) },
  ];

  const coverage: Array<[ExportCollectionName, string]> = [
    ['purchases', 'Purchases'],
    ['sales', 'Sales'],
    ['production_batches', 'Production'],
    ['production_lines', 'Production Items'],
    ['production_reset_archive', 'Production Archive'],
    ['production_reset_runs', 'Production Reset Runs'],
    ['materials', 'Raw Material Master'],
    ['products', 'Product Master'],
    ['boms', 'BOM Master'],
    ['stock_ledger', 'Stock Ledger'],
    ['customer_payments', 'Payments'],
    ['supplier_payments', 'Payments'],
    ['wages', 'Payments'],
    ['expenses', 'Expenses'],
    ['workers', 'Worker Master'],
    ['customers', 'Customer Master'],
    ['suppliers', 'Supplier Master'],
    ['business_profile', 'Business Profile'],
  ];
  const missing: string[] = [];
  for (const [collectionName, sheetName] of coverage) {
    const rows = sheets.find((sheet) => sheet.name === sheetName)?.rows ?? [];
    for (const record of data[collectionName]) {
      const id = idOf(record);
      if (!rows.some((row) => row['Source Collection'] === collectionName && row['Document ID'] === id)) {
        missing.push(`${collectionName}/${id}`);
      }
    }
  }
  if (missing.length) throw new Error(`Export stopped: missing records: ${missing.join(', ')}`);

  const sourceRecordCount = EXPORT_COLLECTIONS.reduce((sum, name) => sum + data[name].length, 0);
  const infoRows: ExcelRow[] = [
    { Property: 'Application', Value: 'Karni Productions SweetBox Manager' },
    { Property: 'Export Type', Value: 'Read-only complete data export' },
    { Property: 'Source Records', Value: sourceRecordCount },
    { Property: 'Detail Sheets', Value: sheets.length },
    { Property: 'Data Preservation', Value: 'Original fields plus complete record JSON; no records filtered or updated' },
    ...sheets.map((sheet) => ({ Property: `Rows: ${sheet.name}`, Value: sheet.rows.length })),
  ];
  return [{ name: 'Export Info', rows: infoRows }, ...sheets];
}

async function defaultReadCollection(collectionName: ExportCollectionName): Promise<ExportRecord[]> {
  const snapshot = await getDocs(query(collection(db, collectionName)));
  return snapshot.docs.map((document) => {
    const value = document.data() as unknown;
    const record = isRecord(value) ? { ...value } : {};
    if (record['id'] === undefined) record['id'] = document.id;
    return record;
  });
}

export async function readAllExportData(
  onProgress?: (progress: ExportProgress) => void,
  readCollection: (collectionName: ExportCollectionName) => Promise<ExportRecord[]> = defaultReadCollection,
): Promise<ExportData> {
  const entries: Array<[ExportCollectionName, ExportRecord[]]> = [];
  for (const collectionName of EXPORT_COLLECTIONS) {
    onProgress?.({ completed: entries.length, total: EXPORT_COLLECTIONS.length, collection: collectionName });
    const rows = await readCollection(collectionName);
    entries.push([collectionName, rows]);
  }
  onProgress?.({ completed: entries.length, total: EXPORT_COLLECTIONS.length, collection: EXPORT_COLLECTIONS[EXPORT_COLLECTIONS.length - 1]! });
  return Object.fromEntries(entries) as ExportData;
}

export async function createExcelWorkbook(data: ExportData): Promise<{ workbook: WorkBook; sheets: ExportSheet[] }> {
  const XLSX = await import('@e965/xlsx');
  const workbook = XLSX.utils.book_new();
  const sheets = buildExportSheets(data);
  for (const sheet of sheets) {
    if (sheet.rows.length > 1_048_575) throw new Error(`${sheet.name} exceeds the Excel row limit.`);
    const headers: string[] = [];
    const seen = new Set<string>();
    for (const row of sheet.rows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          headers.push(key);
        }
      }
    }
    if (!headers.length) headers.push('Source Collection', 'Document ID', 'Full Record JSON');
    const worksheet = XLSX.utils.json_to_sheet(sheet.rows, { header: headers });
    worksheet['!cols'] = headers.map((header) => {
      let width = Math.min(60, Math.max(12, header.length + 2));
      for (const row of sheet.rows.slice(0, 200)) {
        const value = row[header];
        if (value !== null && value !== undefined) width = Math.min(60, Math.max(width, String(value).length + 2));
      }
      return { wch: width };
    });
    if (sheet.rows.length) worksheet['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(headers.length - 1)}${sheet.rows.length + 1}` };
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  }
  return { workbook, sheets };
}

export function excelFileName(now = new Date()): string {
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `Karni_SweetBox_All_Data_${stamp}.xlsx`;
}

export async function generateAllDataExcelFile(
  onProgress?: (progress: ExportProgress) => void,
  now = new Date(),
): Promise<GeneratedExcelFile> {
  const data = await readAllExportData(onProgress);
  const XLSX = await import('@e965/xlsx');
  const { workbook, sheets } = await createExcelWorkbook(data);
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array', compression: true });
  const sourceRecordCount = EXPORT_COLLECTIONS.reduce((sum, name) => sum + data[name].length, 0);
  return {
    blob: new Blob([output], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName: excelFileName(now),
    sourceRecordCount,
    sheetCount: sheets.length,
  };
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function deliverFile(blob: Blob, fileName: string) {
  const file = new File([blob], fileName, { type: blob.type });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return;
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return;
    }
  }
  downloadBlob(blob, fileName);
}
