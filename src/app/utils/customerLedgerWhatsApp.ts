import type { Customer } from '../types';
import { formatDate } from './formatters';

export interface WhatsAppLedgerRow {
  date: string;
  refNo: string;
  particulars: string;
  debit: number;
  credit: number;
  discount: number;
  runningBalance: number;
}

const amount = (value: number) => `₹${(Number(value) || 0).toFixed(2)}`;

export function customerWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  throw new Error('Save a valid 10-digit Indian mobile number for this customer before opening WhatsApp.');
}

export function buildCustomerLedgerMessage(
  customer: Pick<Customer, 'name' | 'shopName' | 'totalBilled' | 'totalPaid' | 'balanceDue' | 'totalDiscountsAllowed'>,
  rows: readonly WhatsAppLedgerRow[],
  businessName = 'Karni Productions',
): string {
  const lines = [
    `*${businessName} — Customer Ledger*`,
    `*Customer:* ${customer.shopName ? `${customer.shopName} (${customer.name})` : customer.name}`,
    '',
    `*Total Billed:* ${amount(customer.totalBilled)}`,
    `*Received:* ${amount(customer.totalPaid)}`,
    `*Discounts:* ${amount(customer.totalDiscountsAllowed || 0)}`,
    `*Balance Due:* ${amount(customer.balanceDue)}`,
    '',
    '*Transactions (Date | Invoice | Debit | Credit | Discount | Balance)*',
  ];
  if (!rows.length) lines.push('No transactions recorded.');
  for (const row of rows) {
    lines.push(`${formatDate(row.date)} | ${row.refNo} | ${amount(row.debit)} | ${amount(row.credit)} | ${amount(row.discount)} | ${amount(row.runningBalance)}`);
    lines.push(`  ${row.particulars}`);
  }
  lines.push('', 'Thank you.');
  return lines.join('\n');
}

export function customerLedgerWhatsAppUrl(phone: string, message: string): string {
  return `https://wa.me/${customerWhatsAppPhone(phone)}?text=${encodeURIComponent(message)}`;
}
