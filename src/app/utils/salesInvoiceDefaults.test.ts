import { describe, expect, it } from 'vitest';
import { DEFAULT_SALES_GST_PERCENT, nextSalesInvoiceNumber } from './salesInvoiceDefaults';

describe('sales invoice defaults', () => {
  it('reserves the already used KP-01 and starts at KP-02', () => {
    expect(nextSalesInvoiceNumber([])).toBe('KP-02');
    expect(nextSalesInvoiceNumber([{ invoiceNo: 'KP-01' }])).toBe('KP-02');
  });
  it('continues KP-03 then KP-04 from saved invoices', () => {
    const sales = [{ invoiceNo: 'KP-01' }, { invoiceNo: 'KP-02' }];
    expect(nextSalesInvoiceNumber(sales)).toBe('KP-03');
    expect(nextSalesInvoiceNumber([...sales, { invoiceNo: 'KP-03' }])).toBe('KP-04');
  });
  it('uses the highest KP number regardless of order or unrelated formats', () => {
    expect(nextSalesInvoiceNumber([{ invoiceNo: 'KP-09' }, { invoiceNo: 'SBM-2026-9999' }, { invoiceNo: 'KP-02' }])).toBe('KP-10');
  });
  it('defaults new invoices to zero GST', () => {
    expect(DEFAULT_SALES_GST_PERCENT).toBe(0);
  });
});