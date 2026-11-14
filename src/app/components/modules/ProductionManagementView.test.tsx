// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductionManagementView } from './ProductionManagementView';

const { useDataMock, recordProductionBatch, updateProductionBatch } = vi.hoisted(() => ({
  useDataMock: vi.fn(),
  recordProductionBatch: vi.fn(),
  updateProductionBatch: vi.fn(),
}));

vi.mock('../../context/DataContext', () => ({ useData: useDataMock }));

const workers = [
  { id: 'worker-1', userId: 'owner-1', name: 'Amit Kumar', role: 'SUPERVISOR', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
  { id: 'worker-2', userId: 'owner-1', name: 'Zoya Khan', role: 'PASTING_MASTER', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
  { id: 'worker-3', userId: 'owner-1', name: 'Inactive Worker', role: 'HELPER', phone: '', wageType: 'DAILY', rate: 500, active: false, createdAt: '2026-01-01' },
];

const product = {
  id: 'product-1', userId: 'owner-1', name: 'Classic Sweet Box', size: '1 KG', category: 'SWEET_BOX',
  unit: 'PCS', salePrice: 12.5, currentStock: 0, minStockAlert: 0, estCost: 7.65, createdAt: '2026-01-01',
};

function mockData(overrides: Record<string, unknown> = {}) {
  useDataMock.mockReturnValue({
    productionBatches: [], products: [product], boms: [], materials: [], inventoryItems: [], workers,
    recordProductionBatch, updateProductionBatch, stockLedger: [], ...overrides,
  });
}

describe('ProductionManagementView worker dropdown', () => {
  beforeEach(() => {
    recordProductionBatch.mockReset().mockResolvedValue('batch-new');
    updateProductionBatch.mockReset().mockResolvedValue(undefined);
    mockData();
  });

  afterEach(cleanup);

  it('starts unselected, lists active workers only, and saves the chosen worker ID and exact name', async () => {
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Start Production/ }));

    const select = screen.getByLabelText(/Karigar \/ Supervisor/) as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      '-- Select Karigar / Supervisor --', 'Amit Kumar', 'Zoya Khan',
    ]);
    expect((screen.getByRole('button', { name: 'Select Karigar / Supervisor' }) as HTMLButtonElement).disabled).toBe(true);
    expect(recordProductionBatch).not.toHaveBeenCalled();

    fireEvent.change(select, { target: { value: 'worker-2' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirm Production/ }));

    await waitFor(() => expect(recordProductionBatch).toHaveBeenCalledTimes(1));
    expect(recordProductionBatch.mock.calls[0]?.[0]).toMatchObject({
      karigarId: 'worker-2',
      karigarName: 'Zoya Khan',
    });
    expect(updateProductionBatch).not.toHaveBeenCalled();
  });

  it('shows the previously saved worker when editing and saves a replacement selection on the same batch', async () => {
    mockData({
      productionBatches: [{
        id: 'batch-1', userId: 'owner-1', batchNumber: 'BATCH-1', date: '2026-11-14', productId: product.id,
        productName: 'Classic Sweet Box (1 KG)', quantityProduced: 10, karigarId: 'worker-2', karigarName: 'Zoya Khan',
        totalLabourCost: 10, totalMaterialCost: 0, unitCost: 1, createdAt: '2026-11-14', materialsConsumed: [],
      }],
    });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit batch BATCH-1' }));

    const select = screen.getByLabelText(/Karigar \/ Supervisor/) as HTMLSelectElement;
    expect(select.value).toBe('worker-2');
    expect(select.selectedOptions[0]?.textContent).toBe('Zoya Khan');

    fireEvent.change(select, { target: { value: 'worker-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Batch Changes/ }));
    await waitFor(() => expect(updateProductionBatch).toHaveBeenCalledTimes(1));
    expect(updateProductionBatch.mock.calls[0]?.[0]).toBe('batch-1');
    expect(updateProductionBatch.mock.calls[0]?.[1]).toMatchObject({ karigarId: 'worker-1', karigarName: 'Amit Kumar' });
    expect(recordProductionBatch).not.toHaveBeenCalled();
  });

  it('explains how to proceed when no active workers exist and prevents saving', () => {
    mockData({ workers: [workers[2]] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Start Production/ }));

    expect(screen.getByText(/No active workers found\. Add workers in Worker Master/)).toBeTruthy();
    expect((screen.getByLabelText(/Karigar \/ Supervisor/) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Select Karigar / Supervisor' }) as HTMLButtonElement).disabled).toBe(true);
    expect(recordProductionBatch).not.toHaveBeenCalled();
  });
});
