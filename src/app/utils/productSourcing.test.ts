import { describe, expect, it } from 'vitest';
import { automaticProductSourcing, fixedManufacturingLabourRate, isReadyMadeProduct } from './productSourcing';
import { calculateReadyMadePurchaseStock } from './readyMadePurchase';

describe('ready-made product rules', () => {
  it.each(['2 Laddu Box', '4 Laddu Box', 'Pastry Box', '2 Pasty box'])('classifies %s as purchased finished goods', (name) => {
    expect(isReadyMadeProduct({ name })).toBe(true);
    expect(automaticProductSourcing(name)).toBe('READY_MADE');
    expect(fixedManufacturingLabourRate({ name })).toBe(0);
  });

  it('does not classify the four standard manufactured boxes as ready-made', () => {
    for (const name of ['2 KG Box', '1 KG Box', '1/2 KG Box', '1/4 KG Box']) {
      expect(isReadyMadeProduct({ name })).toBe(false);
    }
  });

  it('adds a purchase directly to finished stock with weighted average cost', () => {
    const result = calculateReadyMadePurchaseStock({ name: '4 Laddu Box', currentStock: 400, estCost: 3, sourcingType: 'READY_MADE' }, 100, 5);
    expect(result).toEqual({ currentStock: 400, currentAvgRate: 3, newStock: 500, updatedAvgRate: 3.4 });
  });

  it('rejects a manufacturing product from the ready-made purchase path', () => {
    expect(() => calculateReadyMadePurchaseStock({ name: '1 KG Sweet Box', currentStock: 10, estCost: 4, sourcingType: 'MANUFACTURED' }, 1, 2)).toThrow('not classified');
  });
});

describe('fixed manufacturing labour rates', () => {
  it.each([
    ['2 KG Box', 1],
    ['1 KG Sweet Box', 1],
    ['1/2 KG Box', 1],
    ['1/4 KG Sweet Box', 0.4],
  ])('%s uses exactly ₹%s per manufactured piece', (name, rate) => {
    expect(fixedManufacturingLabourRate({ name })).toBe(rate);
  });

  it('leaves non-standard products on their configured BOM rate', () => {
    expect(fixedManufacturingLabourRate({ name: 'Classic Gift Box' })).toBeNull();
  });
});
