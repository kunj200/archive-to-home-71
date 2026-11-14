import { describe, it, expect } from 'vitest';
import { pattiCostPerPiece, pattiKgToPcs, recipeUnitAndCost } from './pattiRecipe';

describe('Patti KG to PCS', () => {
  it('2 KG at 800 pcs/kg adds 1,600 PCS', () => expect(pattiKgToPcs(2, 800)).toBe(1600));
  it('cost per piece = rate per KG ÷ pieces per KG', () => expect(pattiCostPerPiece(180, 1200)).toBe(0.15));
  it('recipe shows Patti in PCS using that item\'s own conversion', () => {
    const a = recipeUnitAndCost({ unit: 'KG', avgRate: 180, isPatti: true, piecesPerKg: 800 });
    const b = recipeUnitAndCost({ unit: 'KG', avgRate: 180, isPatti: true, piecesPerKg: 1500 });
    expect(a).toEqual({ unit: 'PCS', unitCost: 0.225 });
    expect(b).toEqual({ unit: 'PCS', unitCost: 0.12 });
  });
  it('non-Patti keeps its own unit and rate with decimals', () =>
    expect(recipeUnitAndCost({ unit: 'SHEET', avgRate: 7.65 })).toEqual({ unit: 'SHEET', unitCost: 7.65 }));
});
