// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductionManagementView } from './ProductionManagementView';

const { useDataMock, recordProductionBatch, updateProductionBatch, deleteProductionBatch } = vi.hoisted(() => ({
  useDataMock: vi.fn(),
  recordProductionBatch: vi.fn(),
  updateProductionBatch: vi.fn(),
  deleteProductionBatch: vi.fn(),
}));

vi.mock('../../context/DataContext', () => ({ useData: useDataMock }));

const workers = [
  { id: 'worker-1', userId: 'owner-1', name: 'Amit Kumar', role: 'SUPERVISOR', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
  { id: 'worker-2', userId: 'owner-1', name: 'Zoya Khan', role: 'PASTING_MASTER', phone: '', wageType: 'DAILY', rate: 500, active: true, createdAt: '2026-01-01' },
  { id: 'worker-3', userId: 'owner-1', name: 'Inactive Worker', role: 'HELPER', phone: '', wageType: 'DAILY', rate: 500, active: false, createdAt: '2026-01-01' },
];

const product = {
  id: 'product-1', userId: 'owner-1', name: 'Classic Sweet Box', size: '1 KG', category: 'SWEET_BOX',
  unit: 'PCS', salePrice: 12.5, currentStock: 1000, minStockAlert: 0, estCost: 7.65, createdAt: '2026-01-01',
};

const existingBatch = {
  id: 'batch-1', userId: 'owner-1', batchNumber: 'BATCH-1', date: '2026-11-14', productId: product.id,
  productName: 'Classic Sweet Box (1 KG)', quantityProduced: 10, karigarId: 'worker-2', karigarName: 'Zoya Khan',
  labourRatePerUnit: 1, totalLabourCost: 10, totalMaterialCost: 0, unitCost: 1, createdAt: '2026-11-14', materialsConsumed: [],
};

const bomWithLabour = (labourCostPerUnit: number) => ({
  id: 'bom-1', userId: 'owner-1', boxName: product.name, productId: product.id, batchBaseQty: 1000,
  items: [], labourCostPerUnit, printingCostPerUnit: 0, estimatedCostPerUnit: labourCostPerUnit, createdAt: '2026-01-01',
});

function mockData(overrides: Record<string, unknown> = {}) {
  useDataMock.mockReturnValue({
    productionBatches: [], products: [product], boms: [], materials: [], inventoryItems: [], workers,
    recordProductionBatch, updateProductionBatch, deleteProductionBatch, stockLedger: [], ...overrides,
  });
}

async function openNewAndChooseWorker() {
  fireEvent.click(screen.getByRole('button', { name: /Start Production/ }));
  fireEvent.change(screen.getByLabelText(/Karigar \/ Supervisor/), { target: { value: 'worker-2' } });
}

describe('ProductionManagementView worker dropdown', () => {
  beforeEach(() => {
    recordProductionBatch.mockReset().mockResolvedValue('batch-new');
    updateProductionBatch.mockReset().mockResolvedValue(undefined);
    deleteProductionBatch.mockReset().mockResolvedValue(undefined);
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
    expect(recordProductionBatch.mock.calls[0]?.[0]).toMatchObject({ karigarId: 'worker-2', karigarName: 'Zoya Khan' });
    expect(updateProductionBatch).not.toHaveBeenCalled();
  });

  it('shows the previously saved worker when editing and saves a replacement selection on the same batch', async () => {
    mockData({ productionBatches: [existingBatch] });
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

  it('excludes ready-made products from new production but preserves them on historical batch edits', () => {
    const ready = { ...product, id: 'ready-4-laddu', name: '4 Laddu Box', size: '4 Laddu', sourcingType: 'READY_MADE' };
    const historical = { ...existingBatch, id: 'batch-ready', batchNumber: 'BATCH-READY', productId: ready.id, productName: '4 Laddu Box (4 Laddu)' };
    mockData({ products: [product, ready] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Start Production/ }));
    expect(screen.queryByRole('option', { name: /4 Laddu Box/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }));
    cleanup();
    mockData({ products: [product, ready], productionBatches: [historical] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit batch BATCH-READY' }));
    expect(screen.getByRole('option', { name: /4 Laddu Box/ })).toBeTruthy();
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

describe('ProductionManagementView labour and deletion', () => {
  beforeEach(() => {
    recordProductionBatch.mockReset().mockResolvedValue('batch-new');
    updateProductionBatch.mockReset().mockResolvedValue(undefined);
    deleteProductionBatch.mockReset().mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('adds three distinct products, saves separate lines with the shared worker, and removes a row before saving', async () => {
    const second = { ...product, id: 'product-2', name: 'Second Box' };
    const third = { ...product, id: 'product-3', name: 'Third Box' };
    mockData({ products: [product, second, third], boms: [bomWithLabour(1), { ...bomWithLabour(0.5), id:'bom-2',productId:second.id }, { ...bomWithLabour(0),id:'bom-3',productId:third.id }] });
    render(<ProductionManagementView />);
    await openNewAndChooseWorker();
    fireEvent.click(screen.getByRole('button',{name:/Add Product/}));
    fireEvent.change(screen.getByRole('combobox',{name:'Product 2 model'}),{target:{value:second.id}});
    fireEvent.click(screen.getByRole('button',{name:/Add Product/}));
    fireEvent.change(screen.getByRole('combobox',{name:'Product 3 model'}),{target:{value:third.id}});
    expect((within(screen.getByRole('combobox',{name:'Product 3 model'})).getByRole('option',{name:/Classic Sweet Box/}) as HTMLOptionElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:/Confirm Production/}));
    await waitFor(()=>expect(recordProductionBatch).toHaveBeenCalledTimes(1));
    expect(recordProductionBatch.mock.calls[0]?.[0]).toMatchObject({quantityProduced:3000,totalLabourCost:1500,karigarId:'worker-2',lines:[{productId:product.id},{productId:second.id},{productId:third.id}]});
    fireEvent.click(screen.getByRole('button',{name:/Start Production/}));
    fireEvent.click(screen.getByRole('button',{name:/Add Product/}));
    fireEvent.click(screen.getByRole('button',{name:'Remove product 2'}));
    expect(screen.queryByRole('combobox',{name:'Product 2 model'})).toBeNull();
  });

  it.each([
    [1, 1000],
    [0.5, 500],
    [0, 0],
  ])('saves 1,000 boxes at ₹%s per box as ₹%s without adding the worker rate', async (rate, expected) => {
    mockData({ boms: [bomWithLabour(rate)] });
    render(<ProductionManagementView />);
    await openNewAndChooseWorker();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Production/ }));
    await waitFor(() => expect(recordProductionBatch).toHaveBeenCalledTimes(1));
    expect(recordProductionBatch.mock.calls[0]?.[0]).toMatchObject({
      quantityProduced: 1000,
      labourRatePerUnit: rate,
      totalLabourCost: expected,
    });
  });

  it('keeps the saved historical labour rate when the current BOM rate has changed', async () => {
    mockData({ productionBatches: [existingBatch], boms: [bomWithLabour(9)] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit batch BATCH-1' }));
    fireEvent.click(screen.getByRole('button', { name: /Save Batch Changes/ }));
    await waitFor(() => expect(updateProductionBatch).toHaveBeenCalledTimes(1));
    expect(updateProductionBatch.mock.calls[0]?.[1]).toMatchObject({ labourRatePerUnit: 1, totalLabourCost: 10 });
  });

  it('requires explicit batch-specific confirmation before deleting', async () => {
    mockData({ productionBatches: [existingBatch] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete batch BATCH-1' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Production Batch?' });
    expect(within(dialog).getByText('BATCH-1')).toBeTruthy();
    expect(within(dialog).getByText('Classic Sweet Box (1 KG)')).toBeTruthy();
    expect(within(dialog).getByText('10 PCS')).toBeTruthy();
    expect(within(dialog).getByText(/exact negative balance/)).toBeTruthy();
    expect(deleteProductionBatch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete Batch & Reverse Stock' }));
    await waitFor(() => expect(deleteProductionBatch).toHaveBeenCalledWith('batch-1'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows an atomic deletion failure and keeps the batch visible', async () => {
    deleteProductionBatch.mockRejectedValue(new Error('Atomic deletion failed. No records or stock were changed.'));
    mockData({ productionBatches: [existingBatch] });
    render(<ProductionManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete batch BATCH-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Batch & Reverse Stock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Atomic deletion failed');
    expect(screen.getByRole('button', { name: 'Delete batch BATCH-1' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Delete Production Batch?' })).toBeTruthy();
  });
});
