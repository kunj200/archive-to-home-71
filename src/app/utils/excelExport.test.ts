import { describe, expect, it } from 'vitest';
import * as XLSX from '@e965/xlsx';
import {
  EXPORT_COLLECTIONS,
  buildExportSheets,
  createExcelWorkbook,
  excelFileName,
  readAllExportData,
  type ExportCollectionName,
  type ExportData,
  type ExportRecord,
} from './excelExport';

const record = (id: string, fields: ExportRecord = {}): ExportRecord => ({ id, ...fields });

function fixture(): ExportData {
  const data = Object.fromEntries(EXPORT_COLLECTIONS.map((name) => [name, []])) as unknown as ExportData;
  data.purchases = [
    record('purchase-1', {
      billNo: 'MB-01', date: '2026-11-01', quantity: 1.125, rate: 123.456, totalAmount: 139.01,
      items: [{ materialId: 'mat-1', materialName: '2 KG Bottom', quantity: 1.125, rate: 123.456, amount: 139.01 }],
      payments: [{ id: 'purchase-payment-1', date: '2026-11-01', amount: 100, paymentMode: 'CASH' }],
      settlementDiscounts: [{ id: 'purchase-discount-1', amount: 2.5, stage: 'SETTLEMENT' }],
      createdAt: '2026-11-01T10:00:00.000Z',
    }),
    record('purchase-legacy', { billNo: 'MB-00', materialId: 'mat-legacy', materialName: 'Folding', quantity: 2, rate: 10 }),
  ];
  data.sales = [record('sale-1', {
    invoiceNo: 'KP-01', date: '2026-11-02', taxPercent: 0, totalAmount: 700,
    items: [{ productId: 'product-1', productName: '1 KG Box', quantity: 2.5, rate: 280, total: 700 }],
    payments: [{ id: 'sale-payment-1', amount: 700, paymentMode: 'UPI' }],
    editHistory: [{ reason: 'Test', previous: { amountPaid: 0 } }],
  })];
  data.production_batches = [
    record('batch-active', { batchNumber: 'B-1', productId: 'product-1', productName: '1 KG Box', quantityProduced: 10, lines: [{ id: 'embedded-line', quantityProduced: 10 }] }),
    record('batch-with-dedicated-line', { batchNumber: 'B-2', productId: 'product-2', productName: '2 KG Box', quantityProduced: 5 }),
  ];
  data.production_lines = [record('line-active', { productionBatchId: 'batch-with-dedicated-line', productId: 'product-2', quantityProduced: 5, labourRatePerUnit: 1 })];
  data.production_reset_archive = [record('archive-1', {
    originalId: 'batch-old', archivedAt: '2026-11-19T10:00:00.000Z',
    originalData: { id: 'batch-old', batchNumber: 'B-OLD', productId: 'product-1', quantityProduced: 20 },
    originalLines: [{ id: 'line-old', productionBatchId: 'batch-old', quantityProduced: 20 }],
  })];
  data.production_reset_runs = [record('reset-1', { status: 'COMMITTED', batches: 38 })];
  data.materials = [record('mat-1', { name: '2 KG Bottom', currentStock: 164, avgRate: 2.345, createdAt: '2026-01-01T00:00:00.000Z' })];
  data.products = [record('product-1', { name: '1 KG Box', currentStock: 697, salePrice: 280, sourcingType: 'MANUFACTURED' })];
  data.boms = [record('bom-1', { boxName: '1 KG Box', labourCostPerUnit: 1, items: [{ materialId: 'mat-1', quantityNeeded: 1, unitCost: 2.345 }] })];
  data.stock_ledger = [
    record('ledger-1', { itemId: 'mat-1', date: '2026-11-01', type: 'IN', quantity: 3500, balanceAfter: 3500 }),
    record('ledger-adjustment', { itemId: 'mat-1', type: 'ADJUSTMENT', quantity: -1, balanceAfter: 164 }),
    record('ledger-wastage', { itemId: 'mat-1', type: 'OUT', movementType: 'MATERIAL_WASTAGE', quantity: 1, balanceAfter: 163 }),
  ];
  data.customer_payments = [record('customer-payment-1', { customerId: 'customer-1', amount: 700, paymentMode: 'UPI' })];
  data.supplier_payments = [record('supplier-payment-1', { supplierId: 'supplier-1', amount: 1000, status: 'ACTIVE' })];
  data.wages = [record('wage-1', { workerId: 'worker-1', amount: 0, type: 'ADVANCE' })];
  data.workers = [record('worker-1', { name: 'Vishnu', rate: 0, active: true })];
  data.customers = [record('customer-1', { name: 'Customer', balanceDue: 0 })];
  data.suppliers = [record('supplier-1', { name: 'Supplier', balanceDue: 100 })];
  data.business_profile = [record('profile-1', { businessName: 'Karni Productions' })];
  return data;
}

