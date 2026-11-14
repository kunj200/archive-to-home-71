// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LabourWagesView } from './LabourWagesView';

const { useDataMock, recordWage, addWorker } = vi.hoisted(() => ({
  useDataMock: vi.fn(),
  recordWage: vi.fn(),
  addWorker: vi.fn(),
}));

vi.mock('../../context/DataContext', () => ({ useData: useDataMock }));

const workers = [
  { id: 'w-1', userId: 'owner-1', name: 'Amit Kumar', role: 'SUPERVISOR', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
  { id: 'w-2', userId: 'owner-1', name: 'Zoya Khan', role: 'PASTING_MASTER', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
];

const batches = [
  { id: 'b-1', userId: 'owner-1', batchNumber: 'B-1', date: '2026-11-14', productId: 'p-1', productName: 'Box', quantityProduced: 100, karigarId: 'w-1', karigarName: 'Amit Kumar', totalLabourCost: 100, totalMaterialCost: 0, unitCost: 1, createdAt: '2026-11-14' },
  { id: 'b-2', userId: 'owner-1', batchNumber: 'B-2', date: '2026-11-14', productId: 'p-1', productName: 'Box', quantityProduced: 50, karigarId: 'w-2', karigarName: 'Zoya Khan', totalLabourCost: 50, totalMaterialCost: 0, unitCost: 1, createdAt: '2026-11-14' },
];

const wages = [
  { id: 'pay-1', userId: 'owner-1', workerId: 'w-1', workerName: 'Amit Kumar', date: '2026-11-14', type: 'WAGE_PAYMENT', amount: 20, status: 'PAID', createdAt: '2026-11-14' },
  { id: 'adv-1', userId: 'owner-1', workerId: 'w-1', workerName: 'Amit Kumar', date: '2026-11-14', type: 'ADVANCE', amount: 5, status: 'PAID', createdAt: '2026-11-14' },
  { id: 'pending-1', userId: 'owner-1', workerId: 'w-1', workerName: 'Amit Kumar', date: '2026-11-14', type: 'WAGE_PAYMENT', amount: 100, status: 'PENDING', createdAt: '2026-11-14' },
];

describe('LabourWagesView Pay Labour workflow', () => {
  beforeEach(() => {
    recordWage.mockReset();
    addWorker.mockReset();
    useDataMock.mockReturnValue({ workers, wages, productionBatches: batches, addWorker, recordWage });
  });

  afterEach(cleanup);

  it('pays the correct worker with mode and notes and ignores repeated submissions', async () => {
    let resolvePayment: ((id: string) => void) | undefined;
    recordWage.mockImplementation(() => new Promise<string>((resolve) => { resolvePayment = resolve; }));
    render(<LabourWagesView />);

    fireEvent.click(screen.getAllByRole('button', { name: /^Pay Labour/ })[0]!);
    const amountInput = screen.getByLabelText(/Labour Payment Amount/) as HTMLInputElement;
    expect(amountInput.value).toBe('75');
    expect((screen.getByLabelText(/Worker \//) as HTMLSelectElement).value).toBe('w-1');

    fireEvent.change(amountInput, { target: { value: '25.5' } });
    fireEvent.change(screen.getByLabelText(/Payment Mode/), { target: { value: 'UPI' } });
    fireEvent.change(screen.getByLabelText(/Remarks/), { target: { value: 'Partial labour settlement' } });

    const submit = screen.getByRole('button', { name: 'Pay Labour / भुगतान करें' });
    const form = submit.closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(recordWage).toHaveBeenCalledTimes(1);
    expect(recordWage.mock.calls[0]?.[0]).toMatchObject({
      workerId: 'w-1', workerName: 'Amit Kumar', type: 'WAGE_PAYMENT', status: 'PAID',
      amount: 25.5, paymentMode: 'UPI', remarks: 'Partial labour settlement',
    });

    await act(async () => { resolvePayment?.('wage-new'); });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Pay Labour / भुगतान करें' })).toBeNull());
  });
});
