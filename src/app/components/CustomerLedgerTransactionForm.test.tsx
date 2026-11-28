import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CustomerLedgerTransactionForm } from './CustomerLedgerTransactionForm';
import { buildCustomerLedger, type LedgerEditValues, type LedgerTarget } from '../utils/customerLedgerTransactions';
import type { CustomerPayment, Sale } from '../types';
afterEach(cleanup);
const receipt: CustomerPayment = { id: 'test', userId: 'owner', customerId: 'cust', customerName: 'Customer', amount: 700, date: '2026-11-01', paymentMode: 'CASH', createdAt: '2026-11-01T00:00:00Z' };
const row = buildCustomerLedger([], [receipt], 'cust')[0];
type Save = (target: LedgerTarget, values: LedgerEditValues, action: 'EDIT' | 'DELETE', reason: string, requestId: string) => Promise<void>;
function setup(save: Save, action: 'EDIT' | 'DELETE' = 'EDIT') {
  if (!row) throw new Error('Missing test receipt');
  render(<CustomerLedgerTransactionForm row={row} sales={[] as Sale[]} receipts={[receipt]} customerId="cust" action={action} onClose={vi.fn()} onSave={save} />);
  fireEvent.change(screen.getByLabelText('Correction Reason *'), { target: { value: 'Wrong amount' } });
}
describe('customer ledger save behavior', () => {
  it('submits the corrected amount and mode once while a save is pending', async () => {
    let finish: (() => void) | undefined;
    const save = vi.fn<Save>(() => new Promise<void>((resolve) => { finish = resolve; }));
    setup(save);
    fireEvent.change(screen.getByLabelText('Payment Amount'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Payment Mode'), { target: { value: 'BANK_TRANSFER' } });
    const button = screen.getByRole('button', { name: 'Save Changes' });
    fireEvent.click(button); fireEvent.click(button);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[1]).toMatchObject({ amount: 500, paymentMode: 'BANK_TRANSFER' });
    finish?.(); await waitFor(() => expect(screen.getByRole('button', { name: 'Save Changes' })).not.toBeDisabled());
  });
  it('retains the same request identity on an unchanged retry after an unconfirmed save', async () => {
    const save = vi.fn<Save>().mockRejectedValue(new Error('Confirmation unavailable'));
    setup(save);
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[0]?.[4]).toEqual(save.mock.calls[1]?.[4]);
    expect(screen.getByRole('alert')).toHaveTextContent('Confirmation unavailable');
  });
});