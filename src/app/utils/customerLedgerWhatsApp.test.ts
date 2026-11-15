import { describe, expect, it } from 'vitest';
import { buildCustomerLedgerMessage, customerLedgerWhatsAppUrl, customerWhatsAppPhone } from './customerLedgerWhatsApp';

describe('WhatsApp customer ledger', () => {
  it('includes totals and every transaction with date, invoice, debit, credit and running balance', () => {
    const message = buildCustomerLedgerMessage(
      { name: 'Ram', shopName: 'Ram Sweets', totalBilled: 1000, totalPaid: 400, totalDiscountsAllowed: 50, balanceDue: 550 },
      [
        { date: '2026-11-01', refNo: 'KP-02', particulars: 'Sales Invoice', debit: 1000, credit: 0, discount: 0, runningBalance: 1000 },
        { date: '2026-11-02', refNo: 'PAY-1', particulars: 'Payment Received', debit: 0, credit: 400, discount: 50, runningBalance: 550 },
      ],
    );
    expect(message).toContain('Ram Sweets (Ram)');
    expect(message).toContain('*Total Billed:* ₹1000.00');
    expect(message).toContain('*Received:* ₹400.00');
    expect(message).toContain('*Discounts:* ₹50.00');
    expect(message).toContain('*Balance Due:* ₹550.00');
    expect(message).toContain('KP-02 | ₹1000.00 | ₹0.00 | ₹0.00 | ₹1000.00');
    expect(message).toContain('PAY-1 | ₹0.00 | ₹400.00 | ₹50.00 | ₹550.00');
  });

  it('uses the saved Indian mobile number and pre-fills the encoded message', () => {
    expect(customerWhatsAppPhone('98765 43210')).toBe('919876543210');
    expect(customerWhatsAppPhone('09876543210')).toBe('919876543210');
    const url = customerLedgerWhatsAppUrl('9876543210', 'Ledger ₹100\nKP-02');
    expect(url).toBe('https://wa.me/919876543210?text=Ledger%20%E2%82%B9100%0AKP-02');
    expect(() => customerWhatsAppPhone('123')).toThrow('valid 10-digit');
  });
});
