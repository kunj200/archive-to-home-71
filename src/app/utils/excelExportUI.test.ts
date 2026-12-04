import { describe, expect, it } from 'vitest';
import { buildExportSheets, EXPORT_COLLECTIONS, type ExportData } from './excelExport';

function emptyData(): ExportData {
  return Object.fromEntries(EXPORT_COLLECTIONS.map((name) => [name, []])) as unknown as ExportData;
}

describe('Excel export edge cases', () => {
  it('keeps every module sheet when the database has no records', () => {
    const sheets = buildExportSheets(emptyData());
    expect(sheets).toHaveLength(23);
    expect(sheets.find((sheet) => sheet.name === 'Expenses')?.rows).toEqual([]);
    expect(sheets.find((sheet) => sheet.name === 'Purchases')?.rows).toEqual([]);
  });

  it('retains very long nested data in consecutive Excel-safe JSON parts', () => {
    const data = emptyData();
    const longValue = 'x'.repeat(60_500);
    data.expenses = [{ id: 'expense-long', title: longValue, amount: 0.01 }];
    const row = buildExportSheets(data).find((sheet) => sheet.name === 'Expenses')?.rows[0];
    expect(row?.['title']).toHaveLength(30_000);
    expect(row?.['title (part 2)']).toHaveLength(30_000);
    expect(row?.['title (part 3)']).toHaveLength(500);
    const fullJson = `${row?.['Full Record JSON'] ?? ''}${row?.['Full Record JSON (part 2)'] ?? ''}${row?.['Full Record JSON (part 3)'] ?? ''}`;
    expect(JSON.parse(fullJson)).toEqual(data.expenses[0]);
  });
});
