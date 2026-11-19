import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, History, PackageMinus, X } from 'lucide-react';
import type { Material, StockLedger } from '../../types';
import { compareEntryDesc } from '../../utils/entrySort';
import { formatDate, formatIndianNumber, getTodayDate } from '../../utils/formatters';
import {
  inferWastageBoxSize,
  isMaterialWastageLedger,
  wastageMaterialKind,
  wastageStockQuantity,
  type MaterialWastageInput,
} from '../../utils/materialWastage';

interface Props {
  materials: Material[];
  stockLedger: StockLedger[];
  onClose: () => void;
  recordMaterialWastage: (data: MaterialWastageInput) => Promise<string>;
}

const BOX_SIZES = ['2 KG', '1 KG', '1/2 KG', '1/4 KG', 'GENERAL'];
const inputClass = 'w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-xs lg:text-sm font-medium text-card-foreground focus:outline-none focus:ring-2 focus:ring-ring';
const labelClass = 'mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground';

export const MaterialWastageModal: React.FC<Props> = ({ materials, stockLedger, onClose, recordMaterialWastage }) => {
  const [activeTab, setActiveTab] = useState<'ENTRY' | 'HISTORY'>('ENTRY');
  const [date, setDate] = useState(getTodayDate());
  const [materialId, setMaterialId] = useState('');
  const [boxSize, setBoxSize] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('PCS');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const supportedMaterials = useMemo(
    () => materials.filter((material) => wastageMaterialKind(material)).sort((a, b) => a.name.localeCompare(b.name)),
    [materials],
  );
  const selectedMaterial = supportedMaterials.find((material) => material.id === materialId);
  const selectedKind = selectedMaterial ? wastageMaterialKind(selectedMaterial) : null;
  const history = useMemo(() => stockLedger.filter(isMaterialWastageLedger).sort(compareEntryDesc), [stockLedger]);

  let deductionPreview: number | null = null;
  if (selectedMaterial && Number(quantity) > 0) {
    try {
      deductionPreview = wastageStockQuantity(selectedMaterial, Number(quantity), unit);
    } catch {
      deductionPreview = null;
    }
  }

  const resetEntry = () => {
    setMaterialId('');
    setBoxSize('');
    setQuantity('');
    setUnit('PCS');
    setReason('');
    setRemarks('');
    setError('');
  };

  const handleMaterialChange = (id: string) => {
    const material = supportedMaterials.find((item) => item.id === id);
    setMaterialId(id);
    setBoxSize(material ? inferWastageBoxSize(material) : '');
    setUnit(material ? (wastageMaterialKind(material) === 'PATTI' ? 'KG' : material.unit || 'PCS') : 'PCS');
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedMaterial || submitting) return;
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const ledgerId = await recordMaterialWastage({
        date,
        materialId,
        boxSize,
        quantity: Number(quantity),
        unit,
        reason,
        remarks,
      });
      resetEntry();
      setSuccess(`Wastage entry ${ledgerId} saved with one stock ledger OUT movement.`);
      setActiveTab('HISTORY');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Wastage entry could not be saved. No success was confirmed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="wastage-title">
      <div className="fixed inset-0 bg-foreground/60 backdrop-blur-xs" onClick={() => !submitting && onClose()} />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col rounded-3xl border border-border bg-card p-4 text-card-foreground shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <h3 id="wastage-title" className="flex items-center gap-2 text-lg font-extrabold">
              <PackageMinus className="h-5 w-5 text-primary" />
              Material Wastage / खराब माल की Entry
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Bottom, Folding और Patti के खराब माल का अलग स्टॉक रिकॉर्ड</p>
          </div>
          <button type="button" aria-label="Close material wastage" onClick={onClose} disabled={submitting} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-accent">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1.5">
          <button type="button" onClick={() => setActiveTab('ENTRY')} className={`rounded-xl px-3 py-2.5 text-xs font-bold ${activeTab === 'ENTRY' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
            Wastage Entry / नई Entry
          </button>
          <button type="button" onClick={() => setActiveTab('HISTORY')} className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold ${activeTab === 'HISTORY' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>
            <History className="h-3.5 w-3.5" /> Wastage History ({history.length})
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pt-4">
          {activeTab === 'ENTRY' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex gap-2 rounded-2xl border border-border bg-muted p-3 text-[11px] font-semibold text-muted-foreground">
                <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
                <span>The confirmed historical 1 / 3 / 20 / 23 PCS Bottom wastage is already included in closing stock. Do not enter or deduct it again.</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="wastage-date" className={labelClass}>Date / तारीख *</label>
                  <input id="wastage-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="wastage-material" className={labelClass}>Material / सामग्री *</label>
                  <select id="wastage-material" required value={materialId} onChange={(event) => handleMaterialChange(event.target.value)} className={inputClass}>
                    <option value="">-- Select Material / सामग्री चुनें --</option>
                    {(['BOTTOM', 'FOLDING', 'PATTI'] as const).map((kind) => (
                      <optgroup key={kind} label={kind === 'BOTTOM' ? 'Bottom / पेंदा' : kind === 'FOLDING' ? 'Folding / फोल्डिंग' : 'Patti / पट्टी'}>
                        {supportedMaterials.filter((material) => wastageMaterialKind(material) === kind).map((material) => (
                          <option key={material.id} value={material.id}>{material.name} — Stock {formatIndianNumber(material.currentStock)} {wastageMaterialKind(material) === 'PATTI' ? 'KG' : material.unit}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="wastage-box-size" className={labelClass}>Box Size / डिब्बे का साइज *</label>
                  <select id="wastage-box-size" required value={boxSize} onChange={(event) => setBoxSize(event.target.value)} className={inputClass}>
                    <option value="">-- Select Box Size --</option>
                    {BOX_SIZES.map((size) => <option key={size} value={size}>{size === 'GENERAL' ? 'General / Unallocated' : size}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="wastage-quantity" className={labelClass}>Quantity / मात्रा *</label>
                    <input id="wastage-quantity" type="number" required min="0.001" step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="0" className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="wastage-unit" className={labelClass}>Unit / इकाई *</label>
                    <select id="wastage-unit" required value={unit} onChange={(event) => setUnit(event.target.value)} disabled={!selectedMaterial || selectedKind !== 'PATTI'} className={`${inputClass} disabled:opacity-70`}>
                      {selectedKind === 'PATTI' ? <><option value="KG">KG</option><option value="PCS">PCS</option></> : <option value={selectedMaterial?.unit || 'PCS'}>{selectedMaterial?.unit || 'PCS'}</option>}
                    </select>
                  </div>
                </div>
              </div>

              {selectedMaterial && (
                <div className="rounded-2xl border border-border bg-muted p-3 text-xs">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span>Current stock: <strong>{formatIndianNumber(selectedMaterial.currentStock)} {selectedKind === 'PATTI' ? 'KG' : selectedMaterial.unit}</strong></span>
                    {deductionPreview !== null && <span className="text-destructive">Stock OUT: <strong>{formatIndianNumber(deductionPreview)} {selectedKind === 'PATTI' ? 'KG' : selectedMaterial.unit}</strong></span>}
                  </div>
                  {selectedKind === 'PATTI' && <p className="mt-1 text-[11px] text-muted-foreground">Conversion: {selectedMaterial.piecesPerKg || 'Not configured'} PCS per KG. PCS entries are converted to one KG ledger movement using the existing 3-decimal rule.</p>}
                </div>
              )}

              <div>
                <label htmlFor="wastage-reason" className={labelClass}>Reason / खराब होने का कारण *</label>
                <input id="wastage-reason" type="text" required value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Cutting damage / काटने से खराब" className={inputClass} />
              </div>
              <div>
                <label htmlFor="wastage-remarks" className={labelClass}>Remarks / टिप्पणी</label>
                <textarea id="wastage-remarks" rows={3} value={remarks} onChange={(event) => setRemarks(event.target.value)} placeholder="Optional details / अतिरिक्त विवरण" className={`${inputClass} resize-none`} />
              </div>

              {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-semibold text-destructive">{error}</div>}
              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
                <button type="button" onClick={onClose} disabled={submitting} className="flex-1 rounded-xl border border-border py-3 text-xs font-bold text-muted-foreground hover:bg-muted">Cancel / रद्द करें</button>
                <button type="submit" disabled={submitting || !selectedMaterial} className="flex-1 rounded-xl bg-primary py-3 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {submitting ? 'Saving Wastage...' : 'Save Wastage Entry / खराब माल सुरक्षित करें'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {success && <div role="status" className="rounded-xl border border-border bg-muted p-3 text-xs font-semibold text-card-foreground">{success}</div>}
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-extrabold">Wastage History / खराब माल का इतिहास</h4>
                  <p className="text-[11px] text-muted-foreground">Separate OUT movements only; purchases, sales, production and payments are not included.</p>
                </div>
                <button type="button" onClick={() => setActiveTab('ENTRY')} className="rounded-xl bg-primary px-3 py-2 text-xs font-bold text-primary-foreground">+ New Entry</button>
              </div>
              {history.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground">No wastage entries recorded yet.</div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border">
                  <div className="hidden grid-cols-[110px_1.4fr_90px_130px_1fr] gap-3 bg-muted px-4 py-3 text-[10px] font-bold uppercase text-muted-foreground md:grid">
                    <span>Date</span><span>Material / Box</span><span>OUT</span><span>Balance After</span><span>Reason / Remarks</span>
                  </div>
                  <div className="divide-y divide-border">
                    {history.map((entry) => {
                      const material = materials.find((item) => item.id === entry.itemId);
                      const historical = entry.referenceNo?.startsWith('HISTORICAL-BOTTOM-WASTAGE-');
                      return (
                        <div key={entry.id} className="grid gap-2 px-4 py-3 text-xs md:grid-cols-[110px_1.4fr_90px_130px_1fr] md:gap-3">
                          <div className="font-semibold text-muted-foreground">{formatDate(entry.date)}{historical && <span className="mt-1 block text-[10px]">Historical reset</span>}</div>
                          <div><div className="font-bold">{entry.itemName}</div><div className="text-[11px] text-muted-foreground">{entry.boxSize || (material ? inferWastageBoxSize(material) : '-')}</div></div>
                          <div className="font-black text-destructive"><ArrowUpRight className="mr-1 inline h-3.5 w-3.5" />{formatIndianNumber(entry.enteredQuantity ?? entry.quantity)} {entry.enteredUnit || entry.unit}{entry.enteredUnit === 'PCS' && entry.unit === 'KG' && <span className="block text-[10px] font-semibold">= {formatIndianNumber(entry.quantity)} KG</span>}</div>
                          <div className="font-semibold">{formatIndianNumber(entry.balanceAfter)} {entry.unit}</div>
                          <div className="text-muted-foreground"><div>{entry.wastageReason || entry.notes || 'Material wastage'}</div>{entry.wastageRemarks && <div className="mt-0.5 text-[11px]">{entry.wastageRemarks}</div>}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
