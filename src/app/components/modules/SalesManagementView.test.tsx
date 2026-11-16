// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SalesManagementView } from './SalesManagementView';

const { useDataMock, recordSale, updateSale } = vi.hoisted(() => ({
  useDataMock: vi.fn(),
  recordSale: vi.fn(),
  updateSale: vi.fn(),
}));

vi.mock('../../context/DataContext', () => ({ useData: useDataMock }));

const products = [
  {
    id: 'box-1', userId: 'owner-1', name: '1 KG Sweet Box', nameHindi: '1 किलो मिठाई डिब्बा', size: '1 KG',
    category: 'SWEET_BOX', unit: 'PCS', sellingUnit: 'PCS', salePrice: 10, currentStock: 632, minStockAlert: 200,
    estCost: 5.9, createdAt: '2026-11-12', updatedAt: '2026-11-15',
  },
  {
    id: 'box-2', userId: 'owner-1', name: '2 KG Sweet Box', nameHindi: '2 किलो मिठाई डिब्बा', size: '2 KG',
    category: 'SWEET_BOX', unit: 'PCS', sellingUnit: 'PCS', salePrice: 32, currentStock: 290, minStockAlert: 200,
    estCost: 7.65, createdAt: '2026-11-12', updatedAt: '2026-11-15',
  },
];

const invoice = {
  id: 'sale-1', userId: 'owner-1', invoiceNo: 'KP-01', date: '2026-11-14', customerId: 'cust-1',
  customerName: 'Balaji Misthan Bhandar', customerPhone: '9876543210',
  items: [{ productId: 'box-2', productName: '2 KG Sweet Box (2 KG)', quantity: 20, rate: 10, total: 200 }],
  subtotal: 200, discount: 0, taxAmount: 0, totalAmount: 200, amountPaid: 200, balanceDue: 0,
  paymentStatus: 'PAID', paymentMode: 'CASH', taxPercent: 0, createdAt: '2026-11-14', updatedAt: '2026-11-14',
};

const ledger = [{
  id: 'led-1', userId: 'owner-1', itemType: 'BOX', itemId: 'box-2', itemName: '2 KG Sweet Box (2 KG)',
  date: '2026-11-14', type: 'OUT', quantity: 20, unit: 'PCS', balanceAfter: 270, referenceNo: 'KP-01',
  saleId: 'sale-1', createdAt: '2026-11-14',
}];

function mockData(overrides: Record<string, unknown> = {}) {
  useDataMock.mockReturnValue({
    sales: [invoice],
    customers: [{ id: 'cust-1', userId: 'owner-1', name: 'Balaji Misthan Bhandar', phone: '9876543210', balanceDue: 0, createdAt: '2026-11-01' }],
    products,
    stockLedger: ledger,
    businessProfile: { id: 'profile-1', userId: 'owner-1', businessName: 'Karni Productions', phone: '8955969219' },
    recordSale,
    updateSale,
    ...overrides,
  });
}

function productSelect(name = 'Item 1 sweet box product') {
  return screen.getByLabelText(new RegExp(name)) as HTMLSelectElement;
}

function optionTexts(select: HTMLSelectElement) {
  return Array.from(select.options).map((option) => option.textContent);
}

describe('SalesManagementView sweet box product name display', () => {
  beforeEach(() => {
    recordSale.mockReset();
    updateSale.mockReset();
    mockData();
  });

  afterEach(cleanup);

  it('lists every product by name in the new invoice dropdown and keeps the id-to-name mapping', () => {
    render(<SalesManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Create Invoice/ }));

    const select = productSelect();
    expect(optionTexts(select)).toEqual([
      '1 KG Sweet Box (1 KG) • Stock: 632 Pcs',
      '2 KG Sweet Box (2 KG) • Stock: 290 Pcs',
    ]);
    expect(select.value).toBe('box-1');
    expect(select.selectedOptions[0]?.textContent).toContain('1 KG Sweet Box');
    expect(select.selectedOptions[0]?.textContent).not.toMatch(/^\s*\d+\s*$/);
  });

  it('shows the saved product name when editing an existing invoice', () => {
    render(<SalesManagementView />);
    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    expect(editButtons.length).toBe(1);
    fireEvent.click(editButtons[0] as HTMLElement);

    const select = productSelect();
    expect(select.value).toBe('box-2');
    expect(select.selectedOptions[0]?.textContent).toContain('2 KG Sweet Box');
    expect(optionTexts(select)).toContain('2 KG Sweet Box (2 KG) • Stock: 290 Pcs');
  });

  it('keeps the name and recalculates the line when a different product is chosen', () => {
    render(<SalesManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Create Invoice/ }));

    const select = productSelect();
    fireEvent.change(select, { target: { value: 'box-2' } });

    expect(select.value).toBe('box-2');
    expect(select.selectedOptions[0]?.textContent).toContain('2 KG Sweet Box');
    expect(screen.getAllByDisplayValue('32').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹16,000').length).toBeGreaterThan(0);
  });
});

