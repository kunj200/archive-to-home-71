// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate } from '../../utils/formatters';
import { Material } from '../../types';
import {
  Layers,
  Plus,
  Scale,
  Edit2,
  ShoppingCart,
  Calculator,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Info,
  Sliders,
  DollarSign,
  Package,
  ArrowRightLeft,
} from 'lucide-react';

interface PattiMasterViewProps {
  onNavigateToPurchase?: (materialId: string) => void;
}

export const PattiMasterView: React.FC<PattiMasterViewProps> = ({ onNavigateToPurchase }) => {
  const {
    materials,
    purchases,
    businessProfile,
    updatePattiConversion,
    updateDefaultPattiRate,
    addMaterial,
    allocateGeneralPatti,
    ensureStandardPattiAndBoxComponents,
  } = useData();

  // Filter all Patti materials
  const pattiMaterials = materials.filter(
    (m) => m.isPatti || m.category === 'PATTI' || m.materialRole === 'PATTI'
  );

  // States
  const [editingPatti, setEditingPatti] = useState<Material | null>(null);
  const [editPiecesPerKg, setEditPiecesPerKg] = useState<number | ''>('');
  const [editRatePerKg, setEditRatePerKg] = useState<number | ''>(180);

  const [showGlobalRateModal, setShowGlobalRateModal] = useState(false);
  const [globalRateInput, setGlobalRateInput] = useState<number | ''>(
    businessProfile?.defaultPattiRatePerKg || 180
  );

  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customNameHindi, setCustomNameHindi] = useState('');
  const [customPiecesPerKg, setCustomPiecesPerKg] = useState<number | ''>('');
  const [customRatePerKg, setCustomRatePerKg] = useState<number | ''>(
    businessProfile?.defaultPattiRatePerKg || 180
  );

  const [submitting, setSubmitting] = useState(false);

  // General / Unallocated Patti allocation state
  const generalPatti = materials.find(
    (m) =>
      m.isUnallocatedPatti ||
      m.name.toLowerCase().includes('unallocated') ||
      m.name.toLowerCase().includes('general')
  );
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [targetPattiId, setTargetPattiId] = useState('');
  const [allocateKg, setAllocateKg] = useState<number | ''>('');
  const [allocating, setAllocating] = useState(false);

  const handleOpenAllocate = () => {
    const firstTarget = pattiMaterials.find((m) => m.id !== generalPatti?.id);
    setTargetPattiId(firstTarget?.id || '');
    setAllocateKg(generalPatti?.currentStock ? Math.min(generalPatti.currentStock, 10) : '');
    setShowAllocateModal(true);
  };

  const handleAllocateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPattiId || !allocateKg || allocateKg <= 0) return;

    setAllocating(true);
    try {
      await allocateGeneralPatti(targetPattiId, Number(allocateKg));
      setShowAllocateModal(false);
    } catch (err: any) {
      alert(err?.message || 'Allocation failed');
    } finally {
      setAllocating(false);
    }
  };

  // Interactive Live Calculator State
  const [calcPattiId, setCalcPattiId] = useState<string>(pattiMaterials[0]?.id || '');
  const [calcInputType, setCalcInputType] = useState<'KG' | 'PCS'>('KG');
  const [calcValue, setCalcValue] = useState<number | ''>(10); // default 10 KG

  const selectedCalcPatti =
    pattiMaterials.find((m) => m.id === calcPattiId) || pattiMaterials[0];
  const calcHasConv = typeof selectedCalcPatti?.piecesPerKg === 'number' && selectedCalcPatti.piecesPerKg > 0;
  const calcPcsPerKg = calcHasConv ? selectedCalcPatti!.piecesPerKg! : 0;
  const calcRatePerKg = selectedCalcPatti?.ratePerKg || selectedCalcPatti?.avgRate || 180;
  const calcRatePerPiece =
    calcHasConv && calcPcsPerKg > 0 ? calcRatePerKg / calcPcsPerKg : 0;

  let calcResultPcs = 0;
  let calcResultKg = 0;
  let calcTotalCost = 0;

  if (typeof calcValue === 'number' && calcValue > 0) {
    if (calcInputType === 'KG') {
      calcResultKg = calcValue;
      calcResultPcs = calcHasConv ? Math.round(calcValue * calcPcsPerKg) : 0;
      calcTotalCost = Math.round(calcValue * calcRatePerKg);
    } else {
      calcResultPcs = calcValue;
      calcResultKg = calcHasConv ? Math.round((calcValue / calcPcsPerKg) * 1000) / 1000 : 0;
      calcTotalCost = calcHasConv ? Math.round(calcValue * calcRatePerPiece) : 0;
    }
  }

  // Edit Modal handler
  const handleOpenEdit = (patti: Material) => {
    setEditingPatti(patti);
    setEditPiecesPerKg(patti.piecesPerKg || '');
    setEditRatePerKg(patti.ratePerKg || patti.avgRate || 180);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPatti) return;

    setSubmitting(true);
    try {
      const pcsVal = editPiecesPerKg === '' || Number(editPiecesPerKg) <= 0 ? undefined : Number(editPiecesPerKg);
      const rateVal = editRatePerKg === '' ? (editingPatti.ratePerKg || 180) : Number(editRatePerKg);
      await updatePattiConversion(
        editingPatti.id,
        pcsVal,
        rateVal
      );
      setEditingPatti(null);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Global Rate handler
  const handleSaveGlobalRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!globalRateInput) return;

    setSubmitting(true);
    try {
      await updateDefaultPattiRate(Number(globalRateInput));
      setShowGlobalRateModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Add Custom Patti Category handler
  const handleAddCustomPatti = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    setSubmitting(true);
    try {
      const pcsPerKg = customPiecesPerKg !== '' && Number(customPiecesPerKg) > 0 ? Number(customPiecesPerKg) : undefined;
      const ratePerKg = customRatePerKg !== '' ? Number(customRatePerKg) : (businessProfile?.defaultPattiRatePerKg || 180);
      const ratePerPiece = pcsPerKg ? Math.round((ratePerKg / pcsPerKg) * 1000) / 1000 : undefined;

      await addMaterial({
        name: customName.trim(),
        nameHindi: customNameHindi.trim() || customName.trim(),
        category: 'PATTI',
        unit: 'KG',
        currentStock: 0,
        minStockAlert: 10,
        avgRate: ratePerKg,
        isPatti: true,
        pattiCategory: `CUSTOM_${Date.now()}`,
        ...(pcsPerKg ? { piecesPerKg: pcsPerKg, ratePerPiece } : {}),
        ratePerKg: ratePerKg,
        materialRole: 'PATTI',
      });

      setShowAddCustomModal(false);
      setCustomName('');
      setCustomNameHindi('');
      setCustomPiecesPerKg('');
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Total summary: Stock in KG
  const totalPattiKg = pattiMaterials.reduce((acc, m) => acc + (m.currentStock || 0), 0);
  const totalPattiValuation = pattiMaterials.reduce(
    (acc, m) => acc + (m.currentStock || 0) * (m.avgRate || m.ratePerKg || 180),
    0
  );

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Layers className="w-6 h-6 text-emerald-800" />
            <span>Dynamic Patti Master / पट्टी मास्टर प्रबंधन</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            4 मुख्य आकार (5KG, 2KG, 1KG, 1/2KG) व कस्टम श्रेणियां, प्रति किलो पीस दर एवं लाइव रूपांतरण
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => ensureStandardPattiAndBoxComponents()}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
            title="Verify 4 standard patti categories & box boms"
          >
            <RefreshCw className="w-4 h-4 text-emerald-700" />
            <span>Sync Standards / मानक सिंक</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddCustomModal(true)}
            className="px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Custom Patti / नई पट्टी जोड़ें</span>
          </button>
        </div>
      </div>

      {/* Global Base Purchase Rate Callout Banner */}
      <div className="bg-gradient-to-r from-emerald-800 to-teal-800 rounded-3xl p-5 lg:p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-white/5 pointer-events-none transform skew-x-12" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700/80 text-emerald-200 text-[11px] font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Standard Patti Pricing Architecture</span>
            </div>
            <h3 className="text-lg lg:text-xl font-bold">
              Common Default Patti Purchase Rate: {formatINR(businessProfile?.defaultPattiRatePerKg || 180)} / KG
            </h3>
            <p className="text-xs lg:text-sm text-emerald-100 max-w-2xl leading-relaxed">
              सभी पट्टी का बेस क्रय मूल्य डिफ़ॉल्ट रूप से ₹{businessProfile?.defaultPattiRatePerKg || 180}/किग्रा रहता है,
              परन्तु प्रत्येक पट्टी की कटिंग चौड़ाई व आकार के कारण <span className="font-bold underline">प्रति किलो पीस (Pieces per KG)</span> भिन्न होते हैं।
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setGlobalRateInput(businessProfile?.defaultPattiRatePerKg || 180);
                setShowGlobalRateModal(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-white text-emerald-900 hover:bg-emerald-50 font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
            >
              <DollarSign className="w-4 h-4 text-emerald-700" />
              <span>Set Base Rate (₹/KG)</span>
            </button>
          </div>
        </div>
      </div>

      {/* General / Unallocated Patti Allocation Banner */}
      {generalPatti && (
        <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-3xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <ArrowRightLeft className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-black text-sm sm:text-base text-slate-900">
                  General / Unallocated Raw Patti (सामान्य अनावंटित पट्टी)
                </h4>
                <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-bold">
                  Live Stock
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                उपलब्ध अनावंटित वजन:{' '}
                <strong className="text-amber-900 font-black text-sm">
                  {formatIndianNumber(generalPatti.currentStock || 0)} KG
                </strong>{' '}
                (क्रय दर: ₹{generalPatti.avgRate || 75}/KG)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAllocate}
            disabled={(generalPatti.currentStock || 0) <= 0}
            className="px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 active:scale-95 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
          >
            <ArrowRightLeft className="w-4 h-4" />
            <span>Allocate to Box Size / आकारों में बांटें</span>
          </button>
        </div>
      )}

      {/* Patti Category Cards Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-extrabold text-slate-900 text-sm lg:text-base flex items-center gap-2">
            <Scale className="w-4 h-4 text-emerald-800" />
            <span>Patti Categories & Conversion Rates ({pattiMaterials.length} Types)</span>
          </h3>
          <span className="text-xs text-slate-500 font-semibold">
            Total Inventory: {formatIndianNumber(totalPattiKg)} KG ({formatINR(totalPattiValuation)})
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {pattiMaterials.map((patti) => {
            const stockInKg = patti.currentStock || 0;
            const ratePerKg = patti.ratePerKg || patti.avgRate || 180;
            const hasConversion = typeof patti.piecesPerKg === 'number' && patti.piecesPerKg > 0;
            const pcsPerKg = hasConversion ? patti.piecesPerKg! : null;
            const ratePerPiece = hasConversion && pcsPerKg ? ratePerKg / pcsPerKg : null;
            const stockInPcs = hasConversion && pcsPerKg ? Math.round(stockInKg * pcsPerKg) : null;
            const isLowStock = stockInKg <= (patti.minStockAlert || 10);

            return (
              <div
                key={patti.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div>
                  {/* Category Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-black text-base text-slate-900 group-hover:text-emerald-800 transition-colors">
                        {patti.name}
                      </div>
                      <div className="text-xs text-emerald-700 font-semibold">
                        {patti.nameHindi || patti.name}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        hasConversion
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-100 text-amber-900 border border-amber-300'
                      }`}
                    >
                      {hasConversion ? '✓ Set' : '⚠️ Pending'}
                    </span>
                  </div>

                  {/* Stock Displays: Primary KG stock */}
                  <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center justify-between">
                      <span>Live Stock (वास्तविक वजन)</span>
                      <span className="text-slate-500 font-bold">KG</span>
                    </div>
                    <div className="flex items-baseline justify-between mt-1">
                      <div className="text-xl font-black text-slate-900">
                        {formatIndianNumber(stockInKg)}{' '}
                        <span className="text-xs text-slate-500 font-bold">KG</span>
                      </div>
                      {hasConversion ? (
                        <div className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          ≈ {formatIndianNumber(stockInPcs!)} PCS
                        </div>
                      ) : (
                        <div className="text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          रूपांतरण बाकी
                        </div>
                      )}
                    </div>
                    {isLowStock && (
                      <div className="text-[10px] text-amber-700 font-bold mt-1.5 flex items-center gap-1">
                        <span>⚠️ Low Stock Alert (Min: {patti.minStockAlert || 10} KG)</span>
                      </div>
                    )}
                  </div>

                  {/* Conversion Metrics */}
                  <div className="mt-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Pieces per 1 KG:</span>
                      <span
                        className={`font-extrabold px-2 py-0.5 rounded-md ${
                          hasConversion
                            ? 'text-slate-900 bg-slate-100'
                            : 'text-amber-800 bg-amber-50 border border-amber-200'
                        }`}
                      >
                        {hasConversion ? `${formatIndianNumber(pcsPerKg!)} PCS/KG` : 'सेट नहीं है (Not Set)'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-500 font-medium">Purchase Rate per KG:</span>
                      <span className="font-extrabold text-slate-900">
                        {formatINR(ratePerKg)} / KG
                      </span>
                    </div>

                    <div className="flex items-center justify-between py-1">
                      <span className="text-slate-500 font-medium">Cost per Piece:</span>
                      {hasConversion && ratePerPiece ? (
                        <span className="font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          ₹{ratePerPiece.toFixed(3)} / Piece
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold text-[11px]">
                          रूपांतरण के बाद दिखेगा
                        </span>
                      )}
                    </div>

                    {!hasConversion && (
                      <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200 text-[10px] text-amber-900">
                        ⚠️ उत्पादन में उपयोग से पहले Pieces per KG दर्ज करें।
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(patti)}
                    className="flex-1 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                    <span>{hasConversion ? 'Edit Conversion' : 'Set Conversion'}</span>
                  </button>

                  {onNavigateToPurchase && (
                    <button
                      type="button"
                      onClick={() => onNavigateToPurchase(patti.id)}
                      className="py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      title="Buy Patti in KG"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Buy</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Interactive Live Conversion & Cost Calculator (KG ↔ PCS) */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 lg:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-800" />
              <span>Interactive Patti Conversion & Cost Calculator / लाइव रूपांतरण कैलकुलेटर</span>
            </h3>
            <p className="text-xs text-slate-500">
              किलो या पीस दर्ज करके तुरंत वजन, डिब्बों की संख्या व अनुमानित खरीद मूल्य जांचें
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-bold">Select Size:</span>
            <select
              value={calcPattiId}
              onChange={(e) => setCalcPattiId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {pattiMaterials.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.piecesPerKg ? `(${p.piecesPerKg} pcs/kg)` : '(रूपांतरण सेट नहीं)'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          {/* Input Block */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Input Unit Type:</span>
              <div className="flex rounded-lg bg-slate-200 p-0.5">
                <button
                  type="button"
                  onClick={() => setCalcInputType('KG')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    calcInputType === 'KG'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Weight (KG / किलो)
                </button>
                <button
                  type="button"
                  onClick={() => setCalcInputType('PCS')}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-all ${
                    calcInputType === 'PCS'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quantity (PCS / पीस)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase">
                {calcInputType === 'KG' ? 'Enter Weight in KG (किलो भरें)' : 'Enter Pieces (पीस भरें)'}
              </label>
              <div className="relative mt-1">
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={calcValue}
                  onChange={(e) =>
                    setCalcValue(e.target.value === '' ? '' : parseFloat(e.target.value))
                  }
                  placeholder="e.g. 10"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base font-extrabold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                  {calcInputType}
                </span>
              </div>
            </div>

            <div className="text-[11px] text-slate-500">
              Conversion Status:{' '}
              <span className={`font-bold ${calcHasConv ? 'text-slate-800' : 'text-amber-800'}`}>
                {calcHasConv ? `1 KG = ${calcPcsPerKg} Pieces` : 'रूपांतरण सेट नहीं है (Pieces/KG Pending)'}
              </span>
            </div>
          </div>

          {/* Equal Arrow */}
          <div className="hidden md:flex flex-col items-center justify-center text-emerald-800">
            <Scale className="w-8 h-8" />
            <span className="text-xs font-bold mt-1">Equals (बराबर)</span>
          </div>

          {/* Output Block */}
          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-3">
            <div className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
              Calculated Equivalent & Total Cost
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white p-3 rounded-xl border border-emerald-100">
                <div className="text-[10px] text-slate-500 font-semibold uppercase">
                  {calcInputType === 'KG' ? 'Equivalent Pieces' : 'Equivalent Weight'}
                </div>
                <div className="text-lg font-black text-emerald-900 mt-0.5">
                  {calcHasConv
                    ? calcInputType === 'KG'
                      ? `${formatIndianNumber(calcResultPcs)} Pcs`
                      : `${calcResultKg} Kg`
                    : 'रूपांतरण बाकी'}
                </div>
              </div>

              <div className="bg-white p-3 rounded-xl border border-emerald-100">
                <div className="text-[10px] text-slate-500 font-semibold uppercase">
                  Cost per Piece
                </div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  {calcHasConv && calcRatePerPiece > 0
                    ? `₹${calcRatePerPiece.toFixed(3)}`
                    : 'रूपांतरण बाकी'}
                </div>
              </div>
            </div>

            <div className="bg-white p-3 rounded-xl border border-emerald-100 flex items-center justify-between">
              <div>
                <div className="text-[10px] text-slate-500 font-semibold uppercase">
                  Total Valuation / कुल अनुमानित लागत
                </div>
                <div className="text-xl font-black text-emerald-800 mt-0.5">
                  {calcInputType === 'PCS' && !calcHasConv ? 'रूपांतरण आवश्यक' : formatINR(calcTotalCost)}
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500">
                Rate: ₹{calcRatePerKg}/Kg
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Patti Purchase History & Specifications Table */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-base text-slate-900">
              Patti Specifications & Stock Register / विस्तृत तालिका
            </h3>
            <p className="text-xs text-slate-500">
              प्रत्येक पट्टी की वर्तमान स्थिति, खरीद दर और प्रति डिब्बा लागत फॉर्मूला
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Patti Category / आकार</th>
                <th className="py-3 px-4 text-center">Pieces / KG</th>
                <th className="py-3 px-4 text-right">Rate / KG</th>
                <th className="py-3 px-4 text-right">Rate / Piece</th>
                <th className="py-3 px-4 text-right">Live Stock (KG)</th>
                <th className="py-3 px-4 text-right">Equivalent (PCS)</th>
                <th className="py-3 px-4 text-right">Total Valuation</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
              {pattiMaterials.map((m) => {
                const stockKg = m.currentStock || 0;
                const ratePerKg = m.ratePerKg || m.avgRate || 180;
                const hasConv = typeof m.piecesPerKg === 'number' && m.piecesPerKg > 0;
                const pcsPerKg = hasConv ? m.piecesPerKg! : null;
                const ratePerPiece = hasConv && pcsPerKg ? ratePerKg / pcsPerKg : null;
                const stockPcs = hasConv && pcsPerKg ? Math.round(stockKg * pcsPerKg) : null;
                const totalVal = Math.round(stockKg * ratePerKg);

                return (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      <div>{m.name}</div>
                      <div className="text-[11px] text-slate-400 font-normal">
                        {m.nameHindi || '-'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-xs ${
                          hasConv
                            ? 'bg-slate-100 text-slate-800'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {hasConv ? `${formatIndianNumber(pcsPerKg!)} PCS/KG` : 'रूपांतरण बाकी'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-slate-900">
                      {formatINR(ratePerKg)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-emerald-800">
                      {hasConv && ratePerPiece ? `₹${ratePerPiece.toFixed(3)}` : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-black text-slate-900">
                      {formatIndianNumber(stockKg)} KG
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-slate-600">
                      {hasConv && stockPcs !== null ? `${formatIndianNumber(stockPcs)} PCS` : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-black text-emerald-800">
                      {formatINR(totalVal)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(m)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Set / Edit Conversion & Rate"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Conversion & Rate Modal */}
      {editingPatti && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Edit Patti Settings: {editingPatti.name}
                </h3>
                <p className="text-xs text-slate-500">
                  प्रति किलो पीस की संख्या एवं डिफ़ॉल्ट क्रय मूल्य बदलें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPatti(null)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Pieces per 1 KG (प्रति किलो पीस की संख्या)</span>
                  <span className="text-[10px] text-slate-400 font-normal">Optional / वैकल्पिक</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={editPiecesPerKg}
                  onChange={(e) =>
                    setEditPiecesPerKg(e.target.value === '' ? '' : parseInt(e.target.value, 10))
                  }
                  placeholder="e.g. 380 (यदि अभी ज्ञात नहीं है तो खाली छोड़ें)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400 placeholder:font-normal"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  💡 हम अभी 1 KG में पीस संख्या नहीं जानते। वास्तविक गिनती के बाद आप इसे कभी भी दर्ज कर सकते हैं। खाली छोड़ने पर कोई काल्पनिक मान नहीं माना जाएगा।
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Default Purchase Rate per KG (₹ प्रति किलो दर) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={editRatePerKg}
                  onChange={(e) =>
                    setEditRatePerKg(e.target.value === '' ? '' : parseFloat(e.target.value))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Live Preview */}
              {editPiecesPerKg && editRatePerKg ? (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                  <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Auto Calculated Piece Rate (प्रति पीस दर)</span>
                  </div>
                  <div className="text-base font-black text-emerald-800">
                    ₹{(Number(editRatePerKg) / Number(editPiecesPerKg)).toFixed(3)} / Piece
                  </div>
                  <div className="text-[11px] text-emerald-700">
                    Formula: ₹{editRatePerKg} ÷ {editPiecesPerKg} pieces
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  ⚠️ Pieces per KG सेट न होने पर स्टॉक केवल KG में रहेगा, और उत्पादन (Production) में उपयोग करने से पहले रूपांतरण दर्ज करना होगा।
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPatti(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Settings / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Global Default Rate Modal */}
      {showGlobalRateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Set Base Rate for All Patti Sizes
                </h3>
                <p className="text-xs text-slate-500">
                  सभी पट्टी की डिफ़ॉल्ट दर प्रति किलो में अपडेट करें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGlobalRateModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveGlobalRate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Common Rate per KG (₹ प्रति किलो) *
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={globalRateInput}
                  onChange={(e) =>
                    setGlobalRateInput(e.target.value === '' ? '' : parseFloat(e.target.value))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  This rate will update 5 KG, 2 KG, 1 KG, 1/2 KG Patti base rate and re-calculate piece rates accordingly.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGlobalRateModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Updating...' : 'Update All / सभी अपडेट करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Custom Patti Category Modal */}
      {showAddCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">
                  Add Custom Patti Category / नई पट्टी आकार
                </h3>
                <p className="text-xs text-slate-500">
                  भविष्य में किसी भी नए आकार या विशेष प्रकार की पट्टी जोड़ें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCustomModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomPatti} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Patti Name (English) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 250g Patti or 3 KG Luxury Patti"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Patti Name (हिंदी)
                </label>
                <input
                  type="text"
                  placeholder="उदा. 250 ग्राम पट्टी"
                  value={customNameHindi}
                  onChange={(e) => setCustomNameHindi(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center justify-between">
                    <span>Pieces per KG</span>
                    <span className="text-[10px] text-slate-400 font-normal">Optional</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="वैकल्पिक"
                    value={customPiecesPerKg}
                    onChange={(e) =>
                      setCustomPiecesPerKg(
                        e.target.value === '' ? '' : parseInt(e.target.value, 10)
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400 placeholder:font-normal"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Rate per KG (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={customRatePerKg}
                    onChange={(e) =>
                      setCustomRatePerKg(
                        e.target.value === '' ? '' : parseFloat(e.target.value)
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {customPiecesPerKg && customRatePerKg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <span className="text-slate-600">Calculated piece rate: </span>
                  <span className="font-extrabold text-emerald-800">
                    ₹{(Number(customRatePerKg) / Number(customPiecesPerKg)).toFixed(3)} / Piece
                  </span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCustomModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Adding...' : '+ Add Category / जोड़ें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Allocate Unallocated Patti Modal */}
      {showAllocateModal && generalPatti && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowAllocateModal(false)}
          />
          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 z-10 animate-in zoom-in-95">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2 mb-1">
              <ArrowRightLeft className="w-5 h-5 text-emerald-800" />
              <span>पट्टी का आवंटन / Allocate Patti</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              अनावंटित पट्टी से वजन को विशिष्ट डिब्बा आकार (2 KG, 1 KG, 1/2 KG, 1/4 KG) में स्थानांतरित करें।
            </p>

            <form onSubmit={handleAllocateSubmit} className="space-y-4">
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-xs flex justify-between items-center">
                <span className="font-semibold text-amber-900">उपलब्ध अनावंटित पट्टी:</span>
                <span className="font-extrabold text-amber-800 text-sm">
                  {formatIndianNumber(generalPatti.currentStock || 0)} KG
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Target Patti Size / लक्ष्य पट्टी श्रेणी *
                </label>
                <select
                  value={targetPattiId}
                  onChange={(e) => setTargetPattiId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none"
                >
                  {pattiMaterials
                    .filter((m) => m.id !== generalPatti.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.nameHindi || ''}) — Current: {m.currentStock || 0} KG
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Quantity to Allocate / आवंटित वजन (KG) *
                </label>
                <input
                  type="number"
                  step="any"
                  max={generalPatti.currentStock || 0}
                  min="0.001"
                  required
                  value={allocateKg}
                  onChange={(e) =>
                    setAllocateKg(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  placeholder="e.g. 10.5"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-extrabold text-slate-900 outline-none"
                />
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAllocateModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  रद्द करें / Cancel
                </button>
                <button
                  type="submit"
                  disabled={allocating}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50"
                >
                  {allocating ? 'आवंटित कर रहे हैं...' : 'स्थानांतरित करें / Allocate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
