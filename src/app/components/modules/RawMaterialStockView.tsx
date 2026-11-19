import { compareEntryDesc } from '../../utils/entrySort';
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, UNIT_LABELS, MATERIAL_CATEGORIES } from '../../utils/formatters';
import { calculateMaterialStockValue } from '../../utils/inventoryCalculations';
import { MaterialWastageModal } from './MaterialWastageModal';
import { Material, UnitType } from '../../types';
import {
  Boxes,
  PackageMinus,
  Plus,
  Search,
  AlertTriangle,
  History,
  Edit2,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
} from 'lucide-react';

export const RawMaterialStockView: React.FC = () => {
  const { materials, stockLedger, addMaterial, updateMaterial, deleteMaterial, recordMaterialWastage } = useData();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [showWastageModal, setShowWastageModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [name, setName] = useState('');
  const [nameHindi, setNameHindi] = useState('');
  const [category, setCategory] = useState<Material['category']>('BOARD');
  const [unit, setUnit] = useState<UnitType>('SHEET');
  const [currentStock, setCurrentStock] = useState<number | ''>('');
  const [minStockAlert, setMinStockAlert] = useState<number | ''>(500);
  const [avgRate, setAvgRate] = useState<number | ''>('');

  const resetForm = () => {
    setName('');
    setNameHindi('');
    setCategory('BOARD');
    setUnit('SHEET');
    setCurrentStock('');
    setMinStockAlert(500);
    setAvgRate('');
    setEditingMaterial(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenEdit = (m: Material) => {
    setEditingMaterial(m);
    setName(m.name);
    setNameHindi(m.nameHindi || '');
    setCategory(m.category);
    setUnit(m.unit);
    setCurrentStock(m.currentStock);
    setMinStockAlert(m.minStockAlert);
    setAvgRate(m.avgRate);
    setShowAddModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    try {
      if (editingMaterial) {
        await updateMaterial(editingMaterial.id, {
          name: name.trim(),
          nameHindi: nameHindi.trim(),
          category,
          unit,
          currentStock: Number(currentStock) || 0,
          minStockAlert: Number(minStockAlert) || 0,
          avgRate: Number(avgRate) || 0,
        });
      } else {
        await addMaterial({
          name: name.trim(),
          nameHindi: nameHindi.trim(),
          category,
          unit,
          currentStock: Number(currentStock) || 0,
          minStockAlert: Number(minStockAlert) || 0,
          avgRate: Number(avgRate) || 0,
        });
      }
      setShowAddModal(false);
      resetForm();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Filter materials
  const filteredMaterials = materials.filter((m) => {
    const q = search.toLowerCase();
    const matchSearch =
      m.name.toLowerCase().includes(q) ||
      (m.nameHindi && m.nameHindi.toLowerCase().includes(q));
    const matchCategory = selectedCategory === 'ALL' || m.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  const totalRawValue = calculateMaterialStockValue(materials);

  // Material ledger records
  const materialLedger = stockLedger
    .filter((l) => l.itemType === 'MATERIAL')
    .sort(compareEntryDesc);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Boxes className="w-6 h-6 text-emerald-800" />
            <span>Raw Material Stock / कच्चा माल स्टॉक</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            बोर्ड, पेपर, फेविकोल, लैमिनेशन फिल्म और फॉयल का वास्तविक स्टॉक व न्यूनतम अलर्ट
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowWastageModal(true)}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <PackageMinus className="w-4 h-4 text-emerald-700" />
            <span>Material Wastage / खराब माल की Entry</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLedgerModal(true)}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <History className="w-4 h-4 text-emerald-700" />
            <span>Stock Ledger / स्टॉक बही</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Material / नया कच्चा माल</span>
          </button>
        </div>
      </div>

      {/* Stock Summary Pill Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Valuation</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">{formatINR(totalRawValue)}</div>
          <div className="text-[10px] text-slate-400">कुल कच्चा माल का मूल्य</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Material Items</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{materials.length}</div>
          <div className="text-[10px] text-slate-400">दर्ज कच्ची सामग्रियां</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Low Stock Alerts</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">
            {materials.filter((m) => m.currentStock <= m.minStockAlert).length}
          </div>
          <div className="text-[10px] text-amber-700">पुनः ऑर्डर करने योग्य</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Stock Health</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">
            {materials.filter((m) => m.currentStock > m.minStockAlert).length} / {materials.length}
          </div>
          <div className="text-[10px] text-slate-400">पर्याप्त मात्रा में उपलब्ध</div>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search raw material name / सामग्री का नाम खोजें..."
            className="w-full pl-11 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
        >
          <option value="ALL">All Categories / सभी श्रेणियां</option>
          {Object.entries(MATERIAL_CATEGORIES).map(([key, val]) => (
            <option key={key} value={key}>
              {val.en} ({val.hi})
            </option>
          ))}
        </select>
      </div>

      {/* Materials Cards / Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filteredMaterials.map((m) => {
          const isLow = m.currentStock <= m.minStockAlert;
          const stockVal = m.currentStock * (m.avgRate || 0);

          return (
            <div
              key={m.id}
              className={`bg-white rounded-3xl p-5 border transition-all shadow-xs flex flex-col justify-between ${
                isLow ? 'border-amber-300 ring-1 ring-amber-200' : 'border-slate-200/80 hover:border-emerald-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">
                    {MATERIAL_CATEGORIES[m.category]?.en || m.category}
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isLow
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                    }`}
                  >
                    {isLow ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                    <span>{isLow ? 'Low Stock / कम स्टॉक' : 'Healthy / पर्याप्त'}</span>
                  </span>
                </div>

                <h3 className="font-extrabold text-base text-slate-900 mt-2.5 leading-snug">
                  {m.name}
                </h3>
                {m.nameHindi && (
                  <p className="text-xs text-slate-500 font-medium mt-0.5">{m.nameHindi}</p>
                )}

                <div className="mt-4 p-3 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Live Stock
                    </span>
                    <span className={`text-base font-extrabold ${isLow ? 'text-amber-800' : 'text-slate-900'}`}>
                      {formatIndianNumber(m.currentStock)}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        {m.isPatti ? 'KG' : (UNIT_LABELS[m.unit]?.en || m.unit)}
                      </span>
                    </span>
                    {m.isPatti && (
                      <div className="text-[10px] font-bold mt-0.5">
                        {m.piecesPerKg && m.piecesPerKg > 0 ? (
                          <span className="text-emerald-700">
                            ≈ {formatIndianNumber(Math.round(m.currentStock * m.piecesPerKg))} PCS
                          </span>
                        ) : (
                          <span className="text-amber-700">रूपांतरण बाकी</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Min Alert
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      {m.minStockAlert} {m.isPatti ? 'KG' : m.unit}
                    </span>
                    {m.isPatti && (
                      <div className="text-[10px] mt-0.5 font-semibold">
                        {m.piecesPerKg && m.piecesPerKg > 0 ? (
                          <span className="text-slate-600">{m.piecesPerKg} pcs/kg</span>
                        ) : (
                          <span className="text-amber-700">रूपांतरण सेट नहीं</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Avg Rate
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      ₹{m.avgRate ?? m.ratePerKg ?? 0}/{m.isPatti ? 'KG' : m.unit}
                    </span>
                    {m.isPatti && m.ratePerPiece && (
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        (₹{m.ratePerPiece.toFixed(3)}/Pc)
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Stock Value
                    </span>
                    <span className="text-xs font-extrabold text-emerald-800">
                      {formatINR(stockVal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 mt-4 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(m)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Delete raw material "${m.name}"?`)) {
                      deleteMaterial(m.id);
                    }
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {showWastageModal && (
        <MaterialWastageModal
          materials={materials}
          stockLedger={stockLedger}
          onClose={() => setShowWastageModal(false)}
          recordMaterialWastage={recordMaterialWastage}
        />
      )}

      {/* Add / Edit Material Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  {editingMaterial ? 'Edit Raw Material' : 'Add New Raw Material'}
                </h3>
                <p className="text-xs text-slate-500">कच्ची सामग्री का विवरण दर्ज करें</p>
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
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Material Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 350 GSM Cyber XL Duplex Board"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Material Name in Hindi (हिंदी नाम)
                </label>
                <input
                  type="text"
                  value={nameHindi}
                  onChange={(e) => setNameHindi(e.target.value)}
                  placeholder="उदा. 350 जीएसएम डुप्लेक्स बोर्ड"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Category / वर्ग
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Material['category'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    {Object.entries(MATERIAL_CATEGORIES).map(([key, val]) => (
                      <option key={key} value={key}>
                        {val.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Unit / इकाई
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as UnitType)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    {Object.entries(UNIT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.en} ({v.hi})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Current Stock *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Min Alert Qty
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="500"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Avg Rate (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={avgRate}
                    onChange={(e) => setAvgRate(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="₹ Rate"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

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
                  {submitting ? 'Saving...' : 'Save Material / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Ledger History Modal */}
      {showLedgerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setShowLedgerModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-emerald-700" />
                  <span>Raw Material Stock Ledger / आवक-जावक बही</span>
                </h3>
                <p className="text-xs text-slate-500">कच्चा माल खरीद और उत्पादन में खपत का ब्यौरा</p>
              </div>
              <button
                type="button"
                onClick={() => setShowLedgerModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3">
              {materialLedger.length === 0 ? (
                <div className="text-center py-12 text-xs text-slate-400">
                  No stock ledger entries yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {materialLedger.map((l) => (
                    <div key={l.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                            l.type === 'IN'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {l.type === 'IN' ? (
                            <ArrowDownRight className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{l.itemName}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatDate(l.date)} • {l.notes || l.referenceNo || 'Movement'}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div
                          className={`font-black text-sm ${
                            l.type === 'IN' ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {l.type === 'IN' ? '+' : '-'}
                          {formatIndianNumber(l.quantity)} {l.unit}
                        </div>
                        <div className="text-[10px] text-slate-400 font-medium">
                          Bal: {formatIndianNumber(l.balanceAfter)} {l.unit}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
