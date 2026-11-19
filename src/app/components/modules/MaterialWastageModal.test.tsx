// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaterialWastageModal } from './MaterialWastageModal';
import type { Material } from '../../types';

const materials: Material[] = [
  { id: 'bottom', userId: 'owner', name: '2 KG Box Bottom', category: 'BOTTOM', unit: 'PCS', currentStock: 164, minStockAlert: 0, avgRate: 3.82, createdAt: '2026-01-01' },
  { id: 'folding', userId: 'owner', name: '1 KG Folding', category: 'FOLDING', unit: 'PCS', currentStock: 1171, minStockAlert: 0, avgRate: 2.1, createdAt: '2026-01-01' },
  { id: 'patti', userId: 'owner', name: '1 KG Patti', category: 'PATTI', unit: 'KG', currentStock: 10, minStockAlert: 0, avgRate: 80, isPatti: true, piecesPerKg: 40, createdAt: '2026-01-01' },
];

afterEach(cleanup);

describe('MaterialWastageModal', () => {
  it('shows every required field without saving or changing stock when opened', () => {
    const save = vi.fn();
    render(<MaterialWastageModal materials={materials} stockLedger={[]} onClose={vi.fn()} recordMaterialWastage={save} />);
    expect(screen.getByLabelText(/Date/)).toBeTruthy();
    expect(screen.getByLabelText(/Material \//)).toBeTruthy();
    expect(screen.getByLabelText(/Box Size/)).toBeTruthy();
    expect(screen.getByLabelText(/Quantity/)).toBeTruthy();
    expect(screen.getByLabelText(/Unit/)).toBeTruthy();
    expect(screen.getByLabelText(/Reason/)).toBeTruthy();
    expect(screen.getByLabelText(/Remarks/)).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it('submits Patti in PCS for existing KG conversion', async () => {
    const save = vi.fn().mockResolvedValue('waste-1');
    render(<MaterialWastageModal materials={materials} stockLedger={[]} onClose={vi.fn()} recordMaterialWastage={save} />);
    fireEvent.change(screen.getByLabelText(/Material \//), { target: { value: 'patti' } });
    fireEvent.change(screen.getByLabelText(/Unit/), { target: { value: 'PCS' } });
    fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Damaged' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Wastage Entry/ }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ materialId: 'patti', boxSize: '1 KG', quantity: 100, unit: 'PCS', reason: 'Damaged' })));
  });
});
