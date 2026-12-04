// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import { recipeUnitAndCost } from '../../utils/pattiRecipe';
import { fixedManufacturingLabourRate, isReadyMadeProduct } from '../../utils/productSourcing';
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, UNIT_LABELS } from '../../utils/formatters';
import { BOM, BOMItem } from '../../types';
import { ScrollText, Plus, Trash2, Edit2, Sparkles, Scale, Layers, ChevronRight } from 'lucide-react';

export const ProductionBOMView: React.FC = () => {
  const { boms, materials, products, inventoryItems, addBOM, updateBOM, deleteBOM } = useData();

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBOM, setEditingBOM] = useState<BOM | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [boxName, setBoxName] = useState('');
  const [productId, setProductId] = useState('');
  const [batchBaseQty, setBatchBaseQty] = useState<number>(1000);
  const [labourCostPerUnit, setLabourCostPerUnit] = useState<number | ''>(2.5);
  const [printingCostPerUnit, setPrintingCostPerUnit] = useState<number | ''>(1.5);
  const activeBoms = boms.filter((bom) => (bom as any).isActive !== false);
  const recipeProducts = products.filter(product => (product.isActive !== false && !isReadyMadeProduct(product)) || product.id === editingBOM?.productId);
  const selectedProduct = products.find(product => product.id === productId);
  const fixedLabourRate = fixedManufacturingLabourRate(selectedProduct);
  const [items, setItems] = useState<BOMItem[]>([
    {
      materialId: materials[0]?.id || '',
      materialName: materials[0]?.name || '',
      unit: materials[0]?.unit || 'SHEET',
      quantityNeeded: 200,
      unitCost: materials[0]?.avgRate || 14,
    },
  ]);

  const resetForm = () => {
    setBoxName('');
    setProductId(products.find(product => !isReadyMadeProduct(product))?.id || '');
    setBatchBaseQty(1000);
    setLabourCostPerUnit(2.5);
    setPrintingCostPerUnit(1.5);
    setItems([
      {
        materialId: materials[0]?.id || '',
        materialName: materials[0]?.name || '',
        unit: materials[0]?.unit || 'SHEET',
        quantityNeeded: 200,
        unitCost: materials[0]?.avgRate || 14,
      },
    ]);
    setEditingBOM(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenEdit = (bom: BOM) => {
    setEditingBOM(bom);
    setBoxName(bom.boxName);
    setProductId(bom.productId);
    setBatchBaseQty(bom.batchBaseQty || 1000);
    setLabourCostPerUnit(bom.labourCostPerUnit || 0);
    setPrintingCostPerUnit(bom.printingCostPerUnit || 0);
    setItems((bom.items || []).map((it) => {
      const m = inventoryItems.find((x) => x.id === it.materialId);
      return m?.isPatti && it.unit !== 'PCS' ? { ...it, ...recipeUnitAndCost(m) } : it;
    }));
    setShowAddModal(true);
  };

  // Add line item to BOM
  const handleAddLineItem = () => {
    const defaultMat = materials[0];
    setItems([
      ...items,
      {
        materialId: defaultMat?.id || '',
        materialName: defaultMat?.name || '',
        quantityNeeded: 10,
        ...recipeUnitAndCost(defaultMat),
      },
    ]);
  };

  const handleRemoveLineItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (
    index: number,
    field: keyof BOMItem,
    value: string | number
  ) => {
    const updated = [...items];
    if (field === 'materialId') {
      const mat = inventoryItems.find((m) => m.id === value);
      updated[index] = {
        ...updated[index],
        materialId: String(value),
        materialName: mat ? mat.name : '',
        ...recipeUnitAndCost(mat),
      };
    } else {
      updated[index] = {
        ...updated[index],
        [field]: value,
      };
    }
    setItems(updated);
  };

  // Calculate live BOM cost per unit
  const totalMaterialCostForBatch = items.reduce(
    (sum, item) => sum + (Number(item.quantityNeeded) || 0) * (Number(item.unitCost) || 0),
    0
  );
  const materialCostPerBox =
    batchBaseQty > 0 ? totalMaterialCostForBatch / batchBaseQty : 0;
  const labourNum = fixedLabourRate ?? (Number(labourCostPerUnit) || 0);
  const printNum = Number(printingCostPerUnit) || 0;
  const estimatedTotalCostPerBox =
    Math.round((materialCostPerBox + labourNum + printNum) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boxName.trim() || !productId || items.length === 0) return;

    setSubmitting(true);
    try {
      const payload = {
        boxName: boxName.trim(),
        productId,
        batchBaseQty,
        items,
        labourCostPerUnit: labourNum,
        printingCostPerUnit: printNum,
        estimatedCostPerUnit: estimatedTotalCostPerBox,
      };

      if (editingBOM) {
        await updateBOM(editingBOM.id, payload);
      } else {
        await addBOM(payload);
      }

      setShowAddModal(false);
      resetForm();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <ScrollText className="w-6 h-6 text-emerald-800" />
            <span>Production Recipe / BOM (लागत फॉर्मूला)</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            प्रति 1000 डिब्बों के निर्माण हेतु आवश्यक बोर्ड, फिल्म, गोंद, मजदूरी और प्रति पीस लागत फॉर्मूला
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ Create Recipe / नया फॉर्मूला</span>
        </button>
      </div>

      {/* BOM Cards List */}
      {activeBoms.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ScrollText className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-700">No production recipes defined yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Create a Bill of Materials for your sweet boxes to automatically calculate accurate per-box manufacturing cost and deduct inventory on production.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create First BOM</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeBoms.map((bom) => {
            const targetProduct = products.find((p) => p.id === bom.productId);
            const linkedMaster = targetProduct || inventoryItems.find((item) => item.id === bom.productId);
            const margin =
              targetProduct && targetProduct.salePrice > 0
                ? Math.round(
                    ((targetProduct.salePrice - bom.estimatedCostPerUnit) /
                      targetProduct.salePrice) *
                      100
                  )
                : 0;

            return (
              <div
                key={bom.id}
                className="bg-white rounded-3xl p-5 border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">
                      Base: {formatIndianNumber(bom.batchBaseQty || 1000)} Boxes
                    </span>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(bom)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Archive recipe for "${bom.boxName}"? Its history will be preserved and the master link cleared.`)) {
                            void deleteBOM(bom.id).catch((error) => alert(error?.message || 'Recipe could not be archived.'));
                          }
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Archive"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-extrabold text-base text-slate-900 mt-2">
                    {bom.boxName}
                  </h3>
                  <div className="text-xs text-slate-500 font-medium">
                    Linked to: {linkedMaster ? `${linkedMaster.name} (${linkedMaster.size || linkedMaster.unit || 'PCS'})` : 'Missing master item'}
                    {!targetProduct && linkedMaster && <span className="text-amber-700"> — currently Raw Material</span>}
                  </div>

                  {/* Materials breakdown */}
                  <div className="mt-4 space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-100 text-xs">
                    <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Materials Consumed per {bom.batchBaseQty || 1000} Pcs:
                    </div>
                    {bom.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between items-center text-slate-700 py-0.5">
                        <div className="flex items-center gap-1.5 truncate pr-2">
                          {item.role === 'BOTTOM' && (
                            <span className="text-[9px] font-bold px-1 rounded bg-blue-100 text-blue-800">
                              Bottom
                            </span>
                          )}
                          {item.role === 'FOLDING' && (
                            <span className="text-[9px] font-bold px-1 rounded bg-purple-100 text-purple-800">
                              Folding
                            </span>
                          )}
                          {item.role === 'PATTI' && (
                            <span className="text-[9px] font-bold px-1 rounded bg-amber-100 text-amber-900">
                              Patti
                            </span>
                          )}
                          <span className="truncate">{item.materialName}</span>
                        </div>
                        <span className="font-bold shrink-0 text-slate-900">
                          {item.quantityNeeded} {inventoryItems.find((m) => m.id === item.materialId)?.isPatti ? 'PCS' : (UNIT_LABELS[item.unit]?.en || item.unit)}
                        </span>
                      </div>
                    ))}
                    <div className="pt-2 border-t border-slate-200 flex justify-between text-[11px] text-slate-500">
                      <span>Labour & Printing:</span>
                      <span className="font-bold">
                        ₹{bom.labourCostPerUnit} + ₹{bom.printingCostPerUnit} / box
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom cost & margin pill */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase block">
                      Production Cost
                    </span>
                    <span className="text-lg font-black text-emerald-800">
                      {formatINR(bom.estimatedCostPerUnit)}/pc
                    </span>
                  </div>

                  {targetProduct && (
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block">
                        Sale Price (₹{targetProduct.salePrice})
                      </span>
                      <span
                        className={`text-xs font-extrabold px-2 py-0.5 rounded-full inline-block ${
                          margin >= 30
                            ? 'bg-emerald-100 text-emerald-900'
                            : margin > 10
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-rose-100 text-rose-900'
                        }`}
                      >
                        {margin}% Profit Margin
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Recipe Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  {editingBOM ? 'Edit BOM Recipe' : 'Create Sweet Box BOM Recipe'}
                </h3>
                <p className="text-xs text-slate-500">डिब्बा निर्माण का कच्चा माल फॉर्मूला सेट करें</p>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Recipe / Box Formula Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={boxName}
                    onChange={(e) => setBoxName(e.target.value)}
                    placeholder="e.g. Kaju Katli Diamond Box 500g Formula"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Link with Sweet Box Product *
                  </label>
                  <select
                    required
                    value={productId}
                    onChange={(e) => {
                      setProductId(e.target.value);
                      const p = products.find((prod) => prod.id === e.target.value);
                      if (p && !boxName) {
                        setBoxName(`${p.name} (${p.size})`);
                      }
                      const fixedRate = fixedManufacturingLabourRate(p);
                      if (fixedRate !== null) setLabourCostPerUnit(fixedRate);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="" disabled>-- Select Finished Box --</option>
                    {productId && !products.some((p) => p.id === productId) && (
                      <option value={productId}>
                        {inventoryItems.find((item) => item.id === productId)?.name || 'Preserved master'} (Raw Material — retained recipe link)
                      </option>
                    )}
                    {recipeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.size})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Batch Base & Additional Costs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Formula Base Qty (Boxes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={batchBaseQty}
                    onChange={(e) => setBatchBaseQty(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Labour Cost / Box (₹)
                  </label>
                  <p className="mb-1.5 text-[10px] leading-relaxed text-slate-500">{fixedLabourRate !== null ? (isReadyMadeProduct(selectedProduct) ? 'Ready-made purchased goods: no manufacturing labour.' : 'Fixed standard-box manufacturing labour; worker rates are not added.') : 'Used for production labour. Enter ₹0 for trading products; worker rates are not added.'}</p>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={fixedLabourRate ?? labourCostPerUnit}
                    readOnly={fixedLabourRate !== null}
                    aria-readonly={fixedLabourRate !== null}
                    onChange={(e) =>
                      setLabourCostPerUnit(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none read-only:bg-slate-100 read-only:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Printing & Foil Cost / Box (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={printingCostPerUnit}
                    onChange={(e) =>
                      setPrintingCostPerUnit(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Materials Items in Recipe */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Raw Materials for {batchBaseQty} Boxes:
                  </span>
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold hover:bg-emerald-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>+ Add Material</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center gap-2.5"
                    >
                      <div className="flex-1 w-full">
                        <select
                          value={item.materialId}
                          onChange={(e) => handleItemChange(idx, 'materialId', e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 bg-white"
                        >
                          {materials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.unit})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          required
                          value={item.quantityNeeded}
                          onChange={(e) =>
                            handleItemChange(idx, 'quantityNeeded', Number(e.target.value))
                          }
                          placeholder="Qty"
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                        />
                        <span className="text-xs text-slate-500 font-bold shrink-0">
                          {item.unit}
                        </span>
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <span className="text-xs text-slate-400">@ ₹</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.unitCost}
                          onChange={(e) =>
                            handleItemChange(idx, 'unitCost', Number(e.target.value))
                          }
                          placeholder="Rate"
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveLineItem(idx)}
                        disabled={items.length <= 1}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total Calculation Card */}
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="flex justify-between text-emerald-900">
                  <span>Raw Materials Cost for {batchBaseQty} Boxes:</span>
                  <span className="font-bold">{formatINR(totalMaterialCostForBatch)}</span>
                </div>
                <div className="flex justify-between text-emerald-900">
                  <span>Raw Material per single box:</span>
                  <span className="font-bold">₹{materialCostPerBox.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-extrabold text-sm pt-2 border-t border-emerald-200">
                  <span>Total Calculated Cost per Box (लागत):</span>
                  <span className="text-emerald-900 text-base">
                    {formatINR(estimatedTotalCostPerBox)}/pc
                  </span>
                </div>
              </div>

              {/* Submit Buttons */}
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
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving Recipe...' : 'Save BOM Recipe / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
