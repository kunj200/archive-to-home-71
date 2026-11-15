export const DEFAULT_SALES_GST_PERCENT = 0;

/** KP-01 is already used; continue above the highest existing KP number. */
export function nextSalesInvoiceNumber(sales: readonly { invoiceNo: string }[]): string {
  const highest = sales.reduce((max, sale) => {
    const match = /^KP-(\d+)$/i.exec(sale.invoiceNo.trim());
    return match ? Math.max(max, Number(match[1])) : max;
  }, 1);
  return `KP-${String(highest + 1).padStart(2, '0')}`;
}