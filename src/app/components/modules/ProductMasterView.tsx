// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { useState, useMemo } from 'react';
import { useData } from '../../context/DataContext';
import { StockHistory } from '../StockHistory';
import { Button } from '@/components/ui/button';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { Material, Product, MaterialCategory, UnitType } from '../../types';
import { isReadyMadeProduct } from '../../utils/productSourcing';
import {
  getMasterItemReferenceImpact,
  type MasterItemType,
} from '../../utils/masterItemConversion';
import {
  Package,
  History,
  Boxes,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Layers,
  Tag,
  Download,
  Printer,
  SlidersHorizontal,
  FolderTree,
  DollarSign,
  ArrowUpDown,
  Filter,
} from 'lucide-react';

export const ProductMasterView: React.FC = () => {
  const {
    materials,
    products,
    purchases,
    boms,
    productionBatches,
    sales,
    stockLedger,
    addMaterial,
    updateMaterial,
    addProduct,
    updateProduct,
    convertMasterItemType,
    businessProfile,
  } = useData();

  const [activeTab, setActiveTab] = useState<'ALL' | 'RAW_MATERIAL' | 'READY_BOX' | 'LOW_STOCK' | 'INACTIVE'>('ALL');
  const [historyItem, setHistoryItem] = useState<{ id: string; kind: 'MATERIAL' | 'BOX' } | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedUnit, setSelectedUnit] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal States
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    id?: string;
    itemType: 'MATERIAL' | 'PRODUCT';
    name: string;
    nameHindi: string;
    category: string;
    size: string;
    unit: string;
    purchaseRate: number | '';
    sellingRate: number | '';
    minStockAlert: number | '';
    currentStock: number | '';
    isActive: boolean;
    hsnCode: string;
    notes: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [originalItemType, setOriginalItemType] = useState<MasterItemType | null>(null);
  const [typeChangeConfirmed, setTypeChangeConfirmed] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Unified items list
  interface UnifiedMasterItem {
    id: string;
    itemType: 'MATERIAL' | 'PRODUCT';
    name: string;
    nameHindi?: string;
    category: string;
    size?: string;
    unit: string;
    purchaseRate: number;
    sellingRate: number;
    currentStock: number;
    minStockAlert: number;
    isActive: boolean;
    hsnCode?: string;
    notes?: string;
    isPatti?: boolean;
    rawItem: Material | Product;
  }

  const allItems: UnifiedMasterItem[] = useMemo(() => {
    const matItems: UnifiedMasterItem[] = materials.map((m) => ({
      id: m.id,
      itemType: 'MATERIAL',
      name: m.name,
      nameHindi: m.nameHindi,
      category: m.category,
      unit: m.isPatti || m.category === 'PATTI' ? 'KG' : (m.unit || 'PCS'),
      purchaseRate: m.purchaseRate !== undefined ? m.purchaseRate : (m.avgRate || 0),
      sellingRate: m.sellingRate !== undefined ? m.sellingRate : 0,
      currentStock: m.currentStock || 0,
      minStockAlert: m.minStockAlert || 0,
      isActive: m.isActive !== false, // default true
      hsnCode: (m as any).hsnCode || '',
      size: (m as any).size || '',
      notes: (m as any).notes || '',
      isPatti: m.isPatti || m.category === 'PATTI',
      rawItem: m,
    }));

    const prodItems: UnifiedMasterItem[] = products.map((p) => ({
      id: p.id,
      itemType: 'PRODUCT',
      name: p.name,
      nameHindi: p.nameHindi,
      category: p.category || 'SWEET_BOX',
      size: p.size,
      unit: p.sellingUnit || 'PCS',
      purchaseRate: (p as any).purchaseRate !== undefined ? (p as any).purchaseRate : (p.estCost || 0),
      sellingRate: p.salePrice || 0,
      currentStock: p.currentStock || 0,
      minStockAlert: p.minStockAlert || 0,
      isActive: (p as any).isActive !== false, // default true
      hsnCode: p.hsnCode || '4819',
      notes: (p as any).notes || '',
      rawItem: p,
    }));

    return [...matItems, ...prodItems];
  }, [materials, products]);

  // Filtered items
  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      // Tab filter
      if (activeTab === 'RAW_MATERIAL' && item.itemType !== 'MATERIAL') return false;
      if (activeTab === 'READY_BOX' && item.itemType !== 'PRODUCT') return false;
      if (activeTab === 'LOW_STOCK' && item.currentStock > item.minStockAlert) return false;
      if (activeTab === 'INACTIVE' && item.isActive) return false;

      // Category filter
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;

      // Unit filter
      if (selectedUnit !== 'ALL' && item.unit !== selectedUnit) return false;

      // Status filter
      if (statusFilter === 'ACTIVE' && !item.isActive) return false;
      if (statusFilter === 'INACTIVE' && item.isActive) return false;

      // Search
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesHindi = item.nameHindi && item.nameHindi.toLowerCase().includes(q);
        const matchesCategory = item.category.toLowerCase().includes(q);
        const matchesSize = item.size && item.size.toLowerCase().includes(q);
        if (!matchesName && !matchesHindi && !matchesCategory && !matchesSize) {
          return false;
        }
      }

      return true;
    });
  }, [allItems, activeTab, selectedCategory, selectedUnit, statusFilter, search]);

  // Summary counts
  const totalRawCount = allItems.filter((i) => i.itemType === 'MATERIAL').length;
  const totalBoxCount = allItems.filter((i) => i.itemType === 'PRODUCT').length;
  const totalLowStock = allItems.filter((i) => i.currentStock <= i.minStockAlert).length;
  const totalActive = allItems.filter((i) => i.isActive).length;

  const handleOpenAdd = (type: MasterItemType = 'MATERIAL') => {
    setOriginalItemType(null);
    setTypeChangeConfirmed(false);
    setSaveError('');
    setEditingItem({
      itemType: type,
      name: '',
      nameHindi: '',
      category: type === 'MATERIAL' ? 'BOTTOM' : 'SWEET_BOX',
      size: '',
      unit: type === 'MATERIAL' ? 'PCS' : 'PCS',
      purchaseRate: '',
      sellingRate: '',
      minStockAlert: 100,
      currentStock: 0,
      isActive: true,
      hsnCode: '4819',
      notes: '',
    });
    setShowModal(true);
  };

  const handleOpenEdit = (item: UnifiedMasterItem) => {
    setOriginalItemType(item.itemType);
    setTypeChangeConfirmed(false);
    setSaveError('');
    setEditingItem({
      id: item.id,
      itemType: item.itemType,
      name: item.name,
      nameHindi: item.nameHindi || '',
      category: item.category,
      size: item.size || '',
      unit: item.unit,
      purchaseRate: item.purchaseRate || '',
      sellingRate: item.sellingRate || '',
      minStockAlert: item.minStockAlert,
      currentStock: item.currentStock,
      isActive: item.isActive,
      hsnCode: item.hsnCode || '4819',
      notes: item.notes || '',
    });
    setShowModal(true);
  };

  const isTypeChange = Boolean(
    editingItem?.id && originalItemType && editingItem.itemType !== originalItemType
  );

  const conversionImpact = useMemo(() => {
    if (!editingItem?.id || !isTypeChange) return null;
    return getMasterItemReferenceImpact(editingItem.id, {
      purchases,
      boms,
      products,
      productionBatches,
      sales,
      stockLedger,
    });
  }, [editingItem?.id, isTypeChange, purchases, boms, products, productionBatches, sales, stockLedger]);

  const handleItemTypeChange = (targetType: MasterItemType) => {
    if (!editingItem || editingItem.itemType === targetType) return;
    const materialCategories = ['BOTTOM', 'FOLDING', 'PATTI', 'BOARD', 'PAPER', 'GLUE', 'FILM', 'FOIL', 'RIBBON', 'ACCESSORIES', 'SWEET_BOX', 'OTHER'];
    const productCategories = ['SWEET_BOX', 'KAJU_KATLI', 'MITHAI_MIX', 'LADOO', 'DRY_FRUIT', 'WEDDING_GIFT', 'FANCY_RIGID', 'WINDOW_BOX', 'OTHER'];
    const allowed = targetType === 'MATERIAL' ? materialCategories : productCategories;
    setEditingItem({
      ...editingItem,
      itemType: targetType,
      category: allowed.includes(editingItem.category)
        ? editingItem.category
        : (targetType === 'MATERIAL' ? 'OTHER' : 'SWEET_BOX'),
    });
    setTypeChangeConfirmed(false);
    setSaveError('');
  };

  const handleToggleStatus = async (item: UnifiedMasterItem) => {
    try {
      const newStatus = !item.isActive;
      if (item.itemType === 'MATERIAL') {
        await updateMaterial(item.id, { isActive: newStatus });
      } else {
        await updateProduct(item.id, { isActive: newStatus } as any);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.name.trim()) return;
    if (isTypeChange && !typeChangeConfirmed) {
      setSaveError('Please review the impact warning and confirm the item type change.');
      return;
    }

    setSaveError('');
    setSubmitting(true);
    try {
      const pRate = Number(editingItem.purchaseRate) || 0;
      const sRate = Number(editingItem.sellingRate) || 0;
      const minStock = Number(editingItem.minStockAlert) || 0;
      const curStock = Number(editingItem.currentStock) || 0;

      if (isTypeChange && editingItem.id) {
        await convertMasterItemType(editingItem.id, editingItem.itemType, {
          name: editingItem.name,
          nameHindi: editingItem.nameHindi,
          category: editingItem.category,
          size: editingItem.size,
          unit: editingItem.unit,
          purchaseRate: pRate,
          sellingRate: sRate,
          minStockAlert: minStock,
          isActive: editingItem.isActive,
          hsnCode: editingItem.hsnCode,
          notes: editingItem.notes,
        });
      } else if (editingItem.itemType === 'MATERIAL') {
        const isPatti = editingItem.category === 'PATTI' || editingItem.unit === 'KG';
        if (editingItem.id) {
          await updateMaterial(editingItem.id, {
            name: editingItem.name.trim(),
            nameHindi: editingItem.nameHindi.trim(),
            category: editingItem.category as MaterialCategory,
            size: editingItem.size.trim(),
            unit: editingItem.unit as UnitType,
            hsnCode: editingItem.hsnCode.trim(),
            notes: editingItem.notes,
            purchaseRate: pRate,
            sellingRate: sRate,
            avgRate: pRate > 0 ? pRate : undefined,
            minStockAlert: minStock,
            isActive: editingItem.isActive,
            isPatti,
          });
        } else {
          await addMaterial({
            name: editingItem.name.trim(),
            nameHindi: editingItem.nameHindi.trim(),
            category: editingItem.category as MaterialCategory,
            size: editingItem.size.trim(),
            unit: editingItem.unit as UnitType,
            hsnCode: editingItem.hsnCode.trim(),
            notes: editingItem.notes,
            currentStock: curStock,
            minStockAlert: minStock,
            avgRate: pRate,
            purchaseRate: pRate,
            sellingRate: sRate,
            isActive: editingItem.isActive,
            isPatti,
          } as any);
        }
      } else {
        // Sweet Box Product
        if (editingItem.id) {
          await updateProduct(editingItem.id, {
            name: editingItem.name.trim(),
            nameHindi: editingItem.nameHindi.trim(),
            size: editingItem.size.trim() || 'Standard',
            category: editingItem.category,
            salePrice: sRate,
            estCost: pRate,
            purchaseRate: pRate,
            sellingUnit: editingItem.unit,
            minStockAlert: minStock,
            isActive: editingItem.isActive,
            hsnCode: editingItem.hsnCode.trim() || '4819',
          } as any);
        } else {
          await addProduct({
            name: editingItem.name.trim(),
            nameHindi: editingItem.nameHindi.trim(),
            size: editingItem.size.trim() || 'Standard',
            category: editingItem.category,
            currentStock: curStock,
            salePrice: sRate,
            estCost: pRate,
            purchaseRate: pRate,
            sellingUnit: editingItem.unit,
            minStockAlert: minStock,
            isActive: editingItem.isActive,
            hsnCode: editingItem.hsnCode.trim() || '4819',
          } as any);
        }
      }

      setShowModal(false);
      setEditingItem(null);
      setOriginalItemType(null);
      setTypeChangeConfirmed(false);
    } catch (err: any) {
      console.error(err);
      setSaveError(err?.message || 'Could not save the master item. No changes were applied.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Type',
      'Item Name',
      'Hindi Name',
      'Category',
      'Size/Spec',
      'Unit',
      'Purchase Rate (₹)',
      'Selling Rate (₹)',
      'In Stock',
      'Min Stock Alert',
      'Status',
    ];

    const rows = filteredItems.map((i) => [
      i.itemType === 'MATERIAL' ? 'Raw Material' : 'Ready Box',
      `"${i.name.replace(/"/g, '""')}"`,
      `"${(i.nameHindi || '').replace(/"/g, '""')}"`,
      i.category,
      `"${i.size || ''}"`,
      i.unit,
      i.purchaseRate,
      i.sellingRate,
      i.currentStock,
      i.minStockAlert,
      i.isActive ? 'Active' : 'Inactive',
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Karni_Product_Master_${getTodayDate()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-emerald-800" />
            <span>Product & Raw Material Master / उत्पाद व सामग्री मास्टर</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            सभी तैयार डिब्बे, पेंदा, इनर फोल्डिंग, पट्टी व कच्ची सामग्री की दरें, यूनिट और सक्रियता प्रबंधन
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2.5 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-800" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2.5 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-600" />
            <span>Print Catalog</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenAdd('MATERIAL')}
            className="px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Raw Material / कच्चा माल</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenAdd('PRODUCT')}
            className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>+ Add Sweet Box / तैयार डिब्बा</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Total Master Items
            </span>
            <span className="p-1.5 rounded-xl bg-slate-100 text-slate-700">
              <Boxes className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-slate-900 mt-1">
            {allItems.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totalActive} Active • {allItems.length - totalActive} Inactive
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Raw Materials (कच्चा माल)
            </span>
            <span className="p-1.5 rounded-xl bg-emerald-50 text-emerald-800">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-emerald-800 mt-1">
            {totalRawCount}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">
            पेंदा, फोल्डिंग, पट्टी, कागज़ व बोर्ड
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Ready Sweet Boxes
            </span>
            <span className="p-1.5 rounded-xl bg-indigo-50 text-indigo-800">
              <Package className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-indigo-900 mt-1">
            {totalBoxCount}
          </div>
          <div className="text-[11px] text-indigo-700 mt-0.5">
            5KG, 2KG, 1KG, 1/2KG, 1/4KG मॉडल
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-rose-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider">
              Low Stock Alerts
            </span>
            <span className="p-1.5 rounded-xl bg-rose-50 text-rose-800">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-rose-700 mt-1">
            {totalLowStock}
          </div>
          <div className="text-[11px] text-rose-600 mt-0.5">
            न्यूनतम अलर्ट सीमा से नीचे
          </div>
        </div>
      </div>

      {/* Tabs & Search Filter Header */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-100">
          {[
            { id: 'ALL', label: `All Items / सम्पूर्ण (${allItems.length})` },
            { id: 'RAW_MATERIAL', label: `Raw Materials (${totalRawCount})` },
            { id: 'READY_BOX', label: `Sweet Boxes (${totalBoxCount})` },
            { id: 'LOW_STOCK', label: `Low Stock Alerts (${totalLowStock})` },
            { id: 'INACTIVE', label: `Deactivated (${allItems.length - totalActive})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, size, category..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Categories / सभी श्रेणियां</option>
              <option value="BOTTOM">Bottom (पेंदा)</option>
              <option value="FOLDING">Inner Folding (फोल्डिंग)</option>
              <option value="PATTI">Patti (पट्टी)</option>
              <option value="SWEET_BOX">Finished Sweet Box (तैयार डिब्बा)</option>
              <option value="PAPER">Paper / Board (कागज़ / बोर्ड)</option>
              <option value="GLUE">Glue / Adhesive (गोंद / फेविकोल)</option>
              <option value="FILM">Lamination Film (लेमिनेशन फिल्म)</option>
              <option value="FOIL">Hot Stamping Foil (फॉइल)</option>
              <option value="RIBBON">Ribbon / Accessories (फीता)</option>
              <option value="OTHER">Other / अन्य</option>
            </select>
          </div>

          <div>
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Units / सभी इकाइयाँ</option>
              <option value="PCS">PCS (थान / पीस)</option>
              <option value="KG">KG (किलोग्राम)</option>
              <option value="BUNDLE">BUNDLE (बंडल / गट्ठा)</option>
              <option value="METER">METER (मीटर)</option>
              <option value="ROLL">ROLL (रोल)</option>
              <option value="SHEET">SHEET (शीट)</option>
              <option value="PACKET">PACKET (पैकेट)</option>
              <option value="BOX">BOX (डिब्बा)</option>
              <option value="DOZEN">DOZEN (दर्जन)</option>
            </select>
          </div>

          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">All Status / सभी स्थिति</option>
              <option value="ACTIVE">Active Only (सक्रिय केवल)</option>
              <option value="INACTIVE">Deactivated Only (निष्क्रिय केवल)</option>
            </select>
          </div>
        </div>

        {/* Master Catalog Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-100/80 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="p-3">Item / Product Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">Category</th>
                <th className="p-3">Unit</th>
                <th className="p-3 text-right">Purchase Rate</th>
                <th className="p-3 text-right">Selling Rate</th>
                <th className="p-3 text-right">Current Stock</th>
                <th className="p-3 text-right">Alert Min</th>
                <th className="p-3 text-center">Status</th>
                <th className="p-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    No products or raw materials found matching the current filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isLow = item.currentStock <= item.minStockAlert;
                  return (
                    <tr
                      key={`${item.itemType}_${item.id}`}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        !item.isActive ? 'bg-slate-50/60 opacity-60' : ''
                      }`}
                    >
                      <td className="p-3">
                        <div className="font-extrabold text-slate-900 text-xs sm:text-sm">
                          {item.name}
                        </div>
                        {item.nameHindi && (
                          <div className="text-[11px] text-emerald-800 font-semibold">
                            {item.nameHindi}
                          </div>
                        )}
                        {item.size && (
                          <div className="text-[10px] text-slate-500 font-medium">
                            Size: {item.size}
                          </div>
                        )}
                      </td>

                      <td className="p-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            item.itemType === 'MATERIAL'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-indigo-100 text-indigo-900'
                          }`}
                        >
                          {item.itemType === 'MATERIAL' ? 'Raw Material' : isReadyMadeProduct(item.rawItem as Product) ? 'Ready-made / Purchased' : 'Manufactured Box'}
                        </span>
                      </td>

                      <td className="p-3">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[10px]">
                          {item.category}
                        </span>
                      </td>

                      <td className="p-3 font-bold text-slate-800 font-mono">
                        {item.unit}
                      </td>

                      <td className="p-3 text-right font-bold text-slate-900">
                        {item.purchaseRate > 0 ? `₹${item.purchaseRate}` : '—'}
                      </td>

                      <td className="p-3 text-right font-black text-emerald-800">
                        {item.sellingRate > 0 ? `₹${item.sellingRate}` : '—'}
                      </td>

                      <td className="p-3 text-right">
                        <div className={`font-black ${item.currentStock < 0 ? 'text-rose-700' : 'text-slate-900'}`}>
                          {formatIndianNumber(item.currentStock)} {item.unit}
                        </div>
                        {isLow && (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-rose-600 bg-rose-50 px-1 rounded">
                            <AlertTriangle className="w-2.5 h-2.5" /> {item.currentStock < 0 ? 'Negative Stock' : 'Low'}
                          </span>
                        )}
                      </td>

                      <td className="p-3 text-right font-medium text-slate-500">
                        {item.minStockAlert > 0 ? `${formatIndianNumber(item.minStockAlert)}` : '—'}
                      </td>

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                            item.isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                          }`}
                          title="Click to toggle Active / Inactive"
                        >
                          {item.isActive ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Active</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3 h-3" />
                              <span>Inactive</span>
                            </>
                          )}
                        </button>
                      </td>

                      <td className="p-3 text-center">
                        <Button variant="outline" size="sm" className="mb-1 text-xs" onClick={() => setHistoryItem({ id: item.id, kind: item.itemType === 'MATERIAL' ? 'MATERIAL' : 'BOX' })}><History />View Stock History</Button>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 text-emerald-800" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Master Item Modal */}
      {showModal && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-xl w-full shadow-2xl p-5 sm:p-6 z-10 max-h-[92vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base sm:text-lg text-slate-900 flex items-center gap-2">
                  <Package className="w-5 h-5 text-emerald-800" />
                  <span>
                    {editingItem.id ? 'Edit Master Item / विवरण बदलें' : 'Add New Master Item / नया आइटम जोड़ें'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500">
                  कच्चा माल या तैयार मिठाई के डिब्बे का मास्टर रिकॉर्ड दर्ज करें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4 pt-3 overflow-y-auto flex-1 pr-1">
              {/* Required for both new and existing masters. */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Item Master Type / आइटम का प्रकार *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="group" aria-label="Item Master Type">
                  <button
                    type="button"
                    aria-pressed={editingItem.itemType === 'MATERIAL'}
                    onClick={() => handleItemTypeChange('MATERIAL')}
                    className={`p-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      editingItem.itemType === 'MATERIAL'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    <span>Raw Material (कच्चा माल)</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={editingItem.itemType === 'PRODUCT'}
                    onClick={() => handleItemTypeChange('PRODUCT')}
                    className={`p-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      editingItem.itemType === 'PRODUCT'
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-xs'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Package className="w-4 h-4 shrink-0" />
                    <span>Ready Sweet Box (तैयार डिब्बा)</span>
                  </button>
                </div>
              </div>

              {/* Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Item Name (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingItem.name}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    placeholder="e.g. 1 KG Box Bottom / 2 KG Patti"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Item Name (Hindi / स्थानीय नाम)
                  </label>
                  <input
                    type="text"
                    value={editingItem.nameHindi}
                    onChange={(e) => setEditingItem({ ...editingItem, nameHindi: e.target.value })}
                    placeholder="e.g. 1 किलो पेंदा / 2 किलो पट्टी"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Category, Unit & Size */}
              <div className={`grid grid-cols-1 ${editingItem.itemType === 'PRODUCT' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Category *
                  </label>
                  <select
                    value={editingItem.category}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    {(editingItem.itemType === 'MATERIAL'
                      ? [
                          ['BOTTOM', 'Bottom (पेंदा)'],
                          ['FOLDING', 'Inner Folding (फोल्डिंग)'],
                          ['PATTI', 'Patti (पट्टी)'],
                          ['BOARD', 'Board (बोर्ड)'],
                          ['PAPER', 'Paper (कागज़)'],
                          ['GLUE', 'Glue / Adhesive (गोंद)'],
                          ['FILM', 'Lamination Film (फिल्म)'],
                          ['FOIL', 'Stamping Foil (फॉइल)'],
                          ['RIBBON', 'Ribbon (फीता)'],
                          ['ACCESSORIES', 'Accessories (सामग्री)'],
                          ['SWEET_BOX', 'Sweet Box Packaging (डिब्बा सामग्री)'],
                          ['OTHER', 'Other (अन्य)'],
                        ]
                      : [
                          ['SWEET_BOX', 'Sweet Box (तैयार डिब्बा)'],
                          ['KAJU_KATLI', 'Kaju Katli Box'],
                          ['MITHAI_MIX', 'Mithai Mix Box'],
                          ['LADOO', 'Ladoo Box'],
                          ['DRY_FRUIT', 'Dry Fruit Box'],
                          ['WEDDING_GIFT', 'Wedding Gift Box'],
                          ['FANCY_RIGID', 'Fancy Rigid Box'],
                          ['WINDOW_BOX', 'Window Box'],
                          ['OTHER', 'Other (अन्य)'],
                        ]
                    ).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Unit (इकाई) *
                  </label>
                  <select
                    value={editingItem.unit}
                    onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="PCS">PCS (थान / पीस)</option>
                    <option value="KG">KG (किलोग्राम)</option>
                    <option value="BUNDLE">BUNDLE (बंडल / गट्ठा)</option>
                    <option value="METER">METER (मीटर)</option>
                    <option value="ROLL">ROLL (रोल)</option>
                    <option value="SHEET">SHEET (शीट)</option>
                    <option value="PACKET">PACKET (पैकेट)</option>
                    <option value="BOX">BOX (डिब्बा)</option>
                    <option value="DOZEN">DOZEN (दर्जन)</option>
                  </select>
                </div>

                {editingItem.itemType === 'PRODUCT' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Size / Model (साइज) *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingItem.size}
                      onChange={(e) => setEditingItem({ ...editingItem, size: e.target.value })}
                      placeholder="e.g. 1 KG / 500g"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                )}
              </div>

              {/* Purchase Rate & Selling Rate */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Purchase Rate / Cost (खरीद दर ₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editingItem.purchaseRate}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        purchaseRate: e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    placeholder="Rate per unit in ₹"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Selling Rate / Sale Price (बिक्री दर ₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={editingItem.sellingRate}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        sellingRate: e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    placeholder="Selling price per unit in ₹"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-emerald-800"
                  />
                </div>
              </div>

              {/* Stock Alerts & Opening Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Min Stock Alert (न्यूनतम अलर्ट सीमा)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editingItem.minStockAlert}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        minStockAlert: e.target.value === '' ? '' : Number(e.target.value),
                      })
                    }
                    placeholder="e.g. 100"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>

                {!editingItem.id ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Opening Stock (शुरुआती स्टॉक)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editingItem.currentStock}
                      onChange={(e) =>
                        setEditingItem({
                          ...editingItem,
                          currentStock: e.target.value === '' ? '' : Number(e.target.value),
                        })
                      }
                      placeholder="e.g. 500"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Current Stock (वर्तमान स्टॉक)
                    </label>
                    <div className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-black text-slate-800">
                      {formatIndianNumber(Number(editingItem.currentStock))} {editingItem.unit}
                    </div>
                  </div>
                )}
              </div>

              {/* Active Toggle & HSN Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    HSN Code (जीएसटी एचएसएन)
                  </label>
                  <input
                    type="text"
                    value={editingItem.hsnCode}
                    onChange={(e) => setEditingItem({ ...editingItem, hsnCode: e.target.value })}
                    placeholder="4819"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold"
                  />
                </div>

                <div className="pt-3 sm:pt-4">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingItem.isActive}
                      onChange={(e) => setEditingItem({ ...editingItem, isActive: e.target.checked })}
                      className="w-5 h-5 rounded-md text-emerald-700 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                    />
                    <div>
                      <span className="text-xs font-bold text-slate-900 block">
                        Active Master Record (सक्रिय आइटम)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        खरीद व बिक्री फॉर्म में तुरंत चयन के लिए उपलब्ध
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {isTypeChange && conversionImpact && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3" role="alert">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-black text-amber-950">Confirm item type change / प्रकार बदलने की पुष्टि करें</h4>
                      <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                        This moves the same master ID from {originalItemType === 'MATERIAL' ? 'Raw Material' : 'Ready Sweet Box'} to {editingItem.itemType === 'MATERIAL' ? 'Raw Material' : 'Ready Sweet Box'}. Current stock ({formatIndianNumber(Number(editingItem.currentStock))} {editingItem.unit}) stays unchanged and no new stock entry is created.
                      </p>
                    </div>
                  </div>

                  {conversionImpact.totalReferences > 0 ? (
                    <div className="rounded-xl bg-white/70 border border-amber-200 p-3">
                      <div className="text-[11px] font-black text-amber-950 uppercase tracking-wide">Existing references preserved</div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 mt-2 text-[11px] font-semibold text-amber-900">
                        <span>Purchase bills: {conversionImpact.purchases}</span>
                        <span>BOM recipes: {conversionImpact.bomRecipes}</span>
                        <span>Product links: {conversionImpact.productComponentLinks}</span>
                        <span>Production batches: {conversionImpact.productionBatches}</span>
                        <span>Sales bills: {conversionImpact.sales}</span>
                        <span>Stock ledger entries: {conversionImpact.stockLedgerEntries}</span>
                      </div>
                      <p className="text-[11px] text-amber-900 mt-2 leading-relaxed">
                        These records keep the same item ID and are not deleted, moved, duplicated, or recalculated. Only future purchase, sales, stock and production selection lists follow the new type.
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] font-semibold text-amber-900">No linked transactions or recipes were found. Stock and master details will still be preserved.</p>
                  )}

                  <label className="flex items-start gap-2.5 cursor-pointer rounded-xl bg-white/70 border border-amber-200 p-3">
                    <input
                      type="checkbox"
                      checked={typeChangeConfirmed}
                      onChange={(e) => setTypeChangeConfirmed(e.target.checked)}
                      className="w-5 h-5 mt-0.5 shrink-0 rounded border-amber-400 text-amber-700 focus:ring-amber-500"
                    />
                    <span className="text-xs font-bold text-amber-950 leading-relaxed">
                      I understand the impact and confirm this type change. / मैं प्रभाव समझता/समझती हूँ और यह बदलाव करना चाहता/चाहती हूँ।
                    </span>
                  </label>
                </div>
              )}

              {saveError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800" role="alert">
                  {saveError}
                </div>
              )}

              {/* Modal Footer */}
              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel / रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={submitting || (isTypeChange && !typeChangeConfirmed)}
                  className="flex-1 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? 'Saving Master...' : 'Save Master Record / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {historyItem && <StockHistory initialItemId={historyItem.id} itemKind={historyItem.kind} onClose={() => setHistoryItem(null)} />}
    </div>
  );
};
