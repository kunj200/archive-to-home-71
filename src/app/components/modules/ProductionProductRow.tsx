import React from 'react';
import type { ProductionLine, Product } from '../../types';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';
import { formatINR } from '../../utils/formatters';

export function ProductionProductRow({ line, index, products, used, inventory, available, onProduct, onQuantity, onDeduction, onRemove, removable }: any) {
  const input = 'w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-sm text-foreground';
  return <section aria-label={`Product ${index + 1}`} className="min-w-0 space-y-3 border-b border-border pb-5">
    <div className="flex items-center justify-between gap-3"><h4 className="text-sm font-bold text-foreground">Product {index + 1}</h4>{removable && <Button type="button" variant="ghost" size="icon" title="Remove product" aria-label={`Remove product ${index + 1}`} onClick={onRemove}><Trash2 /></Button>}</div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-xs font-bold text-foreground">Select Sweet Box Model / डिब्बा चुनें *<select aria-label={`Product ${index + 1} model`} required className={`${input} mt-1`} value={line.productId} onChange={(e) => onProduct(e.target.value)}><option value="">-- Select Box Model --</option>{products.map((p: Product) => <option key={p.id} value={p.id} disabled={used.includes(p.id) && p.id !== line.productId}>{p.name} ({p.size})</option>)}</select></label>
      <label className="text-xs font-bold text-foreground">Production Quantity (PCS) *<input aria-label={`Product ${index + 1} quantity`} className={`${input} mt-1`} type="number" required min="1" step="any" value={line.quantityProduced || ''} onChange={(e) => onQuantity(Number(e.target.value))} /></label>
    </div>
    {(line.materialsConsumed || []).map((m: any, i: number) => {
      const item = inventory.find((x: any) => x.id === m.materialId);
      const patti = item?.isPatti || item?.category === 'PATTI' || m.role === 'PATTI';
      const configured = !patti || item?.piecesPerKg > 0;
      const stock = available(m.materialId, patti);
      const short = Math.max(0, m.quantity - stock);
      return <div key={`${m.materialId}-${i}`} className="grid min-w-0 grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_130px]">
        <div className="min-w-0 text-xs text-foreground"><p className="break-words font-bold">{m.role || m.unit} · {m.materialName}</p><p className={short || !configured ? 'text-destructive' : 'text-muted-foreground'}>{!configured ? 'Patti conversion not configured / पट्टी रूपांतरण सेट करें' : `Available: ${stock} ${m.unit}${short ? ` · Shortage: ${short} ${m.unit}` : ''}`}</p></div>
        <label className="text-xs text-muted-foreground">Actual {m.role || 'Material'} Deduction ({m.unit})<input aria-label={`Product ${index + 1} ${m.role || m.materialName} deduction`} className={`${input} mt-1`} type="number" min="0" step="any" value={m.quantity} onChange={e => onDeduction(i, Number(e.target.value))} /></label>
      </div>;
    })}
    {!line.materialsConsumed?.length && <p className="text-xs text-muted-foreground">No components configured for this box.</p>}
    <div className="flex flex-wrap justify-between gap-2 text-xs text-foreground"><span>Material Cost: <strong>{formatINR(line.totalMaterialCost)}</strong></span><span>Product Labour: <strong>{formatINR(line.totalLabourCost)}</strong></span><span>Estimated Cost: <strong>{formatINR(line.totalMaterialCost + line.totalLabourCost)}</strong></span></div>
  </section>;
}