import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, UNIT_LABELS } from '../../utils/formatters';
import {
  Warehouse,
  Boxes,
  PackageCheck,
  Edit2,
  Check,
  X,
  History,
  AlertCircle,
  Search,
  Layers,
} from 'lucide-react';

export const OpeningStockView: React.FC = () => {
  const { materials, products, stockLedger, recordOpeningStock } = useData();

  const [activeSubTab, setActiveSubTab] = useState<'MATERIALS' | 'BOXES' | 'AUDIT'>('MATERIALS');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editQty, setEditQty] = useState<number | ''>('');
  const [editRate, setEditRate] = useState<number | ''>('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleStartEdit = (
    id: string,
    currentStock: number,
    currentRate: number,
    defaultNotes: string
  ) => {
    setEditingId(id);
    setEditQty(currentStock);
    setEditRate(currentRate);
    setEditNotes(defaultNotes);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditQty('');
    setEditRate('');
    setEditNotes('');
  };

  const handleSaveStock = async (itemType: 'MATERIAL' | 'BOX', id: string) => {
    if (editQty === '') return;
    setSaving(true);
    try {
      await recordOpeningStock(
        itemType,
        id,
        Number(editQty),
        editRate !== '' ? Number(editRate) : undefined,
        editNotes.trim() || 'Opening Stock Adjustment / शुरुआती स्टॉक समायोजन'
      );
      handleCancelEdit();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // Filtered lists
  const filteredMaterials = materials.filter((m) => {
    const q = search.toLowerCase();
    return (
      m.name.toLowerCase().includes(q) ||
      (m.nameHindi && m.nameHindi.includes(q)) ||
      m.category.toLowerCase().includes(q)
    );
  });

  const filteredProducts = products.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.nameHindi && p.nameHindi.includes(q)) ||
      p.size.toLowerCase().includes(q)
    );
  });

  const openingAuditLogs = stockLedger.filter(
    (l) =>
      l.type === 'ADJUSTMENT' ||
      (l.notes && l.notes.toLowerCase().includes('opening')) ||
      (l.notes && l.notes.toLowerCase().includes('शुरुआती'))
  );

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Warehouse className="w-6 h-6 text-emerald-800" />
            <span>Opening Stock Management / शुरुआती स्टॉक प्रबंधन</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            फैक्ट्री शुरू करने से पहले पेंदा, इनर फोल्डिंग, पट्टी व तैयार डिब्बों का आरंभिक स्टॉक सेट करें
          </p>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex max-w-full items-center gap-2 overflow-x-auto border-b border-slate-200 pb-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('MATERIALS')}
          className={`shrink-0 pb-3 px-4 text-xs lg:text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'MATERIALS'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Raw Materials / कच्चा माल ({materials.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('BOXES')}
          className={`shrink-0 pb-3 px-4 text-xs lg:text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'BOXES'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          <span>Ready Boxes / तैयार डिब्बे ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('AUDIT')}
          className={`shrink-0 pb-3 px-4 text-xs lg:text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
            activeSubTab === 'AUDIT'
              ? 'border-emerald-700 text-emerald-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Audit Trail / खाता ऑडिट</span>
        </button>
      </div>

      {/* Search Input */}
      {activeSubTab !== 'AUDIT' && (
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="नाम या श्रेणी से खोजें (e.g. 2 KG Bottom, 1 KG Folding)..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
          />
        </div>
      )}

      {/* RAW MATERIALS TAB */}
      {activeSubTab === 'MATERIALS' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50/70 border-b border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>निर्देश:</strong> किसी भी कच्चे माल की शुरुआती मात्रा व दर बदलने के लिए "Edit / बदलें" पर क्लिक करें। यह खरीद बिल के बिना सीधे ओपनिंग स्टॉक अपडेट करेगा।
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredMaterials.map((mat) => {
              const isEditing = editingId === mat.id;
              const unit = mat.isPatti || mat.category === 'PATTI' ? 'KG' : mat.unit;

              return (
                <div key={mat.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">
                        {mat.name}
                      </span>
                      {mat.category && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                          {mat.category}
                        </span>
                      )}
                      {mat.isUnallocatedPatti && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Unallocated
                        </span>
                      )}
                    </div>
                    {mat.nameHindi && (
                      <p className="text-xs text-emerald-800 font-medium mt-0.5">
                        {mat.nameHindi}
                      </p>
                    )}
                    <div className="text-xs text-slate-400 mt-1">
                      Current Rate: ₹{mat.avgRate || 0}/{unit}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          New Stock ({unit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-24 px-2.5 py-1.5 bg-white border border-emerald-400 rounded-lg text-sm font-extrabold text-slate-900 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          Rate / {unit} (₹)
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={editRate}
                          onChange={(e) => setEditRate(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-20 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 outline-none"
                        />
                      </div>

                      <div className="flex items-end gap-1.5 mt-4">
                        <button
                          type="button"
                          onClick={() => handleSaveStock('MATERIAL', mat.id)}
                          disabled={saving}
                          className="p-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                          title="Save Opening Stock"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="p-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-xs text-slate-400 font-semibold">उपलब्ध स्टॉक</div>
                        <div className="text-base font-extrabold text-slate-900">
                          {formatIndianNumber(mat.currentStock || 0)} {unit}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleStartEdit(
                            mat.id,
                            mat.currentStock || 0,
                            mat.avgRate || 0,
                            'Opening Material Stock'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit / बदलें</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* READY BOXES TAB */}
      {activeSubTab === 'BOXES' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50/70 border-b border-slate-200 text-xs text-slate-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>निर्देश:</strong> तैयार डिब्बों (2 KG, 1 KG, 1/2 KG, 1/4 KG) का मौजूदा फ़ैक्ट्री स्टॉक सेट करें।
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredProducts.map((prod) => {
              const isEditing = editingId === prod.id;

              return (
                <div key={prod.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">
                        {prod.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                        {prod.size}
                      </span>
                    </div>
                    {prod.nameHindi && (
                      <p className="text-xs text-emerald-800 font-medium mt-0.5">
                        {prod.nameHindi}
                      </p>
                    )}
                    <div className="text-xs text-slate-400 mt-1">
                      Sale Price: ₹{prod.salePrice || 0} | Est. Cost: ₹{prod.estCost || 0}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          New Stock (PCS)
                        </label>
                        <input
                          type="number"
                          step="1"
                          value={editQty}
                          onChange={(e) => setEditQty(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-24 px-2.5 py-1.5 bg-white border border-emerald-400 rounded-lg text-sm font-extrabold text-slate-900 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                          Unit Cost (₹)
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={editRate}
                          onChange={(e) => setEditRate(e.target.value === '' ? '' : Number(e.target.value))}
                          className="w-20 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 outline-none"
                        />
                      </div>

                      <div className="flex items-end gap-1.5 mt-4">
                        <button
                          type="button"
                          onClick={() => handleSaveStock('BOX', prod.id)}
                          disabled={saving}
                          className="p-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="p-2 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-xs text-slate-400 font-semibold">तैयार डिब्बे</div>
                        <div className="text-base font-extrabold text-slate-900">
                          {formatIndianNumber(prod.currentStock || 0)} PCS
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleStartEdit(
                            prod.id,
                            prod.currentStock || 0,
                            prod.estCost || 0,
                            'Opening Box Stock'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-emerald-600 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>Edit / बदलें</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {activeSubTab === 'AUDIT' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50/70 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-800" />
            <span>Opening Stock Adjustment Audit Trail / शुरुआती स्टॉक ऑडिट सूची</span>
          </div>

          <div className="divide-y divide-slate-100">
            {openingAuditLogs.map((log) => (
              <div key={log.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-extrabold text-slate-900 text-sm">{log.itemName}</div>
                  <p className="text-slate-500 mt-0.5">{log.notes || 'Opening Stock Entry'}</p>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-emerald-800 text-sm">
                    {formatIndianNumber(log.quantity)} {log.unit}
                  </div>
                  <div className="text-slate-400 text-[10px] mt-0.5">
                    {log.date}
                  </div>
                </div>
              </div>
            ))}

            {openingAuditLogs.length === 0 && (
              <div className="p-8 text-center text-slate-400">
                कोई शुरुआती स्टॉक ऑडिट नहीं मिला
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
