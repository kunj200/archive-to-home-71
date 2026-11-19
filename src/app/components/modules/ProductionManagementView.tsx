// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import { compareEntryDesc } from '../../utils/entrySort';
import React, { useState, useRef } from 'react';
import { ProductionProductRow } from './ProductionProductRow';
import { Button } from '@/components/ui/button';
import { buildProductionLine, productionLines, summarizeProduction, planMultiProduction } from '../../utils/multiProduction';
import { originalProductionConsumption } from '../../utils/productionEdit';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { ProductionBatch, ProductionLine } from '../../types';
import { getActiveProductionWorkers, getSavedProductionWorkerId, getSelectedProductionWorker } from '../../utils/productionWorkers';
import { calculateProductionLabour, resolveProductionLabourRate } from '../../utils/productionLabour';
import { isReadyMadeProduct } from '../../utils/productSourcing';
import { Factory, Plus, Search, Calendar, CheckCircle2, AlertCircle, AlertTriangle, ArrowRight, User, Edit2, Trash2 } from 'lucide-react';

export const ProductionManagementView: React.FC = () => {
  const {
    productionBatches,
    products,
    boms,
    materials,
    inventoryItems,
    workers,
    recordProductionBatch,
    updateProductionBatch,
    deleteProductionBatch,
    stockLedger,
  } = useData();
  const [editingBatch, setEditingBatch] = useState<ProductionBatch | null>(null);
  // Stock (in material stock units) that the batch being edited will give back before re-consuming.
  const [restoredStock, setRestoredStock] = useState<Map<string, number>>(new Map());

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingBatch, setDeletingBatch] = useState<ProductionBatch | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Form State
  const [date, setDate] = useState(getTodayDate());
  const [batchNumber, setBatchNumber] = useState(
    `BATCH-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8)}`
  );
  const [karigarId, setKarigarId] = useState('');
  const [karigarName, setKarigarName] = useState('');
  const [notes, setNotes] = useState('');

  const activeWorkers = getActiveProductionWorkers(workers);
  const selectedWorker = getSelectedProductionWorker(workers, karigarId);
  const hasUnavailableSavedWorker = Boolean(editingBatch && karigarId && karigarName && !selectedWorker);
  const historicalProductIds = new Set(editingBatch ? productionLines(editingBatch).map(line => line.productId) : []);
  const productionProducts = products.filter(product => !isReadyMadeProduct(product) || historicalProductIds.has(product.id));

  const [lines, setLines] = useState<ProductionLine[]>([]);
  const savingRef = useRef(false);
  const [overrideNegativeStock, setOverrideNegativeStock] = useState(false);
  const makeLine = (id: string, quantity: number, saved?: ProductionLine) => {
    const product = products.find(p => p.id === id);
    if (!product) return { id: saved?.id || crypto.randomUUID(), productId: '', productName: '', quantityProduced: quantity, totalMaterialCost: 0, totalLabourCost: 0, unitCost: 0, materialsConsumed: [] };
    const bom = boms.find(b => b.productId === id || b.id === product.bomId);
    return buildProductionLine(product, bom, quantity, inventoryItems, saved);
  };
  const updateLine = (index: number, product: string, quantity: number) => setLines(current => current.map((line, i) => i === index ? { ...makeLine(product, quantity, editingBatch ? productionLines(editingBatch).find(l => l.productId === product) : undefined), id: line.id } : line));
  const adjustLine = (index: number, component: number, quantity: number) => setLines(current => current.map((line, i) => {
    if (i !== index) return line;
    const items = (line.materialsConsumed || []).map((m, j) => j === component ? { ...m, quantity: Math.max(0, quantity) } : m);
    const materialCost = items.reduce((sum, m) => {
      const material = inventoryItems.find(x => x.id === m.materialId);
      const patti = material?.isPatti || material?.category === 'PATTI' || m.role === 'PATTI';
      const product = products.find(p => p.id === line.productId);
      const bom = boms.find(b => b.productId === line.productId || b.id === product?.bomId);
      const recipe = bom?.items.find(x => x.materialId === m.materialId);
      const rate = patti ? material?.ratePerPiece ?? ((material?.avgRate ?? material?.ratePerKg ?? 0) / (material?.piecesPerKg || 1)) : recipe?.unitCost || material?.avgRate || 0;
      return sum + m.quantity * rate;
    }, 0);
    return { ...line, materialsConsumed: items, totalMaterialCost: materialCost, unitCost: line.quantityProduced > 0 ? (materialCost + line.totalLabourCost) / line.quantityProduced : 0 };
  }));
  const summary = summarizeProduction(lines);
  const qty = summary.boxes;
  const totalMaterialCost = summary.materialCost;
  const totalLabourCost = summary.labourCost;
  const totalBatchCost = summary.batchCost;
  const unitCost = qty > 0 ? totalBatchCost / qty : 0;
  const labourRatePerUnit = lines.length === 1 ? lines[0]?.labourRatePerUnit : undefined;
  const hasUnconfiguredPatti = lines.some(l => (l.materialsConsumed || []).some(m => {
    const item = inventoryItems.find(x => x.id === m.materialId);
    return (item?.isPatti || item?.category === 'PATTI' || m.role === 'PATTI') && !(item?.piecesPerKg > 0);
  }));
  let shortages = [];
  try { shortages = planMultiProduction(editingBatch || undefined, lines, stockLedger, inventoryItems, products).materialPlan.shortages; } catch {}
  const hasInsufficientStock = shortages.length > 0;
  const hasNewReadyMadeLine = lines.some(line => isReadyMadeProduct(products.find(product => product.id === line.productId)) && !historicalProductIds.has(line.productId));
  const invalidLines = !lines.length || hasNewReadyMadeLine || lines.some(l => !l.productId || !(l.quantityProduced > 0)) || new Set(lines.map(l => l.productId)).size !== lines.length;
  const availableForRow = (index: number, id: string, patti: boolean) => {
    const material = inventoryItems.find(x => x.id === id);
    let stock = (material?.currentStock || 0) + (restoredStock.get(id) || 0);
    for (const prior of lines.slice(0, index)) for (const m of prior.materialsConsumed || []) if (m.materialId === id) stock -= patti ? Math.round(m.quantity / (material?.piecesPerKg || 1) * 1000) / 1000 : m.quantity;
    return Math.round((patti ? stock * (material?.piecesPerKg || 0) : stock) * 1000) / 1000;
  };

  const handleOpenAdd = () => {
    const defaultProdId = productionProducts[0]?.id || '';
    setDate(getTodayDate());
    setBatchNumber(`BATCH-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8)}`);
    setKarigarId('');
    setKarigarName('');
    setNotes('');
    setOverrideNegativeStock(false);
    setEditingBatch(null);
    const none = new Map<string, number>();
    setRestoredStock(none);
    setLines([makeLine(defaultProdId, 1000)]);
    setShowAddModal(true);
  };

  const handleOpenEdit = (b: ProductionBatch) => {
    const restore = originalProductionConsumption(b, stockLedger, inventoryItems);
    setEditingBatch(b);
    setRestoredStock(restore);
    setDate(b.date);
    setBatchNumber(b.batchNumber);
    setKarigarId(getSavedProductionWorkerId(b, workers));
    setKarigarName(b.karigarName || workers.find((worker) => worker.id === b.karigarId)?.name || '');
    setNotes(b.notes || '');
    setOverrideNegativeStock(false);
    setLines(productionLines(b).map(line => ({ ...line, materialsConsumed: (line.materialsConsumed || []).map(m => ({ ...m })) }))); 
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidLines || !qty) {
      if (hasNewReadyMadeLine) alert('Ready-made finished goods must be recorded through Purchase Entry, not Production.');
      return;
    }

    if (!selectedWorker) {
      alert(activeWorkers.length === 0
        ? 'कोई सक्रिय कारीगर नहीं मिला। कृपया पहले Worker Master में कारीगर जोड़ें। (No active workers found. Add workers in Worker Master.)'
        : 'कृपया Karigar / Supervisor चुनें। (Please select a Karigar / Supervisor before saving.)');
      return;
    }

    if (hasUnconfiguredPatti) {
      alert(
        `उत्पादन रोका गया (Production Blocked): पट्टी "Patti" का 1 KG में Pieces रूपांतरण सेट नहीं है। कृपया पहले पट्टी मास्टर में रूपांतरण दर्ज करें।`
      );
      return;
    }

    if (hasInsufficientStock && !overrideNegativeStock) {
      alert(
        `कच्चे माल का स्टॉक कम है (Insufficient Stock)! कृपया मात्रा समायोजित करें या आपातकालीन ओवरराइड चेक करें।`
      );
      return;
    }

    if (savingRef.current) return;
    savingRef.current = true;
    setSubmitting(true);
    try {
      await (editingBatch ? (payload: any) => updateProductionBatch(editingBatch.id, payload) : recordProductionBatch)({
        batchNumber: batchNumber.trim(),
        date,
        lines,
        productId: lines[0]?.productId,
        productName: lines.map(l => l.productName).join(' + '),
        quantityProduced: qty,
        bomId: lines.length === 1 ? lines[0]?.bomId : undefined,
        karigarId: selectedWorker.id,
        karigarName: selectedWorker.name,
        labourRatePerUnit,
        totalLabourCost,
        totalMaterialCost,
        unitCost,
        notes: notes.trim(),
        materialsConsumed: lines.flatMap(l => l.materialsConsumed || []),
        allowNegativeStock: overrideNegativeStock,
      });
      setShowAddModal(false);
      setEditingBatch(null);
    } catch (err: any) {
      alert(err.message || 'Error recording production batch');
      console.error(err);
    } finally {
      savingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBatch || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteProductionBatch(deletingBatch.id);
      setDeletingBatch(null);
    } catch (error: any) {
      setDeleteError(error?.message || 'Batch could not be deleted. No records were changed.');
    } finally {
      setDeleting(false);
    }
  };

  // Filter batches
  const filteredBatches = productionBatches
    .filter((b) => {
      const q = search.toLowerCase();
      return (
        b.productName.toLowerCase().includes(q) ||
        b.batchNumber.toLowerCase().includes(q) ||
        (b.karigarName && b.karigarName.toLowerCase().includes(q))
      );
    })
    .sort(compareEntryDesc);

  const totalBoxesProduced = productionBatches.reduce(
    (sum, b) => sum + (b.quantityProduced || 0),
    0
  );

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Factory className="w-6 h-6 text-emerald-800" />
            <span>Production Management / दैनिक उत्पादन</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            डिब्बा निर्माण बैच दर्ज करें (BOM फॉर्मूला से कच्चा माल स्वतः कट जाएगा और तैयार स्टॉक बढ़ जाएगा)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs text-slate-500 font-semibold">Total Output / कुल निर्मित डिब्बे</div>
            <div className="text-base font-extrabold text-slate-900">
              {formatIndianNumber(totalBoxesProduced)} <span className="text-xs text-slate-500">Pcs</span>
            </div>
          </div>

          <Button
            type="button"
            onClick={handleOpenAdd}
            className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Start Production / नया उत्पादन बैच</span>
          </Button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search batch number, sweet box name, or karigar / बैच या डिब्बे का नाम खोजें..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
        />
      </div>

      {/* Production Batch List */}
      {filteredBatches.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Factory className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-700">No production runs recorded yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Start a production batch to convert raw paper and glue into ready finished sweet boxes with auto stock deduction.
          </p>
          <Button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start First Batch</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredBatches.map((batch) => (
            <div
              key={batch.id}
              className="bg-white rounded-3xl p-5 border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">
                    {batch.batchNumber}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    {formatDate(batch.date)}
                  </span>
                  {batch.karigarName && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                      <User className="w-3 h-3 text-slate-400" />
                      {batch.karigarName}
                    </span>
                  )}
                </div>

                <h3 className="font-extrabold text-base text-slate-900 break-words">
                  {batch.productName}
                </h3>
                {batch.lines?.length > 1 && <div className="space-y-1 text-xs text-muted-foreground">{batch.lines.map(line => <p key={line.id} className="break-words">{line.productName}: {formatIndianNumber(line.quantityProduced)} PCS · Material {formatINR(line.totalMaterialCost)} · Labour {formatINR(line.totalLabourCost)}</p>)}</div>}

                {batch.notes && (
                  <p className="text-xs text-slate-500 italic">{batch.notes}</p>
                )}
              </div>

              {/* Stats */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 bg-slate-50 p-3 rounded-2xl border border-slate-100 shrink-0">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-bold">Manufactured</div>
                  <div className="text-base font-black text-emerald-800">
                    +{formatIndianNumber(batch.quantityProduced)} Pcs
                  </div>
                </div>

                <div className="hidden sm:block h-8 w-px bg-slate-200" />

                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-bold">Unit Cost</div>
                  <div className="text-xs font-extrabold text-slate-800">
                    {formatINR(batch.unitCost)}/pc
                  </div>
                </div>

                <div className="hidden sm:block h-8 w-px bg-slate-200" />

                <div>
                  <div className="text-[10px] text-slate-500 uppercase font-bold">Total Batch Cost</div>
                  <div className="text-xs font-extrabold text-slate-900">
                    {formatINR((batch.totalMaterialCost || 0) + (batch.totalLabourCost || 0))}
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <Button
                    type="button"
                    onClick={() => handleOpenEdit(batch)}
                    aria-label={`Edit batch ${batch.batchNumber}`}
                    className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-800 hover:border-emerald-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    type="button"
                    onClick={() => { setDeletingBatch(batch); setDeleteError(''); }}
                    aria-label={`Delete batch ${batch.batchNumber}`}
                    className="w-9 h-9 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Production Batch Run Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl min-w-0 w-full max-h-[90vh] overflow-y-auto shadow-2xl p-4 sm:p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  {editingBatch ? 'Edit Production Batch / बैच संपादन' : 'New Production Run / नया उत्पादन बैच'}
                </h3>
                <p className="text-xs text-slate-500">डिब्बा मॉडल व संख्या दर्ज करें</p>
              </div>
              <Button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="space-y-5 min-w-0">
                {lines.map((line, index) => <ProductionProductRow key={line.id} line={line} index={index} products={productionProducts} used={lines.map(l => l.productId)} inventory={inventoryItems} available={(id, patti) => availableForRow(index, id, patti)} onProduct={id => updateLine(index, id, line.quantityProduced)} onQuantity={q => updateLine(index, line.productId, q)} onDeduction={(i, q) => adjustLine(index, i, q)} removable={lines.length > 1} onRemove={() => setLines(current => current.filter((_, i) => i !== index))} />)}
                <Button type="button" variant="outline" className="w-full h-auto whitespace-normal py-3 text-primary" onClick={() => setLines(current => [...current, makeLine('', 1000)])}><Plus />+ Add Product / + प्रोडक्ट जोड़ें</Button>
              </div>
              <label className="block text-xs font-bold text-foreground">Production Date / तारीख<input className="mt-1 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2.5 text-sm" type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>

              {/* Batch No & Karigar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Batch Number / बैच नंबर
                  </label>
                  <input
                    type="text"
                    required
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="production-worker" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Karigar / Supervisor / कारीगर *
                  </label>
                  <select
                    id="production-worker"
                    required
                    value={karigarId}
                    disabled={activeWorkers.length === 0 && !hasUnavailableSavedWorker}
                    onChange={(e) => {
                      const worker = activeWorkers.find((item) => item.id === e.target.value);
                      setKarigarId(worker?.id || '');
                      setKarigarName(worker?.name || '');
                    }}
                    className="w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    <option value="" disabled>-- Select Karigar / Supervisor --</option>
                    {hasUnavailableSavedWorker && (
                      <option value={karigarId}>{karigarName} (previously saved — unavailable)</option>
                    )}
                    {activeWorkers.map((worker) => (
                      <option key={worker.id} value={worker.id}>{worker.name}</option>
                    ))}
                  </select>
                  {activeWorkers.length === 0 ? (
                    <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
                      No active workers found. Add workers in Worker Master before saving production. / कोई सक्रिय कारीगर नहीं है — पहले Worker Master में कारीगर जोड़ें।
                    </p>
                  ) : hasUnavailableSavedWorker ? (
                    <p className="mt-1.5 text-[11px] font-semibold leading-relaxed text-amber-800">
                      The previously saved worker is unavailable. Choose an active worker before saving.
                    </p>
                  ) : null}
                </div>
              </div>

              {hasUnconfiguredPatti && <p role="alert" className="text-xs font-bold text-destructive">Patti conversion not configured. Set Pieces per KG before production.</p>}
              {hasInsufficientStock && <div role="alert" className="space-y-2 text-xs text-destructive">
                {shortages.map(s => <p key={s.materialId}>{s.name}: shortage {s.shortBy} {s.unit} across this batch.</p>)}
                <label className="flex items-start gap-2"><input type="checkbox" checked={overrideNegativeStock} onChange={e => setOverrideNegativeStock(e.target.checked)} />Allow Emergency Override / आपातकालीन ओवरराइड</label>
              </div>}
              <div className="space-y-2 border-y border-border py-4 text-xs text-foreground">
                {[
                  ['Total Products in Batch', summary.products], ['Total Boxes Produced', `${qty} PCS`],
                  ['Total Bottom Consumption', `${summary.bottom} PCS`], ['Total Folding Consumption', `${summary.folding} PCS`], ['Total Patti Consumption', `${summary.patti} PCS`],
                  ['Total Material Cost', formatINR(totalMaterialCost)], ['Total Labour Cost', formatINR(totalLabourCost)], ['Grand Total Batch Cost', formatINR(totalBatchCost)],
                ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><span>{label}</span><strong className="text-right">{value}</strong></div>)}
                {lines.map(l => <div key={l.id} className="flex flex-wrap justify-between gap-2 border-t border-border pt-2"><span className="break-words">{l.productName || 'Select product'} · {l.quantityProduced} PCS</span><strong>{formatINR(l.totalMaterialCost + l.totalLabourCost)}</strong></div>)}
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Notes / टिप्पणी
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Special festival batch, gold foil embossing inspected"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-3">
                <Button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel / रद्द करें
                </Button>
                <Button
                  type="submit"
                  disabled={invalidLines || !selectedWorker || hasUnconfiguredPatti || submitting || (hasInsufficientStock && !overrideNegativeStock)}
                  className={`flex-1 py-3 rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer ${
                    !selectedWorker || hasUnconfiguredPatti || (hasInsufficientStock && !overrideNegativeStock)
                      ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-700 hover:bg-emerald-800 text-white active:scale-98'
                  }`}
                >
                  {submitting
                    ? 'Processing Batch...'
                    : !selectedWorker
                    ? 'Select Karigar / Supervisor'
                    : hasUnconfiguredPatti
                    ? '⚠️ पट्टी रूपांतरण सेट करें (उत्पादन ब्लॉक)'
                    : hasInsufficientStock && !overrideNegativeStock
                    ? 'Fix Insufficient Stock'
                    : editingBatch ? 'Save Batch Changes / बदलाव सुरक्षित करें' : 'Confirm Production / उत्पादन पूरा करें'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Explicit deletion confirmation and stock-safety feedback */}
      {deletingBatch && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => !deleting && setDeletingBatch(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-batch-title"
            className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-rose-100 bg-white p-5 sm:p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 id="delete-batch-title" className="text-lg font-extrabold text-slate-900">Delete Production Batch?</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">This removes the batch and reverses its stock movements. Wage payments and advances remain unchanged.</p>
              </div>
            </div>

            <dl className="mt-5 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Batch Number</dt><dd className="font-mono font-bold text-slate-900 text-right">{deletingBatch.batchNumber}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Product</dt><dd className="font-bold text-slate-900 text-right">{deletingBatch.productName}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Production Date</dt><dd className="font-bold text-slate-900 text-right">{formatDate(deletingBatch.date)}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Quantity</dt><dd className="font-bold text-slate-900 text-right">{formatIndianNumber(deletingBatch.quantityProduced)} PCS</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Labour Reversed</dt><dd className="font-bold text-slate-900 text-right">{formatINR(deletingBatch.totalLabourCost || 0)}</dd></div>
            </dl>

            <p className="mt-4 text-[11px] leading-relaxed text-amber-800 rounded-xl bg-amber-50 border border-amber-200 p-3">
              Bottom, Folding and Patti consumption will be restored, and {formatIndianNumber(deletingBatch.quantityProduced)} finished boxes will be removed. If those boxes were already sold, finished stock will show the exact negative balance.
            </p>

            {deleteError && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold leading-relaxed text-rose-800">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse sm:flex-row gap-3">
              <Button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingBatch(null)}
                className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting & Reversing Stock...' : 'Delete Batch & Reverse Stock'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