describe('SalesManagementView edit saving', () => {
  beforeEach(() => {
    recordSale.mockReset();
    updateSale.mockReset();
    mockData();
  });

  afterEach(cleanup);

  function openReasonDialog() {
    render(<SalesManagementView />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: /Continue to Edit Reason/ }));
    fireEvent.change(screen.getByPlaceholderText(/Example: Customer name/), { target: { value: 'Focused save test' } });
  }

  it('accepts only one click, shows Saving only while pending, then confirms success', async () => {
    let finish!: () => void;
    updateSale.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    openReasonDialog();

    const confirm = screen.getByRole('button', { name: 'Confirm & Save Edit' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(updateSale).toHaveBeenCalledTimes(1);
    const savingButtons = screen.getAllByRole('button', { name: 'Saving...' });
    expect(savingButtons).toHaveLength(2);
    savingButtons.forEach((button) => expect(button).toBeDisabled());

    finish();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Invoice KP-01 updated successfully.'));
    expect(screen.queryByRole('button', { name: 'Saving...' })).not.toBeInTheDocument();
  });

  it('shows the failure and retains entered invoice details without getting stuck', async () => {
    updateSale.mockRejectedValue(new Error('Network unavailable; no changes were saved.'));
    openReasonDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Save Edit' }));

    await waitFor(() => expect(screen.getByText('Network unavailable; no changes were saved.')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Saving...' })).not.toBeInTheDocument();
    expect(screen.getAllByDisplayValue('Balaji Misthan Bhandar').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Continue to Edit Reason/ }));
    expect(screen.getByDisplayValue('Focused save test')).toBeInTheDocument();
  });
});

describe('SalesManagementView create saving', () => {
  beforeEach(() => {
    recordSale.mockReset();
    updateSale.mockReset();
    mockData();
  });

  afterEach(cleanup);

  function openCreate() {
    render(<SalesManagementView />);
    fireEvent.click(screen.getByRole('button', { name: /Create Invoice/ }));
    fireEvent.change(screen.getAllByRole('combobox')[0] as HTMLElement, { target: { value: 'cust-1' } });
  }

  it('accepts one click and shows success only after the confirmed save resolves', async () => {
    let finish!: () => void;
    recordSale.mockImplementation(() => new Promise<string>((resolve) => { finish = () => resolve('sale-new'); }));
    openCreate();
    const create = screen.getByRole('button', { name: /Create Invoice & Dispatch/ });
    fireEvent.click(create);
    fireEvent.click(create);

    expect(recordSale).toHaveBeenCalledTimes(1);
    expect(recordSale.mock.calls[0]?.[1]).toMatch(/^sale_/);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(create).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Invoice KP-02 saved successfully.'));
    expect(screen.queryByRole('button', { name: 'Saving...' })).not.toBeInTheDocument();
  });

  it('keeps the invoice open with a clear network error when confirmation fails', async () => {
    recordSale.mockRejectedValue(new Error('Could not reach the server, so no save was confirmed. Check your connection and retry this invoice; the same submission cannot be saved twice.'));
    openCreate();
    fireEvent.click(screen.getByRole('button', { name: /Create Invoice & Dispatch/ }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the server, so no save was confirmed.'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Balaji Misthan Bhandar')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Invoice & Dispatch/ })).toBeEnabled();
  });
});
