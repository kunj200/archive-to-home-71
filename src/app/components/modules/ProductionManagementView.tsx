// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { ProductionBatch } from '../../types';
import { getActiveProductionWorkers, getSavedProductionWorkerId, getSelectedProductionWorker } from '../../utils/productionWorkers';
import { calculateProductionLabour, resolveProductionLabourRate } from '../../utils/productionLabour';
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
  const [productId, setProductId] = useState('');
  const [quantityProduced, setQuantityProduced] = useState<number | ''>(1000);
  const [date, setDate] = useState(getTodayDate());
  const [batchNumber, setBatchNumber] = useState(
    `BATCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`
  );
  const [karigarId, setKarigarId] = useState('');
  const [karigarName, setKarigarName] = useState('');
  const [notes, setNotes] = useState('');

  const activeWorkers = getActiveProductionWorkers(workers);
  const selectedWorker = getSelectedProductionWorker(workers, karigarId);
  const hasUnavailableSavedWorker = Boolean(editingBatch && karigarId && karigarName && !selectedWorker);

  // Actual consumed components state with user adjustment capability
  interface ConsumedComponent {
    materialId: string;
    materialName: string;
    quantity: number;
    unit: string;
    role?: string;
    unitCost: number;
    availableStock: number;
    formulaQty: number;
  }

  const [consumedItems, setConsumedItemsState] = useState<ConsumedComponent[]>([]);
  const setConsumedItems = setConsumedItemsState;
  const [overrideNegativeStock, setOverrideNegativeStock] = useState(false);

  // Selected Product & BOM
  const selectedProduct = products.find((p) => p.id === productId);
  const linkedBOM = boms.find(
    (b) => b.productId === productId || (selectedProduct && b.id === selectedProduct.bomId)
  );

  const qty = typeof quantityProduced === 'number' ? quantityProduced : 0;

  // Helper to load and calculate default recipe items
  // Helper to load and calculate default recipe items
  const loadComponentsForProduct = (
    prodId: string,
    batchQty: number,
    restore: Map<string, number> = restoredStock,
    saved?: ProductionBatch['materialsConsumed'],
  ) => {
    const setConsumedItems = (items: ConsumedComponent[]) => {
      const adjusted = items.map((it) => {
        const mat = inventoryItems.find((m) => m.id === it.materialId);
        const back = restore.get(it.materialId) || 0;
        const isPatti = mat?.isPatti || mat?.category === 'PATTI' || it.role === 'PATTI';
        const extra = isPatti ? (mat?.piecesPerKg ? Math.round(back * mat.piecesPerKg) : 0) : back;
        const savedLine = saved?.find((x) => x.materialId === it.materialId);
        return { ...it, availableStock: it.availableStock + extra, quantity: savedLine ? savedLine.quantity : it.quantity };
      });
      setConsumedItemsState(adjusted);
    };
    const prod = products.find((p) => p.id === prodId);
    const bom = boms.find((b) => b.productId === prodId || (prod && b.id === prod?.bomId));

    if (bom && bom.items.length > 0) {
      const factor = bom.batchBaseQty > 0 ? batchQty / bom.batchBaseQty : 1;
      const loaded: ConsumedComponent[] = bom.items.map((it) => {
        const mat = inventoryItems.find((m) => m.id === it.materialId);
        const qtyNeeded = Math.round(it.quantityNeeded * factor * 100) / 100;
        const isPatti = mat?.isPatti || mat?.category === 'PATTI' || it.role === 'PATTI';
        const hasConversion = typeof mat?.piecesPerKg === 'number' && mat.piecesPerKg > 0;

        let availableStock = mat?.currentStock || 0;
        let unitCost = it.unitCost || mat?.avgRate || 0;

        if (isPatti) {
          if (hasConversion) {
            availableStock = Math.round((mat?.currentStock || 0) * mat!.piecesPerKg!);
            unitCost = mat?.ratePerPiece || Math.round(((mat?.avgRate || mat?.ratePerKg || 180) / mat!.piecesPerKg!) * 1000) / 1000;
          } else {
            availableStock = 0; // Unconfigured conversion prevents calculating available pieces
            unitCost = 0;
          }
        }

        return {
          materialId: it.materialId,
          materialName: it.materialName || mat?.name || 'Raw Material',
          quantity: qtyNeeded,
          unit: it.unit || (isPatti ? 'PCS' : (mat?.unit || 'PCS')),
          role: it.role || mat?.materialRole || mat?.category,
          unitCost,
          availableStock,
          formulaQty: qtyNeeded,
        };
      });
      setConsumedItems(loaded);
    } else {
      // Dynamic fallback mapping using product's bottom, folding, patti fields
      const loaded: ConsumedComponent[] = [];
      if (prod?.bottomMaterialId) {
        const mat = inventoryItems.find((m) => m.id === prod.bottomMaterialId);
        loaded.push({
          materialId: prod.bottomMaterialId,
          materialName: mat?.name || 'Box Bottom',
          quantity: (prod.bottomQty || 1) * batchQty,
          unit: mat?.unit || 'PCS',
          role: 'BOTTOM',
          unitCost: mat?.avgRate || 4.5,
          availableStock: mat?.currentStock || 0,
          formulaQty: (prod.bottomQty || 1) * batchQty,
        });
      }
      if (prod?.foldingMaterialId) {
        const mat = inventoryItems.find((m) => m.id === prod.foldingMaterialId);
        loaded.push({
          materialId: prod.foldingMaterialId,
          materialName: mat?.name || 'Folding',
          quantity: (prod.foldingQty || 1) * batchQty,
          unit: mat?.unit || 'PCS',
          role: 'FOLDING',
          unitCost: mat?.avgRate || 3.0,
          availableStock: mat?.currentStock || 0,
          formulaQty: (prod.foldingQty || 1) * batchQty,
        });
      }
      if (prod?.pattiMaterialId) {
        const mat = inventoryItems.find((m) => m.id === prod.pattiMaterialId);
        const hasConversion = typeof mat?.piecesPerKg === 'number' && mat.piecesPerKg > 0;
        let availableStock = 0;
        let unitCost = 0;
        if (hasConversion) {
          availableStock = Math.round((mat?.currentStock || 0) * mat!.piecesPerKg!);
          unitCost = mat?.ratePerPiece || Math.round(((mat?.avgRate || mat?.ratePerKg || 180) / mat!.piecesPerKg!) * 1000) / 1000;
        }

        loaded.push({
          materialId: prod.pattiMaterialId,
          materialName: mat?.name || 'Patti',
          quantity: (prod.pattiQty || 1) * batchQty,
          unit: 'PCS',
          role: 'PATTI',
          unitCost,
          availableStock,
          formulaQty: (prod.pattiQty || 1) * batchQty,
        });
      }
      setConsumedItems(loaded);
    }
  };

  const handleProductChange = (newProdId: string) => {
    setProductId(newProdId);
    loadComponentsForProduct(newProdId, qty);
  };

  const handleQuantityChange = (newQty: number | '') => {
    setQuantityProduced(newQty);
    const validQty = typeof newQty === 'number' ? newQty : 0;
    if (productId) {
      loadComponentsForProduct(productId, validQty);
    }
  };

  const handleAdjustItemQty = (index: number, newQty: number) => {
    const updated = [...consumedItems];
    updated[index].quantity = Math.max(0, newQty);
    setConsumedItems(updated);
  };

  // Check if any required Patti component lacks piecesPerKg conversion (Rule 10)
  const unconfiguredPattiItems = consumedItems.filter((item) => {
    const mat = inventoryItems.find((m) => m.id === item.materialId);
    const isPatti = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';
    return isPatti && (!mat?.piecesPerKg || mat.piecesPerKg <= 0);
  });
  const hasUnconfiguredPatti = unconfiguredPattiItems.length > 0;

  // Check if any material is insufficient (excluding unconfigured Patti which has dedicated blocker)
  const insufficientItems = consumedItems.filter((item) => {
    const mat = inventoryItems.find((m) => m.id === item.materialId);
    const isPatti = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';
    if (isPatti && (!mat?.piecesPerKg || mat.piecesPerKg <= 0)) return false;
    return item.availableStock < item.quantity;
  });
  const hasInsufficientStock = insufficientItems.length > 0;

  // Calculate costs based on actual consumed items
  const totalMaterialCost = consumedItems.reduce(
    (sum, item) => sum + item.quantity * item.unitCost,
    0
  );
  // Product/BOM labour is authoritative; worker profile rates are never added.
  const labourRatePerUnit = resolveProductionLabourRate(selectedProduct, linkedBOM, editingBatch);
  const totalLabourCost = calculateProductionLabour(labourRatePerUnit, qty);
  const totalBatchCost = totalMaterialCost + totalLabourCost;
  const unitCost = qty > 0 ? Math.round((totalBatchCost / qty) * 100) / 100 : 0;

  const handleOpenAdd = () => {
    const defaultProdId = products[0]?.id || '';
    setProductId(defaultProdId);
    setQuantityProduced(1000);
    setDate(getTodayDate());
    setBatchNumber(`BATCH-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`);
    setKarigarId('');
    setKarigarName('');
    setNotes('');
    setOverrideNegativeStock(false);
    setEditingBatch(null);
    const none = new Map<string, number>();
    setRestoredStock(none);
    loadComponentsForProduct(defaultProdId, 1000, none);
    setShowAddModal(true);
  };

  const handleOpenEdit = (b: ProductionBatch) => {
    // Quantities this batch originally took out of stock (from its ledger entries).
    const restore = new Map<string, number>();
    stockLedger
      .filter((l) => l.referenceNo === b.batchNumber && l.date === b.date && l.itemType === 'MATERIAL' && l.type === 'OUT' && (l.notes || '').startsWith(`Consumed in batch ${b.batchNumber}`))
      .forEach((l) => restore.set(l.itemId, (restore.get(l.itemId) || 0) + l.quantity));
    if (restore.size === 0) {
      (b.materialsConsumed || []).forEach((c) => {
        const mat = inventoryItems.find((m) => m.id === c.materialId);
        const isPatti = mat?.isPatti || mat?.category === 'PATTI' || c.role === 'PATTI';
        const q = isPatti ? (mat?.piecesPerKg ? Math.round((c.quantity / mat.piecesPerKg) * 1000) / 1000 : 0) : c.quantity;
        restore.set(c.materialId, (restore.get(c.materialId) || 0) + q);
      });
    }
    setEditingBatch(b);
    setRestoredStock(restore);
    setProductId(b.productId);
    setQuantityProduced(b.quantityProduced);
    setDate(b.date);
    setBatchNumber(b.batchNumber);
    setKarigarId(getSavedProductionWorkerId(b, workers));
    setKarigarName(b.karigarName || workers.find((worker) => worker.id === b.karigarId)?.name || '');
    setNotes(b.notes || '');
    setOverrideNegativeStock(false);
    loadComponentsForProduct(b.productId, b.quantityProduced, restore, b.materialsConsumed);
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productId || !qty || !selectedProduct) return;

    if (!selectedWorker) {
      alert(activeWorkers.length === 0
        ? 'कोई सक्रिय कारीगर नहीं मिला। कृपया पहले Worker Master में कारीगर जोड़ें। (No active workers found. Add workers in Worker Master.)'
        : 'कृपया Karigar / Supervisor चुनें। (Please select a Karigar / Supervisor before saving.)');
      return;
    }

    if (hasUnconfiguredPatti) {
      alert(
        `उत्पादन रोका गया (Production Blocked): पट्टी "${unconfiguredPattiItems[0]?.materialName}" का 1 KG में Pieces रूपांतरण सेट नहीं है। कृपया पहले पट्टी मास्टर में रूपांतरण दर्ज करें।`
      );
      return;
    }

    if (hasInsufficientStock && !overrideNegativeStock) {
      alert(
        `कच्चे माल का स्टॉक कम है (Insufficient Stock)! कृपया मात्रा समायोजित करें या आपातकालीन ओवरराइड चेक करें।`
      );
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    try {
      await (editingBatch ? (payload: any) => updateProductionBatch(editingBatch.id, payload) : recordProductionBatch)({
        batchNumber: batchNumber.trim(),
        date,
        productId,
        productName: `${selectedProduct.name} (${selectedProduct.size})`,
        quantityProduced: qty,
        bomId: linkedBOM?.id,
        karigarId: selectedWorker.id,
        karigarName: selectedWorker.name,
        labourRatePerUnit,
        totalLabourCost,
        totalMaterialCost,
        unitCost,
        notes: notes.trim(),
        materialsConsumed: consumedItems.map((c) => ({
          materialId: c.materialId,
          materialName: c.materialName,
          quantity: c.quantity,
          unit: c.unit,
          role: c.role,
        })),
        allowNegativeStock: overrideNegativeStock,
      });
      setShowAddModal(false);
      setEditingBatch(null);
    } catch (err: any) {
      alert(err.message || 'Error recording production batch');
      console.error(err);
    } finally {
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
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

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

          <button
            type="button"
            onClick={handleOpenAdd}
            className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Start Production / नया उत्पादन बैच</span>
          </button>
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
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start First Batch</span>
          </button>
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

                <h3 className="font-extrabold text-base text-slate-900 truncate">
                  {batch.productName}
                </h3>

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
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(batch)}
                    aria-label={`Edit batch ${batch.batchNumber}`}
                    className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-emerald-800 hover:border-emerald-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDeletingBatch(batch); setDeleteError(''); }}
                    aria-label={`Delete batch ${batch.batchNumber}`}
                    className="w-9 h-9 rounded-xl bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 hover:border-rose-300 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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

          <div className="relative bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  {editingBatch ? 'Edit Production Batch / बैच संपादन' : 'New Production Run / नया उत्पादन बैच'}
                </h3>
                <p className="text-xs text-slate-500">डिब्बा मॉडल व संख्या दर्ज करें</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              {/* Product selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Select Sweet Box Model / डिब्बा चुनें *
                </label>
                <select
                  required
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                >
                  <option value="" disabled>-- Select Box Model --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.size}) {p.productCode ? `[${p.productCode}]` : ''} • Current Ready Stock: {p.currentStock} Pcs
                    </option>
                  ))}
                </select>
              </div>

              {/* Quantity & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Production Quantity (Pieces) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={quantityProduced}
                    onChange={(e) =>
                      handleQuantityChange(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    placeholder="e.g. 1000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Production Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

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

              {/* Recipe Components & Actual Consumption Adjustment Section */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider block">
                      Component Consumption & Stock Verification / सामग्री खपत
                    </span>
                    <span className="text-[11px] text-slate-500">
                      आवश्यकतानुसार वास्तविक खपत मात्रा (Actual Consumption) बदल सकते हैं
                    </span>
                  </div>
                  {linkedBOM && (
                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      BOM Linked
                    </span>
                  )}
                </div>

                {/* Rule 10: Prominent Block Alert when Patti conversion is not configured */}
                {hasUnconfiguredPatti && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 text-xs space-y-1.5 animate-in shake duration-150">
                    <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>उत्पादन रोका गया (Production Blocked): पट्टी रूपांतरण सेट नहीं है</span>
                    </div>
                    <p className="text-[11px] text-amber-900 leading-relaxed">
                      इस डिब्बे के निर्माण के लिए <strong>"{unconfiguredPattiItems.map((u) => u.materialName).join(', ')}"</strong> आवश्यक है।
                      चूँकि 1 KG में निकलने वाले पीसों (Pieces per KG) की वास्तविक संख्या अभी तक सेट नहीं की गई है, इसलिए पीसों में इसकी खपत घटाना वर्जित है।
                    </p>
                    <p className="text-[11px] font-bold text-amber-950">
                      ➡️ कृपया पहले <strong>पट्टी मास्टर (Patti Master)</strong> में जाकर इस पट्टी का Pieces per KG रूपांतरण दर्ज करें।
                    </p>
                  </div>
                )}

                {consumedItems.length > 0 ? (
                  <div className="space-y-2">
                    {consumedItems.map((item, idx) => {
                      const mat = inventoryItems.find((m) => m.id === item.materialId);
                      const isPattiItem = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';
                      const isPattiUnconfigured = isPattiItem && (!mat?.piecesPerKg || mat.piecesPerKg <= 0);
                      const isSufficient = isPattiUnconfigured ? false : item.availableStock >= item.quantity;
                      const roleBadge =
                        item.role === 'BOTTOM'
                          ? { label: 'BOTTOM (पेंदा)', bg: 'bg-blue-100 text-blue-800 border-blue-200' }
                          : item.role === 'FOLDING'
                          ? { label: 'FOLDING (फोल्डिंग)', bg: 'bg-purple-100 text-purple-800 border-purple-200' }
                          : item.role === 'PATTI'
                          ? { label: 'PATTI (पट्टी)', bg: 'bg-amber-100 text-amber-900 border-amber-200' }
                          : { label: item.unit, bg: 'bg-slate-100 text-slate-700 border-slate-200' };

                      return (
                        <div
                          key={idx}
                          className={`p-3 rounded-xl border bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            isPattiUnconfigured
                              ? 'border-amber-400 bg-amber-50/40'
                              : isSufficient
                              ? 'border-slate-200'
                              : 'border-rose-300 bg-rose-50/30'
                          }`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[9px] font-black px-1.5 py-0.5 rounded border uppercase ${roleBadge.bg}`}
                              >
                                {roleBadge.label}
                              </span>
                              <span className="font-extrabold text-xs text-slate-900 truncate">
                                {item.materialName}
                              </span>
                              {isPattiUnconfigured && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300">
                                  ⚠️ रूपांतरण बाकी
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-[11px] mt-1 text-slate-500">
                              <span>Formula Req: {item.formulaQty} {item.unit}</span>
                              {isPattiUnconfigured ? (
                                <span className="font-bold text-amber-800">
                                  ⚠️ स्टॉक: {mat?.currentStock || 0} KG (पीस रूपांतरण सेट नहीं)
                                </span>
                              ) : (
                                <span
                                  className={`font-bold flex items-center gap-1 ${
                                    isSufficient ? 'text-emerald-700' : 'text-rose-600'
                                  }`}
                                >
                                  {isSufficient ? (
                                    <>✓ Available: {item.availableStock} {item.unit}{isPattiItem ? ` (≈ ${mat?.currentStock || 0} KG)` : ''}</>
                                  ) : (
                                    <>⚠️ Short: {item.availableStock} of {item.quantity} {item.unit}</>
                                  )}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <label className="block text-[10px] font-bold text-slate-400 uppercase">
                                Actual Deduct ({item.unit})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.quantity}
                                onChange={(e) =>
                                  handleAdjustItemQty(idx, Number(e.target.value))
                                }
                                className={`w-24 px-2 py-1 rounded-lg border text-xs font-bold text-right focus:outline-none focus:ring-2 ${
                                  isSufficient
                                    ? 'border-slate-300 focus:ring-emerald-500'
                                    : 'border-rose-400 focus:ring-rose-500 text-rose-700 bg-rose-50'
                                }`}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Insufficient Warning Alert */}
                    {hasInsufficientStock && (
                      <div className="p-3 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 text-xs space-y-1.5 animate-in shake duration-150">
                        <div className="font-bold flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                          <span>कच्चे माल का स्टॉक कम है (Insufficient Stock)!</span>
                        </div>
                        <p className="text-[11px] text-rose-800 leading-relaxed">
                          उपलब्ध स्टॉक से अधिक कटौती करने से इन्वेंट्री नकारात्मक (negative) हो जाएगी।
                          कृपया पहले कच्चा माल खरीद दर्ज करें अथवा मात्रा घटाएं।
                        </p>
                        <label className="flex items-center gap-2 font-bold cursor-pointer pt-1 text-[11px] text-rose-950">
                          <input
                            type="checkbox"
                            checked={overrideNegativeStock}
                            onChange={(e) => setOverrideNegativeStock(e.target.checked)}
                            className="rounded text-rose-700 focus:ring-rose-500 w-3.5 h-3.5"
                          />
                          <span>Allow Emergency Override (आपातकालीन ओवरराइड की अनुमति दें)</span>
                        </label>
                      </div>
                    )}

                    <div className="pt-2 text-xs text-slate-700 font-bold flex justify-between border-t border-slate-200">
                      <span>Total Consumed Materials Cost:</span>
                      <span className="text-emerald-800">{formatINR(totalMaterialCost)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No components configured for this box. Please map Bottom, Folding, and Patti in BOM or Product Master.
                  </p>
                )}
              </div>

              {/* Cost Summary Preview */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between text-slate-700">
                  <span>Batch Output (तैयार डिब्बे):</span>
                  <span className="font-extrabold text-emerald-900">+{qty} Boxes</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Product Labour ({formatINR(labourRatePerUnit)} × {qty} boxes):</span>
                  <span className="font-bold">{formatINR(totalLabourCost)}</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Estimated Total Batch Cost:</span>
                  <span className="font-bold">{formatINR(totalBatchCost)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-extrabold text-sm pt-1 border-t border-emerald-200">
                  <span>Calculated Cost Per Box:</span>
                  <span className="text-emerald-800">{formatINR(unitCost)}/pc</span>
                </div>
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
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel / रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={!selectedWorker || hasUnconfiguredPatti || submitting || (hasInsufficientStock && !overrideNegativeStock)}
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
                </button>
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
              Bottom, Folding and Patti consumption will be restored, and {formatIndianNumber(deletingBatch.quantityProduced)} finished boxes will be removed. Deletion is blocked if that finished quantity is no longer available.
            </p>

            {deleteError && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-semibold leading-relaxed text-rose-800">
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse sm:flex-row gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingBatch(null)}
                className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-3 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting & Reversing Stock...' : 'Delete Batch & Reverse Stock'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
