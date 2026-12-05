// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import { compareEntryDesc } from '../../utils/entrySort';
import { calculatePurchaseTotals } from '../../utils/purchaseTotals';
import { isReadyMadeProduct } from '../../utils/productSourcing';
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { MaterialPicker } from '../purchase/MaterialPicker';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { Purchase, PurchaseItem, MaterialCategory, UnitType, PaymentMethod } from '../../types';
import {
  ShoppingCart,
  Plus,
  Search,
  Trash2,
  Calendar,
  FileText,
  CheckCircle,
  Clock,
  Layers,
  Eye,
  Printer,
  Edit2,
  X,
  Building2,
  CheckCircle2,
  Percent,
  PackagePlus,
  Sparkles,
  CreditCard,
  DollarSign,
  ArrowRight,
} from 'lucide-react';

export const RawMaterialPurchaseView: React.FC = () => {
  const {
    purchases,
    materials,
    products,
    suppliers,
    businessProfile,
    addMaterial,
    addPurchase,
    updatePurchaseBill,
    recordMultiItemPurchase,
    deletePurchase,
    recordSupplierPayment,
  } = useData();
  const purchasableItems = [...materials.filter((material) => material.isActive !== false), ...products.filter((product) => product.isActive !== false && isReadyMadeProduct(product))];
  const isReadyMadeItem = (id: string) => products.some((product) => product.id === id && isReadyMadeProduct(product));

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [purchaseMode, setPurchaseMode] = useState<'MULTI' | 'SINGLE'>('MULTI');
  const [submitting, setSubmitting] = useState(false);

  // View / Edit details modals
  const [viewingPurchase, setViewingPurchase] = useState<Purchase | null>(null);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);

  // Pay Bill Modal State
  const [payingPurchase, setPayingPurchase] = useState<Purchase | null>(null);
  const [payBillAmount, setPayBillAmount] = useState<number | ''>('');
  const [payBillDate, setPayBillDate] = useState(getTodayDate());
  const [payBillMode, setPayBillMode] = useState<PaymentMethod>('UPI');
  const [payBillRef, setPayBillRef] = useState('');
  const [payBillDiscount, setPayBillDiscount] = useState<number | ''>('');
  const [payBillNotes, setPayBillNotes] = useState('');
  const [payBillSubmitting, setPayBillSubmitting] = useState(false);

  const handleOpenPayBill = (p: Purchase, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const remaining = p.balanceDue !== undefined ? p.balanceDue : (p.finalPayable || p.totalAmount) - (p.amountPaid || 0);
    setPayingPurchase(p);
    setPayBillAmount(remaining > 0 ? remaining : '');
    setPayBillDate(getTodayDate());
    setPayBillMode('UPI');
    setPayBillRef('');
    setPayBillDiscount('');
    setPayBillNotes(`Payment for Bill #${p.billNo || 'BILL'}`);
  };

  const handlePayBillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingPurchase) return;
    const numAmount = Number(payBillAmount) || 0;
    const numDisc = Number(payBillDiscount) || 0;
    if (numAmount <= 0 && numDisc <= 0) return;

    const remaining = payingPurchase.balanceDue !== undefined 
      ? payingPurchase.balanceDue 
      : (payingPurchase.finalPayable || payingPurchase.totalAmount) - (payingPurchase.amountPaid || 0);

    if (numAmount + numDisc > remaining + 0.01) {
      alert(`भुगतान और छूट (₹${numAmount + numDisc}) बिल के शेष बकाया (₹${remaining}) से अधिक नहीं हो सकते!`);
      return;
    }

    let sId = payingPurchase.supplierId;
    if (!sId) {
      const matchSupp = suppliers.find((s) => payingPurchase.vendorName && payingPurchase.vendorName.toLowerCase().includes(s.name.toLowerCase()));
      sId = matchSupp?.id;
    }
    if (!sId && suppliers[0]) {
      sId = suppliers[0].id;
    }
    if (!sId) {
      alert('सप्लायर नहीं मिला / Supplier record not found');
      return;
    }

    setPayBillSubmitting(true);
    try {
      await recordSupplierPayment(sId, numAmount, payBillMode, {
        purchaseId: payingPurchase.id,
        settlementDiscount: numDisc,
        settlementReason: 'Bill settlement discount / बिल निपटान छूट',
        referenceNo: payBillRef.trim(),
        notes: payBillNotes.trim(),
        date: payBillDate,
      });
      setPayingPurchase(null);
    } catch (err) {
      console.error(err);
    } finally {
      setPayBillSubmitting(false);
    }
  };

  // Common Bill Header for Add Modal
  const [supplierId, setSupplierId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [billNo, setBillNo] = useState('');
  const [date, setDate] = useState(getTodayDate());
  const [taxPercent, setTaxPercent] = useState<number>(0);
  const [paymentStatus, setPaymentStatus] = useState<'PAID' | 'PARTIAL' | 'CREDIT'>('CREDIT');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER' | 'CREDIT'>('CREDIT');
  const [amountPaid, setAmountPaid] = useState<number | ''>(0);
  const [notes, setNotes] = useState('');

  // Discount & Additional Charges State
  const [billDiscountType, setBillDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [billDiscount, setBillDiscount] = useState<number | ''>('');
  const [billDiscountPercent, setBillDiscountPercent] = useState<number | ''>('');
  const [additionalCharges, setAdditionalCharges] = useState<number | ''>('');
  const [additionalChargesNotes, setAdditionalChargesNotes] = useState('Tempo / Freight / भाड़ा');

  // Multi-Item Bill lines
  interface BillLine {
    materialId: string;
    materialName: string;
    quantity: number;
    unit: string;
    rate: number;
    amount: number;
    itemDiscount?: number;
  }
  const [lines, setLines] = useState<BillLine[]>([
    {
      materialId: materials[0]?.id || '',
      materialName: materials[0]?.name || '',
      quantity: 100,
      unit: materials[0]?.unit || 'PCS',
      rate: materials[0]?.avgRate || 2.5,
      amount: 250,
      itemDiscount: 0,
    },
  ]);

  // Single Item Form State
  const [singleMatId, setSingleMatId] = useState(materials[0]?.id || '');
  const [singleQty, setSingleQty] = useState<number | ''>('');
  const [singleRate, setSingleRate] = useState<number | ''>('');
  const [singleUnitOverride, setSingleUnitOverride] = useState<'KG' | 'PCS' | ''>('');

  // Edit Purchase State
  const [editBillNo, setEditBillNo] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editVendorName, setEditVendorName] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState<'PAID' | 'PARTIAL' | 'CREDIT'>('CREDIT');
  const [editPaymentMode, setEditPaymentMode] = useState<any>('CREDIT');
  const [editAmountPaid, setEditAmountPaid] = useState<number | ''>(0);
  const [editNotes, setEditNotes] = useState('');
  const [editLines, setEditLines] = useState<PurchaseItem[]>([]);
  const [editBillDiscountType, setEditBillDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [editBillDiscountValue, setEditBillDiscountValue] = useState<number | ''>('');
  const [editAdditionalCharges, setEditAdditionalCharges] = useState<number | ''>('');
  const lineDiscountValue = (it: PurchaseItem) =>
    it.itemDiscountType === 'PERCENTAGE' ? (it.itemDiscountPercent || 0) : (it.itemDiscount || 0);
  const editTotals = calculatePurchaseTotals({
    lines: editLines.map((it) => ({ quantity: it.quantity, rate: it.rate, discountType: it.itemDiscountType || 'FIXED', discountValue: lineDiscountValue(it) })),
    billDiscountType: editBillDiscountType,
    billDiscountValue: Number(editBillDiscountValue) || 0,
    taxPercent: editingPurchase?.taxPercent || 0,
    additionalCharges: Number(editAdditionalCharges) || 0,
    amountPaid: typeof editAmountPaid === 'number' ? editAmountPaid : 0,
    settlementDiscountTotal: editingPurchase?.settlementDiscountTotal || 0,
  });
  const editDerivedStatus: 'PAID' | 'PARTIAL' | 'CREDIT' =
    editTotals.balanceDue <= 0 ? 'PAID' : editTotals.amountPaid > 0 ? 'PARTIAL' : 'CREDIT';

  // Patti stays in KG and ready-made boxes in PCS; other items let the user pick KG or PCS.
  const isUnitLocked = (materialId?: string) => {
    const mat = purchasableItems.find((m) => m.id === materialId);
    return Boolean(mat && (isReadyMadeProduct(mat) || mat.isPatti || mat.category === 'PATTI' || mat.materialRole === 'PATTI'));
  };

  // Helper to safely get all items from a purchase bill
  const getPurchaseItems = (p: Purchase): PurchaseItem[] => {
    if (p.items && p.items.length > 0) {
      return p.items;
    }
    // Single item fallback
    if (p.materialName || p.quantity) {
      return [
        {
          materialId: p.materialId || 'item-1',
          materialName: p.materialName || 'Raw Material',
          quantity: p.quantity || 0,
          unit: p.unit || 'PCS',
          rate: p.rate || (p.quantity ? Math.round((p.totalAmount / p.quantity) * 100) / 100 : 0),
          amount: p.totalAmount,
        },
      ];
    }
    return [];
  };

  // Helper to calculate total quantity string
  const formatTotalQuantity = (p: Purchase): { text: string; subText?: string; totalPcs: number; totalKg: number } => {
    const items = getPurchaseItems(p);
    let pcs = 0;
    let kg = 0;

    for (const it of items) {
      if (it.unit === 'KG') {
        kg += it.quantity;
      } else {
        pcs += it.quantity;
      }
    }

    if (items.length > 1) {
      const parts: string[] = [];
      if (pcs > 0) parts.push(`${formatIndianNumber(pcs)} Pcs`);
      if (kg > 0) parts.push(`${kg.toFixed(3)} KG`);
      return {
        text: parts.join(' + ') || `${formatIndianNumber(p.quantity || 0)} Pcs`,
        subText: `${items.length} Line Items`,
        totalPcs: pcs,
        totalKg: kg,
      };
    }

    if (p.quantity) {
      return {
        text: `${formatIndianNumber(p.quantity)} ${p.unit || 'PCS'}`,
        subText: '1 Item',
        totalPcs: p.unit !== 'KG' ? p.quantity : 0,
        totalKg: p.unit === 'KG' ? p.quantity : 0,
      };
    }

    return { text: '—', totalPcs: 0, totalKg: 0 };
  };

  const handleSelectSupplier = (sId: string) => {
    setSupplierId(sId);
    const supp = suppliers.find((s) => s.id === sId);
    if (supp) {
      setVendorName(`${supp.name}${supp.location ? `, ${supp.location}` : ''}`);
    }
  };

  const handleLineChange = (index: number, field: keyof BillLine, val: any) => {
    const updated = [...lines];
    if (field === 'materialId') {
      const mat = purchasableItems.find((m) => m.id === val);
      const readyMade = isReadyMadeProduct(mat);
      const defaultRate = readyMade ? (mat?.purchaseRate ?? mat?.estCost ?? 0) : (mat?.avgRate || 2.5);
      updated[index].materialId = val;
      updated[index].materialName = mat?.name || '';
      updated[index].unit = readyMade ? 'PCS' : mat?.isPatti || mat?.category === 'PATTI' ? 'KG' : mat?.unit || mat?.sellingUnit || 'PCS';
      updated[index].rate = defaultRate;
      updated[index].amount = Math.round(updated[index].quantity * defaultRate * 100) / 100;
    } else if (field === 'unit') {
      updated[index].unit = val === 'KG' ? 'KG' : 'PCS';
    } else if (field === 'quantity') {
      const q = typeof val === 'number' ? val : 0;
      updated[index].quantity = q;
      updated[index].amount = Math.round(q * updated[index].rate * 100) / 100;
    } else if (field === 'rate') {
      const r = typeof val === 'number' ? val : 0;
      updated[index].rate = r;
      updated[index].amount = Math.round(updated[index].quantity * r * 100) / 100;
    }
    setLines(updated);
  };

  const handleAddLine = () => {
    const firstMat = materials[0];
    setLines([
      ...lines,
      {
        materialId: firstMat?.id || '',
        materialName: firstMat?.name || '',
        quantity: 100,
        unit: firstMat?.isPatti || firstMat?.category === 'PATTI' ? 'KG' : firstMat?.unit || 'PCS',
        rate: firstMat?.avgRate || 2.5,
        amount: (firstMat?.avgRate || 2.5) * 100,
      },
    ]);
  };

  const handleRemoveLine = (index: number) => {
    if (lines.length <= 1) return;
    setLines(lines.filter((_, i) => i !== index));
  };

  // Multi-item totals
  const multiGross = lines.reduce((acc, l) => acc + (l.quantity * l.rate), 0);
  const multiItemDiscountTotal = lines.reduce((acc, l) => acc + (l.itemDiscount || 0), 0);
  const multiBillDiscountAmount = billDiscountType === 'PERCENTAGE'
    ? Math.round(((multiGross - multiItemDiscountTotal) * (Number(billDiscountPercent) || 0)) / 100)
    : (Number(billDiscount) || 0);
  const multiTotalDiscount = multiItemDiscountTotal + multiBillDiscountAmount;
  const multiAddCharges = Number(additionalCharges) || 0;
  const multiSubtotal = Math.max(0, multiGross - multiTotalDiscount);
  const multiTaxAmount = Math.round((multiSubtotal * taxPercent) / 100);
  const multiGrandTotal = Math.max(0, multiSubtotal + multiAddCharges + multiTaxAmount);
  const numPaid = typeof amountPaid === 'number' ? amountPaid : 0;
  const multiBalanceDue = Math.max(0, multiGrandTotal - numPaid);

  // Single Item calculations
  const selectedSingleMat = purchasableItems.find((m) => m.id === singleMatId);
  const isSinglePatti = Boolean(
    selectedSingleMat?.isPatti ||
    selectedSingleMat?.category === 'PATTI' ||
    selectedSingleMat?.materialRole === 'PATTI'
  );
  const singleUnitLocked = isReadyMadeProduct(selectedSingleMat) || isSinglePatti;
  const singleDefaultUnit = isReadyMadeProduct(selectedSingleMat) ? 'PCS' : isSinglePatti ? 'KG' : selectedSingleMat?.unit || selectedSingleMat?.sellingUnit || 'PCS';
  const singleUnit = !singleUnitLocked && singleUnitOverride ? singleUnitOverride : singleDefaultUnit;
  const sQtyNum = typeof singleQty === 'number' ? singleQty : 0;
  const sRateNum = typeof singleRate === 'number' ? singleRate : 0;
  const singleSubtotal = sQtyNum * sRateNum;
  const singleTaxAmount = Math.round((singleSubtotal * taxPercent) / 100);
  const singleTotal = singleSubtotal + singleTaxAmount;

  const resetForm = () => {
    const mayank = suppliers.find((s) => s.name.includes('मयंक') || s.name.includes('बाकोलिया'));
    if (mayank) {
      setSupplierId(mayank.id);
      setVendorName(`${mayank.name}, ${mayank.location || 'सुजानगढ़'}`);
    } else if (suppliers[0]) {
      setSupplierId(suppliers[0].id);
      setVendorName(`${suppliers[0].name}, ${suppliers[0].location || ''}`);
    } else {
      setSupplierId('');
      setVendorName('');
    }

    setBillNo(`PUR-${Date.now().toString().slice(-6)}`);
    setDate(getTodayDate());
    setTaxPercent(0);
    setPaymentStatus('CREDIT');
    setPaymentMode('CREDIT');
    setAmountPaid(0);
    setBillDiscountType('FIXED');
    setBillDiscount('');
    setBillDiscountPercent('');
    setAdditionalCharges('');
    setAdditionalChargesNotes('Tempo / Freight / भाड़ा');
    setNotes('');

    const defaultMat = materials[0];
    setLines([
      {
        materialId: defaultMat?.id || '',
        materialName: defaultMat?.name || 'Raw Material',
        quantity: 100,
        unit: defaultMat?.isPatti ? 'KG' : defaultMat?.unit || 'PCS',
        rate: defaultMat?.avgRate || 2.5,
        amount: (defaultMat?.avgRate || 2.5) * 100,
      },
    ]);

    setSingleMatId(defaultMat?.id || '');
    setSingleUnitOverride('');
    setSingleQty('');
    setSingleRate(defaultMat?.avgRate || '');
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenView = (p: Purchase) => {
    setViewingPurchase(p);
  };

  const handleOpenEdit = (p: Purchase, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingPurchase(p);
    setEditBillNo(p.billNo || '');
    setEditDate(p.date);
    setEditVendorName(p.vendorName);
    setEditPaymentStatus(p.paymentStatus || 'CREDIT');
    setEditPaymentMode(p.paymentMode || 'CREDIT');
    setEditAmountPaid(p.amountPaid !== undefined ? p.amountPaid : 0);
    setEditNotes(p.notes || '');
    setEditLines(getPurchaseItems(p).map((it) => ({ ...it, itemDiscountType: it.itemDiscountType || 'FIXED' })));
    const bType = p.billDiscountType || 'FIXED';
    setEditBillDiscountType(bType);
    setEditBillDiscountValue(bType === 'PERCENTAGE' ? (p.billDiscountPercent ?? '') : (p.billDiscount || ''));
    setEditAdditionalCharges(p.additionalCharges || '');
  };

  const handleMultiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim() || lines.length === 0) return;

    setSubmitting(true);
    try {
      const purchaseItems: PurchaseItem[] = lines.map((l) => ({
        materialId: l.materialId,
        materialName: l.materialName,
        quantity: l.quantity,
        unit: l.unit,
        rate: l.rate,
        amount: l.amount,
        isPatti: l.unit === 'KG',
        itemType: isReadyMadeItem(l.materialId) ? 'BOX' : 'MATERIAL',
        isReadyMade: isReadyMadeItem(l.materialId),
      }));

      await recordMultiItemPurchase({
        vendorName: vendorName.trim(),
        supplierId: supplierId || undefined,
        billNo: billNo.trim() || `PUR-${Date.now().toString().slice(-6)}`,
        date,
        items: purchaseItems,
        taxPercent,
        subtotal: multiSubtotal,
        grossAmount: multiGross,
        itemDiscountTotal: multiItemDiscountTotal,
        billDiscount: multiBillDiscountAmount,
        billDiscountType,
        billDiscountPercent: Number(billDiscountPercent) || undefined,
        totalDiscount: multiTotalDiscount,
        additionalCharges: multiAddCharges,
        additionalChargesNotes: additionalChargesNotes.trim(),
        finalPayable: multiGrandTotal,
        totalAmount: multiGrandTotal,
        amountPaid: numPaid,
        balanceDue: multiBalanceDue,
        paymentStatus,
        paymentMode,
        notes: notes.trim(),
      });

      setShowAddModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleMatId || !vendorName.trim() || !sQtyNum || !sRateNum) return;

    setSubmitting(true);
    try {
      const numPaid = typeof amountPaid === 'number' ? amountPaid : 0;
      const finalPaid = paymentStatus === 'PAID' ? singleTotal : paymentStatus === 'CREDIT' ? 0 : numPaid;
      const balDue = Math.max(0, singleTotal - finalPaid);

      await addPurchase({
        materialId: singleMatId,
        materialName: selectedSingleMat?.name || 'Raw Material',
        vendorName: vendorName.trim(),
        supplierId: supplierId || undefined,
        billNo: billNo.trim() || `PUR-${Date.now().toString().slice(-6)}`,
        date,
        quantity: sQtyNum,
        unit: singleUnit,
        rate: sRateNum,
        taxPercent,
        totalAmount: singleTotal,
        amountPaid: finalPaid,
        balanceDue: balDue,
        paymentStatus,
        paymentMode,
        notes: notes.trim(),
        isPattiPurchase: isSinglePatti,
        purchaseUnit: singleUnit,
        ratePerKg: isSinglePatti ? sRateNum : undefined,
      });

      setShowAddModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPurchase) return;

    setSubmitting(true);
    try {
      const t = editTotals;
      const items: PurchaseItem[] = editLines.map((it, i) => ({
        ...it,
        amount: t.lineResults[i].amount,
        itemDiscount: t.lineResults[i].discount,
        itemDiscountType: it.itemDiscountType || 'FIXED',
        itemDiscountPercent: it.itemDiscountType === 'PERCENTAGE' ? (it.itemDiscountPercent || 0) : undefined,
        lineTotal: t.lineResults[i].lineTotal,
      }));
      const totalQty = items.reduce((s, it) => s + (it.quantity || 0), 0);
      const itemSummary =
        items.length === 1
          ? items[0].materialName
          : `${items.length} Items (${items.map((it) => it.materialName).slice(0, 2).join(', ')}${items.length > 2 ? '...' : ''})`;
      const changes: Partial<Purchase> = {
        billNo: editBillNo.trim(),
        date: editDate,
        vendorName: editVendorName.trim(),
        paymentStatus: editDerivedStatus,
        paymentMode: editPaymentMode,
        amountPaid: t.amountPaid,
        balanceDue: t.balanceDue,
        grossAmount: t.gross,
        itemDiscountTotal: t.itemDiscountTotal,
        billDiscount: t.billDiscount,
        billDiscountType: editBillDiscountType,
        billDiscountPercent: editBillDiscountType === 'PERCENTAGE' ? (Number(editBillDiscountValue) || 0) : null as any,
        totalDiscount: t.totalDiscount,
        additionalCharges: t.additionalCharges,
        finalPayable: t.finalPayable,
        totalAmount: t.finalPayable,
        subtotal: t.subtotal,
        quantity: totalQty,
        materialName: itemSummary,
        notes: editNotes.trim(),
        items,
        ...(items.length === 1 ? { unit: items[0].unit } : {}),
      };

      await updatePurchaseBill(editingPurchase.id, changes);

      setEditingPurchase(null);
      if (viewingPurchase && viewingPurchase.id === editingPurchase.id) {
        setViewingPurchase({ ...viewingPurchase, ...changes });
      }
    } catch (err: any) {
      alert(err?.message || 'Purchase could not be updated. No records were changed.');
      console.error('Error updating purchase bill:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePurchase = async (purchase: Purchase) => {
    if (submitting) return;
    if (!confirm(`Cancel purchase bill "${purchase.billNo || purchase.vendorName}" and reverse its stock? The original bill and ledger history will be retained.`)) return;
    setSubmitting(true);
    try {
      await deletePurchase(purchase.id);
    } catch (error: any) {
      alert(error?.message || 'Purchase could not be cancelled. No records were changed.');
    } finally {
      setSubmitting(false);
    }
  };

  // Cancelled bills remain in the database for audit but do not affect active totals.
  const activePurchases = purchases.filter((purchase) => (purchase as any).status !== 'CANCELLED');
  const filteredPurchases = activePurchases
    .filter((p) => {
      const q = search.toLowerCase();
      const items = p.items || [];
      const itemNames = items.map((it) => it.materialName.toLowerCase()).join(' ');
      return (
        p.vendorName.toLowerCase().includes(q) ||
        (p.materialName && p.materialName.toLowerCase().includes(q)) ||
        (p.billNo && p.billNo.toLowerCase().includes(q)) ||
        itemNames.includes(q)
      );
    })
    .sort(compareEntryDesc);

  const totalSpent = activePurchases.reduce((sum, p) => sum + (p.totalAmount || 0), 0);
  const totalBalanceDue = activePurchases.reduce((sum, p) => sum + (p.balanceDue || 0), 0);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <ShoppingCart className="w-6 h-6 text-emerald-800" />
            <span>Raw Material Purchase / कच्चा माल खरीद</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            पेंदा (बॉटम), इनर फोल्डिंग व पट्टी की बहु-वस्तु खरीद (Multi-Item Bills) व सप्लायर खाता
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs text-slate-500 font-semibold">Total Purchases / कुल क्रय</div>
            <div className="text-base font-extrabold text-slate-900">{formatINR(totalSpent)}</div>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ New Purchase Bill / नया खरीद बिल</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Bills</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{purchases.length}</div>
          <div className="text-[10px] text-slate-400">कुल खरीद बिल</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Purchased</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{formatINR(totalSpent)}</div>
          <div className="text-[10px] text-slate-400">कच्चा माल लागत</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Supplier Dues (उधारी)</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">{formatINR(totalBalanceDue)}</div>
          <div className="text-[10px] text-amber-700 font-semibold">सप्लायर को देय राशि</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Suppliers Registered</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">{suppliers.length}</div>
          <div className="text-[10px] text-emerald-700">सप्लायर व पेपर मिल</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="सप्लायर, सामग्री या बिल नंबर से खोजें..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-700 shadow-xs"
        />
      </div>

      {/* Purchases List Table */}
      {filteredPurchases.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-700">कोई खरीद बिल नहीं मिला</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            सप्लायर से खरीदे गए माल के बिल दर्ज करें। स्टॉक व सप्लायर खाता अपने आप अपडेट हो जाएगा।
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-xs shadow-xs hover:bg-emerald-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>पहला खरीद बिल दर्ज करें</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="p-3.5 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">
              💡 किसी भी खरीद बिल पर क्लिक करें या <strong>View Details</strong> बटन दबाकर पूरा विवरण देखें।
            </span>
            <span className="font-mono text-[11px] font-bold text-slate-600">
              {filteredPurchases.length} Purchase Bills
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Date / तारीख</th>
                  <th className="py-3.5 px-4">Supplier / बिल व सप्लायर</th>
                  <th className="py-3.5 px-4">Raw Material & Items / सामग्री विवरण</th>
                  <th className="py-3.5 px-4 text-center">Total Quantity / कुल मात्रा</th>
                  <th className="py-3.5 px-4 text-right">Bill Total / कुल (₹)</th>
                  <th className="py-3.5 px-4 text-center">Payment Status</th>
                  <th className="py-3.5 px-4 text-center">Actions / विकल्प</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredPurchases.map((p) => {
                  const items = getPurchaseItems(p);
                  const hasMultiItems = items.length > 1;
                  const qtyInfo = formatTotalQuantity(p);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => handleOpenView(p)}
                      className="hover:bg-emerald-50/60 transition-colors cursor-pointer group"
                      title="पूरा बिल विवरण देखने के लिए क्लिक करें"
                    >
                      {/* Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="font-bold text-slate-900">{formatDate(p.date)}</span>
                        </div>
                      </td>

                      {/* Supplier & Bill No */}
                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 leading-snug">
                          {p.vendorName || 'सप्लायर विवरण नहीं'}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono font-bold mt-0.5 flex items-center gap-1">
                          <FileText className="w-3 h-3 text-slate-400" />
                          <span>{p.billNo || 'Challan'}</span>
                        </div>
                      </td>

                      {/* Raw Material Description */}
                      <td className="py-3.5 px-4">
                        {hasMultiItems ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-extrabold text-[10px] border border-emerald-300">
                              <Layers className="w-3 h-3 text-emerald-700" />
                              <span>{items.length} Multi-Item Lines</span>
                            </span>
                            <div className="text-[11px] text-slate-600 mt-1 truncate max-w-xs sm:max-w-sm">
                              {items.map((it) => `${it.materialName} (${it.quantity} ${it.unit})`).join(', ')}
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="font-bold text-slate-800">
                              {items[0]?.materialName || p.materialName || 'Raw Material'}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {formatIndianNumber(items[0]?.quantity || p.quantity || 0)} {items[0]?.unit || p.unit || 'PCS'} @ ₹{items[0]?.rate || p.rate || 0}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Total Quantity */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <div className="font-extrabold text-slate-900">{qtyInfo.text}</div>
                        {qtyInfo.subText && (
                          <div className="text-[10px] text-slate-400 font-medium">{qtyInfo.subText}</div>
                        )}
                      </td>

                      {/* Total Amount & Balance Due */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="font-extrabold text-slate-900 text-sm">
                          {formatINR(p.totalAmount)}
                        </div>
                        {p.balanceDue !== undefined && p.balanceDue > 0 ? (
                          <div className="text-[10px] text-amber-700 font-bold">
                            बाकी: {formatINR(p.balanceDue)}
                          </div>
                        ) : (
                          <div className="text-[10px] text-emerald-700 font-bold">Paid</div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                            p.paymentStatus === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : p.paymentStatus === 'PARTIAL'
                              ? 'bg-blue-100 text-blue-800 border border-blue-300'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {p.paymentStatus === 'PAID' ? (
                            <CheckCircle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{p.paymentStatus}</span>
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          {p.paymentStatus !== 'PAID' && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenPayBill(p, e)}
                              className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-transform"
                              title="Pay Bill / बिल भुगतान करें"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Pay Bill</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenView(p)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1 shadow-xs cursor-pointer transition-transform active:scale-95"
                            title="View Bill Details / बिल विवरण देखें"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Details</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setViewingPurchase(p);
                              setTimeout(() => window.print(), 200);
                            }}
                            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            title="Print / प्रिंट करें"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => handleOpenEdit(p, e)}
                            className="p-1.5 rounded-xl bg-slate-100 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                            title="Edit Bill / संपादन करें"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeletePurchase(p);
                            }}
                            className="p-1.5 rounded-xl bg-slate-100 hover:bg-red-100 text-red-600 cursor-pointer disabled:opacity-50"
                            title="Cancel bill and reverse stock"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== VIEW PURCHASE BILL DETAILS MODAL ==================== */}
      {viewingPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setViewingPurchase(null)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl p-5 sm:p-7 z-10 max-h-[92vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            {/* Modal Toolbar (No-Print) */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 no-print">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-700" />
                <span>Purchase Bill Summary / कच्चा माल खरीद रसीद</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const p = viewingPurchase;
                    setViewingPurchase(null);
                    handleOpenEdit(p);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewingPurchase(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bill Details Content */}
            <div className="overflow-y-auto pt-4 space-y-5 text-slate-800 text-xs">
              {/* Header with Karni Productions Logo */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-start gap-3">
                  <img
                    src={businessProfile?.logoUrl || '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png'}
                    alt="Karni Productions"
                    className="h-14 sm:h-16 w-auto object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div>
                    <h1 className="text-lg font-black text-slate-900 tracking-tight leading-tight">
                      {businessProfile?.businessName || 'Karni Productions'}
                    </h1>
                    <p className="text-xs text-emerald-800 font-semibold mt-0.5">
                      {businessProfile?.tagline || 'The Art of Perfect Packaging'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 max-w-sm">
                      {businessProfile?.address || 'शाम मंदिर के अगले वाली गली, नियर कुच्चीपला विष्णुजी मंदिर, वार्ड नंबर 17, छेताखेरी, तालछापर'}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      मोबाइल: <strong className="font-semibold text-slate-800">{businessProfile?.phone || '8955969219'}</strong>
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right shrink-0 bg-slate-50 sm:bg-transparent p-3 sm:p-0 rounded-xl sm:rounded-none w-full sm:w-auto">
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-xs uppercase">
                    PURCHASE VOUCHER
                  </span>
                  <div className="font-extrabold text-slate-900 text-sm mt-1">
                    {viewingPurchase.billNo || 'Challan'}
                  </div>
                  <div className="text-slate-500 text-xs mt-0.5">
                    तारीख: <strong>{formatDate(viewingPurchase.date)}</strong>
                  </div>
                </div>
              </div>

              {/* Top Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Bill Total</span>
                  <span className="text-base font-black text-slate-900 mt-0.5 block">
                    {formatINR(viewingPurchase.totalAmount)}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Amount Paid</span>
                  <span className="text-base font-black text-emerald-800 mt-0.5 block">
                    {formatINR(viewingPurchase.amountPaid || 0)}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Balance Due (उधारी)</span>
                  <span className="text-base font-black text-amber-700 mt-0.5 block">
                    {formatINR(viewingPurchase.balanceDue || 0)}
                  </span>
                </div>
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase block">Status</span>
                  <span className="text-xs font-black text-slate-800 mt-1 block">
                    {viewingPurchase.paymentStatus} ({viewingPurchase.paymentMode || 'CREDIT'})
                  </span>
                </div>
              </div>

              {/* Supplier Info */}
              <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-200 flex flex-col sm:flex-row justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Supplier / विक्रेता (सप्लायर विवरण):
                  </span>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5">
                    {viewingPurchase.vendorName}
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Quantity / कुल सामग्री:
                  </span>
                  <div className="font-extrabold text-xs text-slate-800 mt-0.5">
                    {formatTotalQuantity(viewingPurchase).text}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-700">
                    Individual Raw Materials / क्रय की गई सामग्री सूची:
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getPurchaseItems(viewingPurchase).length} Line Items
                  </span>
                </div>

                <div className="responsive-table max-w-full border border-slate-200 rounded-2xl overflow-x-auto shadow-xs">
                  <table className="w-full min-w-[560px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                        <th className="p-2.5 text-center w-10">#</th>
                        <th className="p-2.5 text-left">Raw Material Name / विवरण</th>
                        <th className="p-2.5 text-right">Quantity / मात्रा</th>
                        <th className="p-2.5 text-right">Rate / दर (₹)</th>
                        <th className="p-2.5 text-right">Amount / कुल (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {getPurchaseItems(viewingPurchase).map((it, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="p-2.5 text-center text-slate-400 font-mono">{idx + 1}</td>
                          <td className="p-2.5 font-bold text-slate-900">
                            <div>{it.materialName}</div>
                            {it.isUnallocatedPatti && (
                              <span className="text-[10px] text-emerald-800 font-normal">
                                General Unallocated Raw Patti
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-right font-extrabold text-slate-800">
                            {formatIndianNumber(it.quantity)} {it.unit}
                          </td>
                          <td className="p-2.5 text-right font-medium">₹{it.rate}</td>
                          <td className="p-2.5 text-right font-black text-slate-900">
                            {formatINR(it.amount || it.quantity * it.rate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                        <td colSpan={2} className="p-2.5 text-right uppercase text-[11px]">
                          Grand Total (कुल राशि):
                        </td>
                        <td className="p-2.5 text-right font-black text-slate-900">
                          {formatTotalQuantity(viewingPurchase).text}
                        </td>
                        <td className="p-2.5"></td>
                        <td className="p-2.5 text-right font-black text-emerald-900 text-sm">
                          {formatINR(viewingPurchase.totalAmount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Financial Calculation Summary (Gross, Discounts, Surcharge, Payable, Paid, Balance) */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <div className="font-bold text-slate-700 uppercase tracking-wider text-[11px] border-b border-slate-200 pb-1.5 flex items-center justify-between">
                  <span>खाता गणना विवरण (Financial Breakdown)</span>
                  <span className="text-[10px] text-slate-500 font-normal">Bill & Payment Settlement</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-2 gap-x-4 pt-1">
                  <div>
                    <span className="text-slate-500 text-[11px]">Gross Amount (सकल राशि):</span>
                    <div className="font-bold text-slate-800">
                      {formatINR(viewingPurchase.grossAmount || viewingPurchase.subtotal || viewingPurchase.totalAmount)}
                    </div>
                  </div>
                  <div>
                    <span className="text-emerald-800 text-[11px]">Total Discount (प्राप्त छूट):</span>
                    <div className="font-bold text-emerald-800">
                      -{formatINR(viewingPurchase.totalDiscount || 0)}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500 text-[11px]">Freight/Charges (भाड़ा/अन्य):</span>
                    <div className="font-bold text-slate-800">
                      +{formatINR(viewingPurchase.additionalCharges || 0)}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-900 text-[11px] font-extrabold">Final Payable (देय बिल):</span>
                    <div className="font-black text-slate-900 text-sm">
                      {formatINR(viewingPurchase.finalPayable || viewingPurchase.totalAmount)}
                    </div>
                  </div>
                  <div>
                    <span className="text-emerald-800 text-[11px] font-bold">Total Paid (चुकाया गया):</span>
                    <div className="font-black text-emerald-800 text-sm">
                      {formatINR(viewingPurchase.amountPaid || 0)}
                    </div>
                  </div>
                  <div>
                    <span className="text-amber-800 text-[11px] font-bold">Remaining Due (बकाया):</span>
                    <div className="font-black text-amber-800 text-sm">
                      {formatINR(viewingPurchase.balanceDue !== undefined ? viewingPurchase.balanceDue : 0)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Records History */}
              {viewingPurchase.payments && viewingPurchase.payments.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-700">
                    Payment History / भुगतान विवरण ({viewingPurchase.payments.length}):
                  </span>
                  <div className="responsive-table max-w-full border border-slate-200 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[480px] text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-bold text-[10px]">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Mode</th>
                          <th className="p-2">Ref / UTR #</th>
                          <th className="p-2">Notes</th>
                          <th className="p-2 text-right">Amount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewingPurchase.payments.map((pay) => (
                          <tr key={pay.id} className="hover:bg-slate-50">
                            <td className="p-2 font-medium">{formatDate(pay.date)}</td>
                            <td className="p-2 font-bold text-slate-800">{pay.paymentMode}</td>
                            <td className="p-2 font-mono text-[11px]">{pay.referenceNo || '-'}</td>
                            <td className="p-2 text-slate-500 truncate max-w-xs">{pay.notes || '-'}</td>
                            <td className="p-2 text-right font-black text-emerald-800">{formatINR(pay.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Settlement Discounts History */}
              {viewingPurchase.settlementDiscounts && viewingPurchase.settlementDiscounts.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-xs uppercase tracking-wider text-emerald-900">
                    Settlement Discounts / प्राप्त छूट इतिहास:
                  </span>
                  <div className="responsive-table max-w-full border border-emerald-200 bg-emerald-50/50 rounded-xl overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead className="bg-emerald-100/60 text-emerald-900 font-bold text-[10px]">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Reason</th>
                          <th className="p-2 text-right">Discount (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-100">
                        {viewingPurchase.settlementDiscounts.map((disc) => (
                          <tr key={disc.id}>
                            <td className="p-2 font-medium">{formatDate(disc.date)}</td>
                            <td className="p-2">{disc.reason || 'Settlement Round-off'}</td>
                            <td className="p-2 text-right font-black text-emerald-900">{formatINR(disc.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Notes */}
              {viewingPurchase.notes && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
                  <strong className="text-slate-800">टिप्पणी / Notes:</strong> {viewingPurchase.notes}
                </div>
              )}

            </div>
          </div>
        </div>
      )}

      {/* ==================== EDIT PURCHASE BILL MODAL ==================== */}
      {editingPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setEditingPurchase(null)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl p-5 sm:p-6 z-10 max-h-[92vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                  <Edit2 className="w-5 h-5 text-emerald-800" />
                  <span>Edit Purchase Bill / खरीद बिल संपादन</span>
                </h3>
                <p className="text-xs text-slate-500">बिल विवरण व सामग्री की मात्रा या दर बदलें</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPurchase(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 pt-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bill Number / बिल नंबर
                  </label>
                  <input
                    type="text"
                    required
                    value={editBillNo}
                    onChange={(e) => setEditBillNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold font-mono focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bill Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Supplier / Vendor Name (सप्लायर)
                </label>
                <input
                  type="text"
                  required
                  value={editVendorName}
                  onChange={(e) => setEditVendorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Line Items Edit Table */}
              <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50/70">
                <span className="font-bold text-xs uppercase tracking-wider text-slate-700 block mb-2">
                  Line Items ({editLines.length} Items):
                </span>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {editLines.map((it, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center gap-2 text-xs"
                    >
                      <div className="flex-1 font-bold text-slate-900 w-full sm:w-auto">
                        {it.materialName}
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={it.quantity}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            const updated = [...editLines];
                            updated[idx].quantity = val;
                            updated[idx].amount = Math.round(val * updated[idx].rate * 100) / 100;
                            setEditLines(updated);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-center"
                        />
                        {isUnitLocked(it.materialId) ? (
                          <span className="text-[11px] text-slate-500 font-bold">{it.unit}</span>
                        ) : (
                          <select
                            aria-label="Unit"
                            value={it.unit === 'KG' ? 'KG' : 'PCS'}
                            onChange={(e) => {
                              const updated = [...editLines];
                              updated[idx] = { ...updated[idx], unit: e.target.value === 'KG' ? 'KG' : 'PCS' };
                              setEditLines(updated);
                            }}
                            className="shrink-0 px-1 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold bg-white"
                          >
                            <option value="KG">KG</option>
                            <option value="PCS">PCS</option>
                          </select>
                        )}
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <span className="text-slate-400">@ ₹</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={it.rate}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            const updated = [...editLines];
                            updated[idx].rate = val;
                            updated[idx].amount = Math.round(updated[idx].quantity * val * 100) / 100;
                            setEditLines(updated);
                          }}
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-center"
                        />
                      </div>

                      <div className="w-full sm:w-32 flex items-center gap-1">
                        <select
                          aria-label="Item discount type"
                          value={it.itemDiscountType || 'FIXED'}
                          onChange={(e) => {
                            const updated = [...editLines];
                            updated[idx] = { ...updated[idx], itemDiscountType: e.target.value as any, itemDiscount: 0, itemDiscountPercent: 0 };
                            setEditLines(updated);
                          }}
                          className="px-1 py-1.5 rounded-lg border border-slate-300 font-bold bg-white"
                        >
                          <option value="FIXED">₹</option>
                          <option value="PERCENTAGE">%</option>
                        </select>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label="Item discount"
                          placeholder="Disc."
                          value={lineDiscountValue(it) || ''}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            const updated = [...editLines];
                            updated[idx] = it.itemDiscountType === 'PERCENTAGE'
                              ? { ...updated[idx], itemDiscountPercent: val }
                              : { ...updated[idx], itemDiscount: val };
                            setEditLines(updated);
                          }}
                          className="w-full min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 font-bold text-center"
                        />
                      </div>

                      <div className="w-24 text-right shrink-0">
                        <div className="font-black text-emerald-800">{formatINR(editTotals.lineResults[idx]?.lineTotal ?? 0)}</div>
                        {(editTotals.lineResults[idx]?.discount || 0) > 0 && (
                          <div className="text-[10px] text-slate-400 line-through">{formatINR(editTotals.lineResults[idx].amount)}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bill-level Discount & Charges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bill Discount / बिल छूट
                  </label>
                  <div className="flex gap-1">
                    <select
                      aria-label="Bill discount type"
                      value={editBillDiscountType}
                      onChange={(e) => { setEditBillDiscountType(e.target.value as any); setEditBillDiscountValue(''); }}
                      className="px-2 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                    >
                      <option value="FIXED">₹ Fixed</option>
                      <option value="PERCENTAGE">% Percent</option>
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      aria-label="Bill discount"
                      value={editBillDiscountValue}
                      onChange={(e) => setEditBillDiscountValue(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                      placeholder="0"
                      className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Additional Charges (₹) {editingPurchase.additionalChargesNotes ? `· ${editingPurchase.additionalChargesNotes}` : ''}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    aria-label="Additional charges"
                    value={editAdditionalCharges}
                    onChange={(e) => setEditAdditionalCharges(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs space-y-1" data-testid="edit-bill-summary">
                {[
                  ['Gross Subtotal', editTotals.gross],
                  ['Item Discount Total', -editTotals.itemDiscountTotal],
                  ['Bill-level Discount', -editTotals.billDiscount],
                  ['Total Discount', -editTotals.totalDiscount],
                  ...(editTotals.taxAmount ? [['Tax', editTotals.taxAmount]] : []),
                  ['Additional Charges', editTotals.additionalCharges],
                ].map(([label, val]) => (
                  <div key={label as string} className="flex justify-between gap-2 text-slate-600">
                    <span>{label}</span>
                    <span className="font-bold">{formatINR(val as number)}</span>
                  </div>
                ))}
                <div className="flex justify-between gap-2 pt-1 border-t border-emerald-200 font-black text-emerald-900">
                  <span>Final Payable</span><span>{formatINR(editTotals.finalPayable)}</span>
                </div>
                <div className="flex justify-between gap-2 text-slate-600">
                  <span>Amount Paid</span><span className="font-bold">{formatINR(editTotals.amountPaid)}</span>
                </div>
                {(editingPurchase.settlementDiscountTotal || 0) > 0 && (
                  <div className="flex justify-between gap-2 text-slate-600">
                    <span>Settlement Discount</span><span className="font-bold">{formatINR(-(editingPurchase.settlementDiscountTotal || 0))}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 font-black text-rose-700">
                  <span>Balance Due</span><span>{formatINR(editTotals.balanceDue)}</span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Status
                  </label>
                  <select
                    value={editDerivedStatus}
                    disabled
                    title="Set automatically from Amount Paid and Balance Due"
                    onChange={(e) => setEditPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="CREDIT">Full Credit (उधारी)</option>
                    <option value="PARTIAL">Partial Payment</option>
                    <option value="PAID">Fully Paid (पूर्ण चुकता)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={editPaymentMode}
                    onChange={(e) => setEditPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="CREDIT">Credit (उधारी)</option>
                    <option value="UPI">UPI / Google Pay</option>
                    <option value="CASH">Cash / नकद</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Amount Paid (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled
                    title="Use Pay Bill or the audited supplier-payment Edit action to change paid amounts."
                    value={editAmountPaid}
                    onChange={(e) => setEditAmountPaid(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Notes / टिप्पणी
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium"
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingPurchase(null)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving Changes...' : 'Save Changes / बदलाव सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== ADD PURCHASE BILL MODAL ==================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full shadow-2xl p-5 sm:p-6 z-10 max-h-[90vh] flex flex-col my-auto animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-emerald-800" />
                  <span>नया खरीद बिल / New Purchase Bill</span>
                </h3>
                <p className="text-xs text-slate-500">
                  कागज़, पेंदा, इनर फोल्डिंग या पट्टी की खरीद दर्ज करें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex rounded-xl bg-slate-100 p-1 mt-4">
              <button
                type="button"
                onClick={() => setPurchaseMode('MULTI')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  purchaseMode === 'MULTI'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Multi-Item Purchase Bill (कंबाइंड बिल)
              </button>
              <button
                type="button"
                onClick={() => setPurchaseMode('SINGLE')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  purchaseMode === 'SINGLE'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Single Item Entry (एकल माल)
              </button>
            </div>

            <div className="overflow-y-auto flex-1 pr-1 pt-4 space-y-4">
              {/* Supplier Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Supplier / सप्लायर चुनें *
                </label>
                {suppliers.length > 0 && (
                  <select
                    value={supplierId}
                    onChange={(e) => handleSelectSupplier(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 mb-2 bg-white"
                  >
                    <option value="">-- सप्लायर चुनें / Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.location ? `(${s.location})` : ''} • बकाया: {formatINR(s.balanceDue)}
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  required
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="सप्लायर का नाम (e.g. मयंक बाकोलिया, सुजानगढ़)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Bill No & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bill / Challan No.
                  </label>
                  <input
                    type="text"
                    value={billNo}
                    onChange={(e) => setBillNo(e.target.value)}
                    placeholder="PUR-12345"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-bold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Purchase Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* MULTI-ITEM MODE LINES */}
              {purchaseMode === 'MULTI' && (
                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50/70 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Purchase Items ({lines.length} सामग्री):
                    </span>
                  </div>

                  <div className="space-y-2">
                    {lines.map((line, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row items-center gap-2"
                      >
                        <div className="flex-1 w-full">
                          <MaterialPicker
                            materials={purchasableItems}
                            value={line.materialId}
                            onChange={(id) => handleLineChange(idx, 'materialId', id)}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                          />
                          {isReadyMadeItem(line.materialId) && <p className="mt-1 text-[11px] font-semibold text-emerald-800">Ready-made Finished Goods • Direct finished stock; no production, material consumption or labour.</p>}
                        </div>

                        <div className="w-full sm:w-28 flex items-center gap-1">
                          <input
                            type="number"
                            step="any"
                            min="0.001"
                            required
                            value={line.quantity}
                            onChange={(e) => handleLineChange(idx, 'quantity', Number(e.target.value))}
                            placeholder="Qty"
                            className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                          />
                          {isUnitLocked(line.materialId) ? (
                            <span className="text-xs font-bold text-slate-500 shrink-0">{line.unit}</span>
                          ) : (
                            <select
                              aria-label="Unit"
                              value={line.unit === 'KG' ? 'KG' : 'PCS'}
                              onChange={(e) => handleLineChange(idx, 'unit', e.target.value)}
                              className="shrink-0 px-1 py-2 rounded-lg border border-slate-300 text-xs font-bold bg-white"
                            >
                              <option value="KG">KG</option>
                              <option value="PCS">PCS</option>
                            </select>
                          )}
                        </div>

                        <div className="w-full sm:w-28 flex items-center gap-1">
                          <span className="text-xs text-slate-400">@ ₹</span>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            required
                            value={line.rate}
                            onChange={(e) => handleLineChange(idx, 'rate', Number(e.target.value))}
                            placeholder="Rate"
                            className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                          />
                        </div>

                        <div className="w-24 text-right font-black text-xs text-slate-900 shrink-0">
                          {formatINR(line.amount)}
                        </div>

                        <button
                          type="button"
                          disabled={lines.length <= 1}
                          onClick={() => handleRemoveLine(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddLine}
                      className="w-full py-2.5 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold hover:bg-emerald-100 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Item / सामग्री जोड़ें</span>
                    </button>
                  </div>

                  {/* Multi Subtotal, Discount, Surcharges & Final Payable */}
                  <div className="pt-3 border-t border-slate-200 text-xs space-y-2.5 bg-slate-50 p-3 rounded-xl">
                    <div className="flex justify-between text-slate-700 font-semibold">
                      <span>Gross Raw Material Total (सकल राशि):</span>
                      <span className="font-bold text-slate-900">{formatINR(multiGross)}</span>
                    </div>

                    {/* Bill Level Discount */}
                    <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-emerald-950 flex items-center gap-1">
                          <Percent className="w-3 h-3 text-emerald-800" />
                          <span>Bill Discount / सप्लायर छूट:</span>
                        </label>
                        <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-emerald-200 text-[10px]">
                          <button
                            type="button"
                            onClick={() => setBillDiscountType('FIXED')}
                            className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${
                              billDiscountType === 'FIXED' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                            }`}
                          >
                            Fixed ₹
                          </button>
                          <button
                            type="button"
                            onClick={() => setBillDiscountType('PERCENTAGE')}
                            className={`px-2 py-0.5 rounded font-bold transition-all cursor-pointer ${
                              billDiscountType === 'PERCENTAGE' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                            }`}
                          >
                            % Percent
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {billDiscountType === 'FIXED' ? (
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={billDiscount}
                            onChange={(e) => setBillDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                            placeholder="छूट राशि ₹ (e.g. 50)"
                            className="flex-1 px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-xs font-bold text-emerald-900 outline-none"
                          />
                        ) : (
                          <div className="flex-1 flex items-center gap-1 bg-white border border-emerald-300 rounded-lg px-2 py-1">
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={billDiscountPercent}
                              onChange={(e) => setBillDiscountPercent(e.target.value === '' ? '' : Number(e.target.value))}
                              placeholder="छूट प्रतिशत %"
                              className="w-full text-xs font-bold text-emerald-900 outline-none"
                            />
                            <span className="text-xs font-bold text-emerald-800">%</span>
                          </div>
                        )}
                        <span className="text-xs font-black text-emerald-800 shrink-0">
                          -{formatINR(multiTotalDiscount)}
                        </span>
                      </div>
                    </div>

                    {/* Additional Charges (Freight / Tempo / Labour) */}
                    <div className="p-2.5 bg-slate-100 border border-slate-200 rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                        <span>Additional Charges / टेम्पो भाड़ा / लोडिंग (₹):</span>
                        <span className="font-extrabold text-slate-900">
                          +{formatINR(Number(additionalCharges) || 0)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={additionalCharges}
                          onChange={(e) => setAdditionalCharges(e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="भाड़ा / चार्ज ₹"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none"
                        />
                        <input
                          type="text"
                          value={additionalChargesNotes}
                          onChange={(e) => setAdditionalChargesNotes(e.target.value)}
                          placeholder="विवरण (e.g. सुजानगढ़ टेम्पो)"
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-700 outline-none"
                        />
                      </div>
                    </div>

                    {/* GST Tax */}
                    <div className="flex justify-between items-center text-slate-600">
                      <span>GST Tax (वैकल्पिक):</span>
                      <select
                        value={taxPercent}
                        onChange={(e) => setTaxPercent(Number(e.target.value))}
                        className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white font-semibold"
                      >
                        <option value={0}>0% (Exempt / None)</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                      </select>
                    </div>

                    {/* Final Net Payable */}
                    <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-300">
                      <span>Final Net Payable (कुल अंतिम देय राशि):</span>
                      <span className="text-emerald-900 text-base">{formatINR(multiGrandTotal)}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SINGLE ITEM MODE */}
              {purchaseMode === 'SINGLE' && (
                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50/70 space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Purchase Item *
                    </label>
                    <MaterialPicker
                      materials={purchasableItems}
                      value={singleMatId}
                      onChange={(id) => {
                        setSingleMatId(id);
                        setSingleUnitOverride('');
                        const m = purchasableItems.find((mat) => mat.id === id);
                        const readyMade = isReadyMadeProduct(m);
                        setSingleRate(readyMade ? (m?.purchaseRate ?? m?.estCost ?? 0) : (m?.avgRate || ''));
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    />
                    {isReadyMadeItem(singleMatId) && <p className="mt-1 text-[11px] font-semibold text-emerald-800">Ready-made Finished Goods • Direct finished stock; no production, material consumption or labour.</p>}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Quantity ({singleUnit}) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        required
                        value={singleQty}
                        onChange={(e) => setSingleQty(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder={`Quantity in ${singleUnit}`}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                      />
                      {!singleUnitLocked && (
                        <select
                          aria-label="Unit"
                          value={singleUnit === 'KG' ? 'KG' : 'PCS'}
                          onChange={(e) => setSingleUnitOverride(e.target.value === 'KG' ? 'KG' : 'PCS')}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                        >
                          <option value="KG">KG</option>
                          <option value="PCS">PCS</option>
                        </select>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Rate per {singleUnit} (₹) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={singleRate}
                        onChange={(e) => setSingleRate(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="Rate in ₹"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="flex justify-between items-center text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                    <span>Total Amount (कुल):</span>
                    <span className="text-emerald-800">{formatINR(singleTotal)}</span>
                  </div>
                </div>
              )}

              {/* Payment Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Status
                  </label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="CREDIT">Full Credit (उधारी)</option>
                    <option value="PARTIAL">Partial Payment</option>
                    <option value="PAID">Fully Paid (पूर्ण चुकता)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="CREDIT">Credit (उधारी)</option>
                    <option value="UPI">UPI / Google Pay</option>
                    <option value="CASH">Cash / नकद</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Amount Paid Now (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="₹ 0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Notes / विशेष विवरण
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. सुजानगढ़ से टेम्पो भाड़ा शामिल"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium outline-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex flex-col sm:flex-row gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                Cancel / रद्द करें
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={purchaseMode === 'MULTI' ? handleMultiSubmit : handleSingleSubmit}
                className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'सहेज रहे हैं...' : 'Save Purchase Bill / बिल दर्ज करें'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PAY BILL MODAL ==================== */}
      {payingPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setPayingPurchase(null)}
          />

          <div className="relative bg-white rounded-3xl max-w-lg w-full shadow-2xl p-5 sm:p-6 z-10 max-h-[92vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-amber-600" />
                  <span>बिल भुगतान / Pay Purchase Bill</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  बिल <strong className="text-slate-800 font-mono">#{payingPurchase.billNo || 'BILL'}</strong> का आंशिक या पूर्ण भुगतान दर्ज करें
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingPurchase(null)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Content Form */}
            <form onSubmit={handlePayBillSubmit} className="space-y-4 pt-4 overflow-y-auto flex-1 pr-1">
              {/* Bill Details Summary Card */}
              <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">सप्लायर / Supplier</span>
                    <span className="font-extrabold text-slate-900 text-sm">{payingPurchase.vendorName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">बिल दिनांक / Date</span>
                    <span className="font-bold text-slate-700">{formatDate(payingPurchase.date)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-center">
                  <div className="bg-white p-2 rounded-xl border border-slate-100">
                    <span className="text-[10px] text-slate-500 block">कुल बिल / Total</span>
                    <span className="font-black text-slate-900 text-xs">
                      {formatINR(payingPurchase.finalPayable || payingPurchase.totalAmount)}
                    </span>
                  </div>
                  <div className="bg-white p-2 rounded-xl border border-slate-100">
                    <span className="text-[10px] text-emerald-700 block">जमा / Paid</span>
                    <span className="font-black text-emerald-800 text-xs">
                      {formatINR(payingPurchase.amountPaid || 0)}
                    </span>
                  </div>
                  <div className="bg-amber-50 p-2 rounded-xl border border-amber-200">
                    <span className="text-[10px] text-amber-900 font-bold block">शेष बकाया / Due</span>
                    <span className="font-black text-amber-800 text-xs">
                      {formatINR(
                        payingPurchase.balanceDue !== undefined
                          ? payingPurchase.balanceDue
                          : (payingPurchase.finalPayable || payingPurchase.totalAmount) - (payingPurchase.amountPaid || 0)
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Amount & Quick Pay Full */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Payment Amount / चुकाई जाने वाली राशि (₹) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const rem = payingPurchase.balanceDue !== undefined
                        ? payingPurchase.balanceDue
                        : (payingPurchase.finalPayable || payingPurchase.totalAmount) - (payingPurchase.amountPaid || 0);
                      setPayBillAmount(rem);
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200"
                  >
                    Pay Full Due (पूरा बकाया भरें)
                  </button>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  value={payBillAmount}
                  onChange={(e) => setPayBillAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="राशि दर्ज करें"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-black text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              </div>

              {/* Settlement Discount (Separate from Cash/Bank) */}
              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-emerald-800" />
                    <span>सप्लायर छूट / डिस्काउंट (वैकल्पिक):</span>
                  </label>
                  <span className="text-[10px] text-emerald-800 font-semibold bg-white px-2 py-0.5 rounded-full border border-emerald-200">
                    बकाया कम होगा, रोकड़ नहीं
                  </span>
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={payBillDiscount}
                  onChange={(e) => setPayBillDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="छूट राशि ₹ (e.g. 20, 50)"
                  className="w-full px-3 py-2 bg-white rounded-xl border border-emerald-300 text-xs font-bold text-emerald-900 outline-none"
                />
              </div>

              {/* Date & Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={payBillDate}
                    onChange={(e) => setPayBillDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode / माध्यम
                  </label>
                  <select
                    value={payBillMode}
                    onChange={(e) => setPayBillMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
                  >
                    <option value="UPI">UPI / Google Pay / PhonePe (Bank)</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT / RTGS</option>
                    <option value="CASH">Cash / नकद (रोकड़)</option>
                    <option value="CHEQUE">Cheque / चेक</option>
                    <option value="OTHER">Other / अन्य</option>
                  </select>
                </div>
              </div>

              {/* Reference & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Transaction / Ref No.
                  </label>
                  <input
                    type="text"
                    value={payBillRef}
                    onChange={(e) => setPayBillRef(e.target.value)}
                    placeholder="e.g. UPI Ref / UTR / Cheque No"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Notes / टिप्पणी
                  </label>
                  <input
                    type="text"
                    value={payBillNotes}
                    onChange={(e) => setPayBillNotes(e.target.value)}
                    placeholder="विवरण"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium outline-none"
                  />
                </div>
              </div>

              {/* Bill Payment History */}
              {((payingPurchase.payments && payingPurchase.payments.length > 0) ||
                (payingPurchase.settlementDiscounts && payingPurchase.settlementDiscounts.length > 0)) && (
                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                    इस बिल का पूर्व भुगतान इतिहास (Payment History):
                  </span>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                    {(payingPurchase.payments || []).map((pay) => (
                      <div
                        key={pay.id}
                        className="p-2 bg-white rounded-lg border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-800">{formatDate(pay.date)}</span>
                          <span className="text-slate-500 ml-2">({pay.paymentMode})</span>
                          {pay.referenceNo && (
                            <span className="text-slate-400 ml-1 font-mono text-[10px]">#{pay.referenceNo}</span>
                          )}
                        </div>
                        <span className="font-black text-emerald-800">{formatINR(pay.amount)}</span>
                      </div>
                    ))}
                    {(payingPurchase.settlementDiscounts || []).map((disc) => (
                      <div
                        key={disc.id}
                        className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-emerald-900">{formatDate(disc.date)}</span>
                          <span className="text-emerald-700 ml-2">छूट: {disc.reason || 'Settlement'}</span>
                        </div>
                        <span className="font-black text-emerald-800">{formatINR(disc.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPayingPurchase(null)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  रद्द करें / Cancel
                </button>
                <button
                  type="submit"
                  disabled={payBillSubmitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {payBillSubmitting ? 'भुगतान दर्ज कर रहे हैं...' : 'भुगतान सहेजें / Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