describe('complete read-only Excel export', () => {
  it('creates separate detailed sheets for every requested module and supporting records', () => {
    const sheets = buildExportSheets(fixture());
    expect(sheets.map((sheet) => sheet.name)).toEqual([
      'Export Info', 'Purchases', 'Purchase Items', 'Sales', 'Sales Items', 'Production', 'Production Items',
      'Raw Material Stock', 'Finished Goods Stock', 'Stock Adjustments', 'Stock Ledger', 'Payments', 'Expenses',
      'Raw Material Master', 'Product Master', 'BOM Master', 'BOM Items', 'Worker Master', 'Customer Master',
      'Supplier Master', 'Production Archive', 'Production Reset Runs', 'Business Profile',
    ]);
    expect(sheets.find((sheet) => sheet.name === 'Purchases')?.rows).toHaveLength(2);
    expect(sheets.find((sheet) => sheet.name === 'Sales')?.rows).toHaveLength(1);
    expect(sheets.find((sheet) => sheet.name === 'Production')?.rows).toHaveLength(3);
    expect(sheets.find((sheet) => sheet.name === 'Production Items')?.rows).toHaveLength(3);
    expect(sheets.find((sheet) => sheet.name === 'Stock Ledger')?.rows).toHaveLength(3);
    expect(sheets.find((sheet) => sheet.name === 'Expenses')?.rows).toHaveLength(0);
  });

  it('preserves exact dates, decimal quantities/rates/amounts, IDs, nested history and source records without mutation', () => {
    const data = fixture();
    const before = structuredClone(data);
    const sheets = buildExportSheets(data);
    const purchase = sheets.find((sheet) => sheet.name === 'Purchases')?.rows[0];
    expect(purchase?.['Document ID']).toBe('purchase-1');
    expect(purchase?.['date']).toBe('2026-11-01');
    expect(purchase?.['quantity']).toBe(1.125);
    expect(purchase?.['rate']).toBe(123.456);
    expect(JSON.parse(String(purchase?.['Full Record JSON']))).toEqual(data.purchases[0]);
    const sale = sheets.find((sheet) => sheet.name === 'Sales')?.rows[0];
    expect(JSON.parse(String(sale?.['editHistory']))).toEqual(data.sales[0]?.['editHistory']);
    expect(data).toEqual(before);
  });

  it('exports legacy and embedded items, archived production lines, all payment kinds and only explicit stock adjustments', () => {
    const sheets = buildExportSheets(fixture());
    const purchaseItems = sheets.find((sheet) => sheet.name === 'Purchase Items')?.rows ?? [];
    expect(purchaseItems.map((row) => row['Parent Document ID'])).toEqual(['purchase-1', 'purchase-legacy']);
    const productionItems = sheets.find((sheet) => sheet.name === 'Production Items')?.rows ?? [];
    expect(productionItems.map((row) => row['Document ID'])).toEqual(expect.arrayContaining(['line-active', 'embedded-line', 'line-old']));
    const payments = sheets.find((sheet) => sheet.name === 'Payments')?.rows ?? [];
    expect(payments.map((row) => row['Document ID'])).toEqual(expect.arrayContaining([
      'customer-payment-1', 'supplier-payment-1', 'wage-1', 'purchase-payment-1', 'purchase-discount-1', 'sale-payment-1',
    ]));
    const adjustments = sheets.find((sheet) => sheet.name === 'Stock Adjustments')?.rows ?? [];
    expect(adjustments.map((row) => row['Document ID'])).toEqual(['ledger-adjustment', 'ledger-wastage']);
  });

  it('reads every collection through the injected read-only reader and reports progress', async () => {
    const reads: ExportCollectionName[] = [];
    const progress: number[] = [];
    const data = await readAllExportData(
      ({ completed }) => progress.push(completed),
      async (name) => { reads.push(name); return [record(`${name}-id`)]; },
    );
    expect(reads).toEqual(EXPORT_COLLECTIONS);
    expect(EXPORT_COLLECTIONS.every((name) => data[name].length === 1)).toBe(true);
    expect(progress.at(-1)).toBe(EXPORT_COLLECTIONS.length);
  });

  it('writes a real XLSX workbook that can be read back with all sheets and values intact', async () => {
    const { workbook, sheets } = await createExcelWorkbook(fixture());
    const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const parsed = XLSX.read(bytes, { type: 'array', raw: true });
    expect(parsed.SheetNames).toEqual(sheets.map((sheet) => sheet.name));
    const purchases = XLSX.utils.sheet_to_json<Record<string, unknown>>(parsed.Sheets['Purchases']!, { raw: true });
    expect(purchases[0]?.['Document ID']).toBe('purchase-1');
    expect(purchases[0]?.['rate']).toBe(123.456);
    expect(JSON.parse(String(purchases[0]?.['Full Record JSON']))).toEqual(fixture().purchases[0]);
    expect(parsed.Sheets['Expenses']).toBeDefined();
  });

  it('uses a filesystem-safe XLSX filename', () => {
    expect(excelFileName(new Date('2026-12-04T12:48:00.000Z'))).toBe('Karni_SweetBox_All_Data_2026-12-04T12-48-00.xlsx');
  });

  it('keeps zero-valued wages and expenses as numeric cells instead of dropping them', () => {
    const data = fixture();
    data.expenses = [record('expense-zero', { amount: 0, title: 'Zero-value audit record' })];
    const sheets = buildExportSheets(data);
    expect(sheets.find((sheet) => sheet.name === 'Payments')?.rows.find((row) => row['Document ID'] === 'wage-1')?.['amount']).toBe(0);
    expect(sheets.find((sheet) => sheet.name === 'Expenses')?.rows[0]?.['amount']).toBe(0);
  });
});
