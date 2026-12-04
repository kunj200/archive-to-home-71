import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { StockHistory } from '../StockHistory';
import { Button } from '@/components/ui/button';
import { formatINR, formatIndianNumber, BOX_CATEGORIES } from '../../utils/formatters';
import { Product, BoxSize } from '../../types';
import {
  PackageCheck,
  History,
  Plus,
  Search,
  AlertTriangle,
  SlidersHorizontal,
  Edit2,
  Trash2,
  CheckCircle2,
  Layers,
} from 'lucide-react';

export const ReadyBoxStockView: React.FC = () => {
  const {
    products,
    materials,
    inventoryItems,
    boms,
    deleteProduct,
    adjustProductStock,
    saveProductWithBOM,
  } = useData();

  const [historyItemId, setHistoryItemId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSize, setSelectedSize] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState<Product | null>(null);
  const [newStockVal, setNewStockVal] = useState<number | ''>('');
  const [adjustReason, setAdjustReason] = useState('Physical Stock Audit / स्टॉक मिलान');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const productSaveRequestId = React.useRef('');

  // Form State
  const [name, setName] = useState('');
  const [nameHindi, setNameHindi] = useState('');
  const [size, setSize] = useState<BoxSize>('1 KG');
  const [category, setCategory] = useState<Product['category']>('SWEET_BOX');
  const [productCode, setProductCode] = useState('');
  const [sellingUnit, setSellingUnit] = useState('PCS');
  const [isActive, setIsActive] = useState(true);
  const [currentStock, setCurrentStock] = useState<number | ''>(0);
  const [minStockAlert, setMinStockAlert] = useState<number | ''>(200);
  const [salePrice, setSalePrice] = useState<number | ''>(24);
  const [estCost, setEstCost] = useState<number | ''>(14);
  const [hsnCode, setHsnCode] = useState('48191010');

  // Dynamic 3-Piece Recipe Component Mapping State
  const [bottomMaterialId, setBottomMaterialId] = useState('');
  const [foldingMaterialId, setFoldingMaterialId] = useState('');
  const [pattiMaterialId, setPattiMaterialId] = useState('');

  // Available component options
  const bottomOptions = materials.filter(
    (m) => m.category === 'BOTTOM' || m.materialRole === 'BOTTOM' || m.name.toLowerCase().includes('bottom') || m.name.toLowerCase().includes('पेंदा')
  );
  const foldingOptions = materials.filter(
    (m) => m.category === 'FOLDING' || m.materialRole === 'FOLDING' || m.name.toLowerCase().includes('folding') || m.name.toLowerCase().includes('फोल्डिंग')
  );
  const pattiOptions = materials.filter(
    (m) => m.isPatti || m.category === 'PATTI' || m.materialRole === 'PATTI'
  );

  // Auto-suggest 3 components when size changes
  const applyPresetForSize = (chosenSize: string) => {
    setSize(chosenSize);
    if (chosenSize === '2 KG') {
      const b = bottomOptions.find((m) => m.name.includes('2 KG'));
      const f = foldingOptions.find((m) => m.name.includes('1 KG')); // Shared!
      const p = pattiOptions.find((m) => m.pattiCategory === '2_KG_PATTI' || m.name.includes('2 KG'));
      if (b) setBottomMaterialId(b.id);
      if (f) setFoldingMaterialId(f.id);
      if (p) setPattiMaterialId(p.id);
      if (!name) setName('2 KG Sweet Box');
      if (!productCode) setProductCode('SB-2KG');
    } else if (chosenSize === '1 KG') {
      const b = bottomOptions.find((m) => m.name.includes('1 KG') && !m.name.includes('1/2') && !m.name.includes('1/4'));
      const f = foldingOptions.find((m) => m.name.includes('1 KG')); // Shared!
      const p = pattiOptions.find((m) => m.pattiCategory === '1_KG_PATTI' || m.name.includes('1 KG'));
      if (b) setBottomMaterialId(b.id);
      if (f) setFoldingMaterialId(f.id);
      if (p) setPattiMaterialId(p.id);
      if (!name) setName('1 KG Sweet Box');
      if (!productCode) setProductCode('SB-1KG');
    } else if (chosenSize === '1/2 KG' || chosenSize === '500g') {
      const b = bottomOptions.find((m) => m.name.includes('1/2'));
      const f = foldingOptions.find((m) => m.name.includes('1/2'));
      const p = pattiOptions.find((m) => m.pattiCategory === 'HALF_KG_PATTI' || m.name.includes('1/2'));
      if (b) setBottomMaterialId(b.id);
      if (f) setFoldingMaterialId(f.id);
      if (p) setPattiMaterialId(p.id);
      if (!name) setName('1/2 KG Sweet Box');
      if (!productCode) setProductCode('SB-HALF');
    } else if (chosenSize === '1/4 KG' || chosenSize === '250g') {
      const b = bottomOptions.find((m) => m.name.includes('1/4'));
      const f = foldingOptions.find((m) => m.name.includes('1/4'));
      const p = pattiOptions.find((m) => m.pattiCategory === 'HALF_KG_PATTI' || m.name.includes('1/2')); // Uses 1/2 KG Patti
      if (b) setBottomMaterialId(b.id);
      if (f) setFoldingMaterialId(f.id);
      if (p) setPattiMaterialId(p.id);
      if (!name) setName('1/4 KG Sweet Box');
      if (!productCode) setProductCode('SB-QTR');
    }
  };

  const resetForm = () => {
    setName('');
    setNameHindi('');
    setSize('1 KG');
    setCategory('SWEET_BOX');
    setProductCode('');
    setSellingUnit('PCS');
    setIsActive(true);
    setCurrentStock(0);
    setMinStockAlert(200);
    setSalePrice(24);
    setEstCost(14);
    setHsnCode('48191010');
    setBottomMaterialId(bottomOptions[0]?.id || '');
    setFoldingMaterialId(foldingOptions[0]?.id || '');
    setPattiMaterialId(pattiOptions[0]?.id || '');
    setEditingProduct(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    applyPresetForSize('1 KG');
    productSaveRequestId.current = crypto.randomUUID();
    setShowAddModal(true);
  };

  const handleOpenEdit = (p: Product) => {
    productSaveRequestId.current = crypto.randomUUID();
    setEditingProduct(p);
    setName(p.name);
    setNameHindi(p.nameHindi || '');
    setSize(p.size as BoxSize);
    setCategory(p.category);
    setProductCode(p.productCode || '');
    setSellingUnit(p.sellingUnit || 'PCS');
    setIsActive(p.isActive !== false);
    setCurrentStock(p.currentStock);
    setMinStockAlert(p.minStockAlert);
    setSalePrice(p.salePrice);
    setEstCost(p.estCost);
    setHsnCode(p.hsnCode || '48191010');
    setBottomMaterialId(p.bottomMaterialId || '');
    setFoldingMaterialId(p.foldingMaterialId || '');
    setPattiMaterialId(p.pattiMaterialId || '');
    setShowAddModal(true);
  };

  const handleOpenAdjust = (p: Product) => {
    setSelectedProductForAdjust(p);
    setNewStockVal(p.currentStock);
    setAdjustReason('Physical Stock Audit / स्टॉक मिलान');
    setShowAdjustModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    try {
      // Calculate estimated cost from 3 components + labour
      const botMat = inventoryItems.find((m) => m.id === bottomMaterialId);
      const folMat = inventoryItems.find((m) => m.id === foldingMaterialId);
      const patMat = inventoryItems.find((m) => m.id === pattiMaterialId);

      const calculatedEstCost =
        (botMat?.avgRate || 4.0) +
        (folMat?.avgRate || 3.0) +
        (patMat?.avgRate || patMat?.ratePerPiece || 0.45) +
        2.5; // Labour

      const effectiveEstCost = Number(estCost) > 0 ? Number(estCost) : Math.round(calculatedEstCost * 1000) / 1000;

      const payload = {
        name: name.trim(),
        nameHindi: nameHindi.trim(),
        size,
        category,
        productCode: productCode.trim() || `SB-${Date.now().toString().slice(-4)}`,
        sellingUnit: sellingUnit.trim() || 'PCS',
        isActive,
        currentStock: Number(currentStock) || 0,
        minStockAlert: Number(minStockAlert) || 0,
        salePrice: Number(salePrice) || 0,
        estCost: effectiveEstCost,
        hsnCode: hsnCode.trim(),
        bottomMaterialId,
        bottomQty: 1,
        foldingMaterialId,
        foldingQty: 1,
        pattiMaterialId,
        pattiQty: 1,
      };

      const targetProdId = editingProduct?.id || productSaveRequestId.current;
      const existingBOM = boms.find((b) => b.productId === targetProdId && (b as any).isActive !== false);
      let bomPayload: any = null;

      // Product, opening ledger and recipe are saved by one atomic action.
      if (bottomMaterialId && foldingMaterialId && pattiMaterialId) {
        const bomItems = [
          {
            materialId: bottomMaterialId,
            materialName: botMat?.name || 'Box Bottom',
            unit: 'PCS' as const,
            quantityNeeded: 1,
            unitCost: botMat?.avgRate || 4.0,
            role: 'BOTTOM' as const,
          },
          {
            materialId: foldingMaterialId,
            materialName: folMat?.name || 'Folding',
            unit: 'PCS' as const,
            quantityNeeded: 1,
            unitCost: folMat?.avgRate || 3.0,
            role: 'FOLDING' as const,
          },
          {
            materialId: pattiMaterialId,
            materialName: patMat?.name || 'Patti',
            unit: 'PCS' as const,
            quantityNeeded: 1,
            unitCost: patMat?.avgRate || patMat?.ratePerPiece || 0.45,
            role: 'PATTI' as const,
          },
        ];

        bomPayload = {
          boxName: name.trim(),
          productId: targetProdId,
          batchBaseQty: 1,
          items: bomItems,
          labourCostPerUnit: 2.5,
          printingCostPerUnit: 1.0,
          estimatedCostPerUnit: effectiveEstCost,
          bottomItem: {
            materialId: bottomMaterialId,
            materialName: botMat?.name || 'Box Bottom',
            quantity: 1,
          },
          foldingItem: {
            materialId: foldingMaterialId,
            materialName: folMat?.name || 'Folding',
            quantity: 1,
          },
          pattiItem: {
            materialId: pattiMaterialId,
            materialName: patMat?.name || 'Patti',
            quantity: 1,
          },
        };
      }

      await saveProductWithBOM(payload, bomPayload, {
        ...(editingProduct ? { productId: editingProduct.id } : {}),
        ...(existingBOM ? { bomId: existingBOM.id } : {}),
        requestId: productSaveRequestId.current,
      });
      productSaveRequestId.current = '';
      setShowAddModal(false);
      resetForm();
    } catch (err: any) {
      alert(err?.message || 'Product and recipe could not be saved. No records were changed.');
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductForAdjust || newStockVal === '') return;

    setSubmitting(true);
    try {
      await adjustProductStock(
        selectedProductForAdjust.id,
        Number(newStockVal),
        adjustReason.trim()
      );
      setShowAdjustModal(false);
      setSelectedProductForAdjust(null);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Filter products
  const filteredProducts = products.filter((p) => {
    const q = search.toLowerCase();
    const matchSearch =
      p.name.toLowerCase().includes(q) ||
      (p.nameHindi && p.nameHindi.toLowerCase().includes(q)) ||
      p.size.toLowerCase().includes(q);
    const matchSize = selectedSize === 'ALL' || p.size === selectedSize;
    return matchSearch && matchSize;
  });

  const totalBoxes = products.reduce((sum, p) => sum + (p.currentStock || 0), 0);
  const totalValuation = products.reduce(
    (sum, p) => sum + (p.currentStock || 0) * (p.salePrice || 0),
    0
  );

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <PackageCheck className="w-6 h-6 text-emerald-800" />
            <span>Ready Sweet Box Stock / तैयार डिब्बा स्टॉक</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            गोदाम में उपलब्ध तैयार मिठाई डिब्बों की संख्या, विक्रय मूल्य और भौतिक स्टॉक मिलान
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add Sweet Box / नया डिब्बा मॉडल</span>
        </button>
      </div>

      {/* Metric Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Ready Stock</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">
            {formatIndianNumber(totalBoxes)} <span className="text-xs text-slate-500">Pcs</span>
          </div>
          <div className="text-[10px] text-slate-400">गोदाम में तैयार डिब्बे</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Sale Valuation</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">
            {formatINR(totalValuation)}
          </div>
          <div className="text-[10px] text-emerald-700">बिक्री मूल्य पर कुल मूल्य</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Box Designs</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{products.length}</div>
          <div className="text-[10px] text-slate-400">विभिन्न साइज व मॉडल</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Buffer Alerts</div>
          <div className="text-lg font-black text-rose-700 mt-0.5">
            {products.filter((p) => p.currentStock <= p.minStockAlert).length}
          </div>
          <div className="text-[10px] text-rose-700">स्टॉक समाप्त होने वाला है</div>
        </div>
      </div>

      {/* Filter by search & size */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search box name, 500g, 1kg, Kaju Katli / डिब्बे का नाम खोजें..."
            className="w-full pl-11 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {['ALL', '250g', '500g', '1kg', '2kg'].map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setSelectedSize(sz)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                selectedSize === sz
                  ? 'bg-emerald-800 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {sz === 'ALL' ? 'All Sizes' : sz}
            </button>
          ))}
        </div>
      </div>

      {/* Product Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredProducts.map((p) => {
          const isLow = p.currentStock <= p.minStockAlert;

          return (
            <div
              key={p.id}
              className={`bg-white rounded-3xl p-5 border transition-all shadow-xs flex flex-col justify-between ${
                isLow ? 'border-rose-300 ring-1 ring-rose-200' : 'border-slate-200/80 hover:border-emerald-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-900 border border-emerald-200">
                      {p.size}
                    </span>
                    {p.productCode && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-100 text-slate-800 border border-slate-200">
                        {p.productCode}
                      </span>
                    )}
                    {p.isActive === false ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">
                        Inactive
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                        Active
                      </span>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isLow
                        ? 'bg-rose-100 text-rose-900 border border-rose-300'
                        : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                    }`}
                  >
                    {isLow ? <AlertTriangle className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                    <span>{p.currentStock < 0 ? 'Negative Stock' : isLow ? 'Low Stock' : 'In Stock'}</span>
                  </span>
                </div>

                <h3 className="font-extrabold text-base text-slate-900 mt-2.5 leading-snug">
                  {p.name}
                </h3>
                {p.nameHindi && (
                  <p className="text-xs text-slate-500 font-medium mt-0.5">{p.nameHindi}</p>
                )}

                {/* 3-Piece Recipe Components Preview */}
                {(p.bottomMaterialId || p.foldingMaterialId || p.pattiMaterialId) && (
                  <div className="mt-2.5 p-2 rounded-xl bg-slate-50 border border-slate-100 text-[10px] space-y-0.5">
                    <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                      3-Piece BOM Recipe:
                    </div>
                    <div className="flex flex-wrap gap-1 text-slate-600 font-medium">
                      {p.bottomMaterialId && (
                        <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          📦 {inventoryItems.find((m) => m.id === p.bottomMaterialId)?.name || 'Bottom'}
                        </span>
                      )}
                      {p.foldingMaterialId && (
                        <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          📐 {inventoryItems.find((m) => m.id === p.foldingMaterialId)?.name || 'Folding'}
                        </span>
                      )}
                      {p.pattiMaterialId && (
                        <span className="bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          🏷️ {inventoryItems.find((m) => m.id === p.pattiMaterialId)?.name || 'Patti'}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Stock & Rate block */}
                <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Ready Stock
                    </span>
                    <span className={`text-base font-extrabold ${isLow ? 'text-rose-700' : 'text-slate-900'}`}>
                      {formatIndianNumber(p.currentStock)} Pcs
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Min Alert
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      {p.minStockAlert} Pcs
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Sale Price
                    </span>
                    <span className="text-sm font-extrabold text-emerald-800">
                      {formatINR(p.salePrice)}/pc
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-slate-500 uppercase font-bold block">
                      Est. Cost
                    </span>
                    <span className="text-xs font-bold text-slate-600">
                      {formatINR(p.estCost)}/pc
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
                <Button variant="outline" size="sm" className="text-xs" onClick={() => setHistoryItemId(p.id)}><History />View Stock History</Button>
                <button
                  type="button"
                  onClick={() => handleOpenAdjust(p)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Adjust Stock</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(p)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                    title="Edit"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Archive sweet box "${p.name}"? Historical transactions and stock ledger entries will be preserved.`)) {
                        void deleteProduct(p.id).catch((error) => alert(error?.message || 'Product could not be archived.'));
                      }
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    title="Archive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Product Modal */}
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
                  {editingProduct ? 'Edit Sweet Box Model' : 'New Sweet Box Model'}
                </h3>
                <p className="text-xs text-slate-500">मिठाई डिब्बा मॉडल व विक्रय मूल्य दर्ज करें</p>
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
                  Sweet Box Name (English) *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kaju Katli Diamond Box 500g"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Box Name in Hindi (हिंदी नाम)
                </label>
                <input
                  type="text"
                  value={nameHindi}
                  onChange={(e) => setNameHindi(e.target.value)}
                  placeholder="उदा. काजू कतली डायमंड बॉक्स (500 ग्राम)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Size, Category & Product Code */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Size / वजन क्षमता *
                  </label>
                  <select
                    value={size}
                    onChange={(e) => applyPresetForSize(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="2 KG">2 KG Sweet Box</option>
                    <option value="1 KG">1 KG Sweet Box</option>
                    <option value="1/2 KG">1/2 KG Sweet Box</option>
                    <option value="1/4 KG">1/4 KG Sweet Box</option>
                    <option value="500g">500g Mithai</option>
                    <option value="250g">250g Quarter</option>
                    <option value="100g">100g Sample</option>
                    <option value="Custom">Custom / Designer</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Product Code / SKU
                  </label>
                  <input
                    type="text"
                    value={productCode}
                    onChange={(e) => setProductCode(e.target.value)}
                    placeholder="e.g. SB-2KG"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Selling Unit
                  </label>
                  <select
                    value={sellingUnit}
                    onChange={(e) => setSellingUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="PCS">PCS (पीस)</option>
                    <option value="PACKET">PACKET (पैकेट)</option>
                    <option value="BUNDLE">BUNDLE (बंडल)</option>
                    <option value="BOX">BOX (डिब्बा)</option>
                  </select>
                </div>
              </div>

              {/* Dynamic 3-Piece Material Recipe Mapping */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-extrabold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-700" />
                    <span>Dynamic 3-Piece BOM Recipe (लागत सामग्री फॉर्मूला)</span>
                  </div>
                  <span className="text-[10px] text-slate-500 font-bold">1 Pc Each</span>
                </div>

                {/* 1. Bottom */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    1. Required Box Bottom Material (पेंदा) *
                  </label>
                  <select
                    required
                    value={bottomMaterialId}
                    onChange={(e) => setBottomMaterialId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="" disabled>-- Select Bottom Material --</option>
                    {bottomOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (Stock: {m.currentStock} {m.unit} • ₹{m.avgRate}/pc)
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Folding */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    2. Required Inner Folding Material (फोल्डिंग) *
                  </label>
                  <select
                    required
                    value={foldingMaterialId}
                    onChange={(e) => setFoldingMaterialId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="" disabled>-- Select Folding Material --</option>
                    {foldingOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.name.includes('1 KG') ? '• [SHARED: 2KG & 1KG]' : ''} (Stock: {m.currentStock} {m.unit} • ₹{m.avgRate}/pc)
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-purple-700 mt-1 font-semibold">
                    नोट: '1 KG Folding' 2 KG और 1 KG दोनों डिब्बों के लिए साझा (Shared) इन्वेंट्री है।
                  </p>
                </div>

                {/* 3. Patti Category */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                    3. Required Patti Category (पट्टी) *
                  </label>
                  <select
                    required
                    value={pattiMaterialId}
                    onChange={(e) => setPattiMaterialId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="" disabled>-- Select Patti Category --</option>
                    {pattiOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.piecesPerKg || 400} pcs/kg • ₹{(m.ratePerPiece || m.avgRate || 0.45).toFixed(3)}/pc)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category & Active Switch */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Box Category / श्रेणी
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Product['category'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    {Object.entries(BOX_CATEGORIES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-4 flex items-center gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-500"
                    />
                    <span>Active Status (सक्रिय डिब्बा मॉडल)</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Sale Price per Piece (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Est. Production Cost (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={estCost}
                    onChange={(e) => setEstCost(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Auto-calculated from BOM"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Current Stock (Pcs) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    disabled={Boolean(editingProduct)}
                    title={editingProduct ? 'Use Adjust Stock to change quantity with a ledger entry.' : 'Opening stock'}
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Min Stock Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    HSN Code
                  </label>
                  <input
                    type="text"
                    value={hsnCode}
                    onChange={(e) => setHsnCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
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
                  {submitting ? 'Saving...' : 'Save Box Model / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Stock Adjustment Modal */}
      {showAdjustModal && selectedProductForAdjust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAdjustModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <h3 className="font-extrabold text-base text-slate-900 mb-1">
              Adjust Ready Box Stock
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {selectedProductForAdjust.name} ({selectedProductForAdjust.size})
            </p>

            <form onSubmit={handleConfirmAdjust} className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs flex justify-between">
                <span>Current Recorded Stock:</span>
                <span className="font-extrabold text-slate-900">
                  {selectedProductForAdjust.currentStock} Pcs
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Actual Physical Stock Count (वास्तविक स्टॉक) *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={newStockVal}
                  onChange={(e) =>
                    setNewStockVal(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Audit Reason / कारण
                </label>
                <select
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                >
                  <option value="Physical Stock Audit / स्टॉक मिलान">Physical Stock Audit / स्टॉक मिलान</option>
                  <option value="Damage during bundling / बंडलिंग में टूट-फूट">Damage during bundling / बंडलिंग में टूट-फूट</option>
                  <option value="Sample given to customer / ग्राहक को सैंपल दिया">Sample given to customer / ग्राहक को सैंपल दिया</option>
                  <option value="Discovered extra count / गिनती में अतिरिक्त मिला">Discovered extra count / गिनती में अतिरिक्त मिला</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdjustModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Updating...' : 'Confirm Update / अपडेट करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {historyItemId !== null && <StockHistory initialItemId={historyItemId} itemKind="BOX" onClose={() => setHistoryItemId(null)} />}
    </div>
  );
};
