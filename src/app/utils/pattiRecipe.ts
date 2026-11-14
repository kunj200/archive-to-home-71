// Patti is bought in KG but used in recipes (BOM) and production in PCS.
export interface PattiLikeMaterial {
  unit?: string;
  avgRate?: number;
  isPatti?: boolean;
  piecesPerKg?: number;
  ratePerPiece?: number;
}

/** Cost per piece = purchase rate per KG ÷ that Patti item's own pieces per KG (no early rounding). */
export function pattiCostPerPiece(ratePerKg: number, piecesPerKg?: number): number {
  if (!piecesPerKg || piecesPerKg <= 0) return 0;
  return ratePerKg / piecesPerKg;
}

/** KG purchased converted to PCS with the item's own conversion. */
export function pattiKgToPcs(kg: number, piecesPerKg?: number): number {
  if (!piecesPerKg || piecesPerKg <= 0) return 0;
  return kg * piecesPerKg;
}

/** Unit and per-unit cost a recipe line should use for this material. */
export function recipeUnitAndCost(mat?: PattiLikeMaterial | null): { unit: string; unitCost: number } {
  if (!mat) return { unit: 'SHEET', unitCost: 0 };
  if (mat.isPatti) {
    const perPiece = mat.piecesPerKg && mat.piecesPerKg > 0
      ? pattiCostPerPiece(mat.avgRate || 0, mat.piecesPerKg)
      : mat.ratePerPiece || 0;
    return { unit: 'PCS', unitCost: Math.round(perPiece * 1000000) / 1000000 };
  }
  return { unit: mat.unit || 'SHEET', unitCost: mat.avgRate || 0 };
}
