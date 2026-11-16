// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { useState, useMemo, useRef } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { Supplier, Purchase, SupplierPayment, PaymentMethod } from '../../types';
import {
  Truck,
  Plus,
  Search,
  Phone,
  MapPin,
  FileText,
  DollarSign,
  TrendingUp,
  BookOpen,
  Printer,
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Layers,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  Percent,
  Edit2,
  Trash2,
  Calendar,
  Filter,
  RotateCcw,
  AlertTriangle,
  History,
  Check,
  Building2,
} from 'lucide-react';

export const SupplierMasterView: React.FC = () => {
  const {
    suppliers,
    purchases,
    supplierPayments,
    businessProfile,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    recordSupplierPayment,
    editSupplierPayment,
    deleteSupplierPayment,
    cleanupSupplierPaymentsAndReconcile,
  } = useData();

  // Primary active tab inside Supplier module
  const [activeTab, setActiveTab] = useState<'accounts' | 'payments' | 'cleanup_preview'>('accounts');
  const [search, setSearch] = useState('');

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [ledgerSupplier, setLedgerSupplier] = useState<Supplier | null>(null);

  // Edit / Delete payment modals
  const [editingPayment, setEditingPayment] = useState<SupplierPayment | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<SupplierPayment | null>(null);
  const [editAmount, setEditAmount] = useState<number | ''>('');
  const [editMode, setEditMode] = useState<PaymentMethod>('UPI');
  const [editDate, setEditDate] = useState(getTodayDate());
  const [editRef, setEditRef] = useState('');
  const [editDiscount, setEditDiscount] = useState<number | ''>('');
  const [editPurchaseId, setEditPurchaseId] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editError, setEditError] = useState('');
  const editSavingRef = useRef(false);
  const deleteSavingRef = useRef(false);
  const [deleteReason, setDeleteReason] = useState('Payment deleted by authorized user');
  const [deleteError, setDeleteError] = useState('');

  // Cleanup Confirmation Modal
  const [showCleanupConfirmModal, setShowCleanupConfirmModal] = useState(false);
  const [cleanupSuccessMessage, setCleanupSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add / Edit Supplier Form State
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [openingBalance, setOpeningBalance] = useState<number | ''>('');
  const [notes, setNotes] = useState('');

  // Make Vendor Payment Form State
  const [paymentType, setPaymentType] = useState<'SPECIFIC' | 'ADVANCE' | 'FIFO'>('SPECIFIC');
  const [payAmount, setPayAmount] = useState<number | ''>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('UPI');
  const [payDate, setPayDate] = useState(getTodayDate());
  const [settlementDiscount, setSettlementDiscount] = useState<number | ''>('');
  const [settlementReason, setSettlementReason] = useState('Round-off / सप्लायर छूट');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  // Bill-wise allocation state for "SPECIFIC" mode
  interface BillAllocItem {
    purchaseId: string;
    billNo: string;
    date: string;
    billTotal: number;
    amountPaid: number;
    balanceDue: number;
    selected: boolean;
    allocatedAmount: number;
    settlementDiscount: number;
  }
  const [allocations, setAllocations] = useState<BillAllocItem[]>([]);

  // Ledger Date Filter State
  const [ledgerStartDate, setLedgerStartDate] = useState('');
  const [ledgerEndDate, setLedgerEndDate] = useState(getTodayDate());

  // Overall KPIs
  const totalPurchased = suppliers.reduce((sum, s) => sum + (s.totalPurchased || 0), 0);
  const totalPaid = suppliers.reduce((sum, s) => sum + (s.totalPaid || 0), 0);
  const totalBalanceDue = suppliers.reduce((sum, s) => sum + (s.balanceDue || 0), 0);
  const totalDiscounts = suppliers.reduce((sum, s) => sum + (s.totalDiscountsReceived || 0), 0);
  const totalAdvance = suppliers.reduce((sum, s) => sum + (s.advanceBalance || 0), 0);

  const filteredSuppliers = suppliers.filter((s) => {
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      (s.location && s.location.toLowerCase().includes(q)) ||
      (s.phone && s.phone.includes(q))
    );
  });

  // Open Add Supplier Modal
  const handleOpenAdd = () => {
    setName('');
    setLocation('');
    setPhone('');
    setGstin('');
    setOpeningBalance('');
    setNotes('');
    setEditingSupplier(null);
    setShowAddModal(true);
  };

  // Open Edit Supplier Modal
  const handleOpenEditSupplier = (supp: Supplier) => {
    setEditingSupplier(supp);
    setName(supp.name);
    setLocation(supp.location || '');
    setPhone(supp.phone || '');
    setGstin(supp.gstin || '');
    setOpeningBalance(supp.openingBalance || '');
    setNotes(supp.notes || '');
    setShowAddModal(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setSubmitting(true);
    try {
      const openBalNum = Number(openingBalance) || 0;
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, {
          name: name.trim(),
          location: location.trim(),
          phone: phone.trim(),
          gstin: gstin.trim(),
          openingBalance: openBalNum,
          notes: notes.trim(),
        });
      } else {
        await addSupplier({
          name: name.trim(),
          location: location.trim(),
          phone: phone.trim(),
          gstin: gstin.trim(),
          openingBalance: openBalNum,
          totalPurchased: 0,
          totalPaid: 0,
          balanceDue: openBalNum,
          totalDiscountsReceived: 0,
          advanceBalance: 0,
          notes: notes.trim(),
        });
      }
      setShowAddModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Open Vendor Payment Modal for a supplier
  const handleOpenPayment = (supp: Supplier) => {
    setSelectedSupplier(supp);
    setPaymentType('SPECIFIC');
    setPayAmount(supp.balanceDue > 0 ? supp.balanceDue : '');
    setPayDate(getTodayDate());
    setPaymentMode('UPI');
    setSettlementDiscount('');
    setSettlementReason('Round-off / सप्लायर छूट');
    setPayRef('');
    setPayNotes('');

    // Pre-populate unpaid bills of this supplier
    const unpaid = purchases
      .filter(
        (p) =>
          (p.supplierId === supp.id ||
            (p.vendorName && p.vendorName.toLowerCase().includes(supp.name.toLowerCase()))) &&
          (p.balanceDue === undefined || p.balanceDue > 0) &&
          p.paymentStatus !== 'PAID'
      )
      .map((p) => {
        const remaining = p.balanceDue !== undefined ? p.balanceDue : (p.finalPayable || p.totalAmount) - (p.amountPaid || 0);
        return {
          purchaseId: p.id,
          billNo: p.billNo || 'BILL',
          date: p.date,
          billTotal: p.finalPayable || p.totalAmount,
          amountPaid: p.amountPaid || 0,
          balanceDue: remaining,
          selected: true,
          allocatedAmount: remaining,
          settlementDiscount: 0,
        };
      });

    setAllocations(unpaid);
    setShowPaymentModal(true);
  };

  // Toggle bill selection in allocation table
  const handleToggleBillAlloc = (idx: number) => {
    const updated = [...allocations];
    updated[idx].selected = !updated[idx].selected;
    if (!updated[idx].selected) {
      updated[idx].allocatedAmount = 0;
      updated[idx].settlementDiscount = 0;
    } else {
      updated[idx].allocatedAmount = updated[idx].balanceDue;
    }
    setAllocations(updated);

    // Auto-update total payment amount to sum of allocations
    const newSum = updated.filter((a) => a.selected).reduce((s, a) => s + (a.allocatedAmount || 0), 0);
    setPayAmount(newSum > 0 ? newSum : '');
  };

  // Update allocation amount for a bill
  const handleAllocChange = (idx: number, val: number) => {
    const updated = [...allocations];
    const capped = Math.min(Math.max(0, val), updated[idx].balanceDue);
    updated[idx].allocatedAmount = capped;
    setAllocations(updated);

    const newSum = updated.filter((a) => a.selected).reduce((s, a) => s + (a.allocatedAmount || 0), 0);
    setPayAmount(newSum > 0 ? newSum : '');
  };

  // Update settlement discount for a bill
  const handleAllocDiscountChange = (idx: number, val: number) => {
    const updated = [...allocations];
    const maxDisc = Math.max(0, updated[idx].balanceDue - updated[idx].allocatedAmount);
    updated[idx].settlementDiscount = Math.min(Math.max(0, val), maxDisc);
    setAllocations(updated);
  };

  // Submit Vendor Payment
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    const numericPay = Number(payAmount) || 0;
    const numericDisc = Number(settlementDiscount) || 0;
    if (numericPay <= 0 && numericDisc <= 0) return;

    setSubmitting(true);
    try {
      if (paymentType === 'ADVANCE') {
        // Record as pure advance
        await recordSupplierPayment(selectedSupplier.id, numericPay, paymentMode, {
          isAdvance: true,
          notes: payNotes.trim() || 'Advance payment / पेशगी भुगतान',
          referenceNo: payRef.trim(),
          date: payDate,
        });
      } else if (paymentType === 'SPECIFIC') {
        // Multi-bill specific allocation
        const selectedAllocs = allocations
          .filter((a) => a.selected && (a.allocatedAmount > 0 || a.settlementDiscount > 0))
          .map((a) => ({
            purchaseId: a.purchaseId,
            billNo: a.billNo,
            allocatedAmount: a.allocatedAmount,
            settlementDiscount: a.settlementDiscount,
          }));

        if (selectedAllocs.length === 0) {
          alert('कृपया कम से कम एक बिल का चयन करें या पेशगी (Advance) चुनें');
          setSubmitting(false);
          return;
        }

        const totalAllocPay = selectedAllocs.reduce((s, a) => s + a.allocatedAmount, 0);
        const totalAllocDisc = selectedAllocs.reduce((s, a) => s + (a.settlementDiscount || 0), 0);

        await recordSupplierPayment(selectedSupplier.id, totalAllocPay, paymentMode, {
          allocatedBills: selectedAllocs,
          settlementDiscount: totalAllocDisc,
          settlementReason: settlementReason.trim(),
          referenceNo: payRef.trim(),
          notes: payNotes.trim(),
          date: payDate,
        });
      } else {
        // FIFO auto allocation
        await recordSupplierPayment(selectedSupplier.id, numericPay, paymentMode, {
          settlementDiscount: numericDisc,
          settlementReason: settlementReason.trim(),
          referenceNo: payRef.trim(),
          notes: payNotes.trim(),
          date: payDate,
        });
      }

      setShowPaymentModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  // Open Ledger Modal
  const handleOpenLedger = (supp: Supplier) => {
    setLedgerSupplier(supp);
    setLedgerStartDate('');
    setLedgerEndDate(getTodayDate());
    setShowLedgerModal(true);
  };

  // Compile full ledger entries for ledgerSupplier
  const supplierLedgerEntries = useMemo(() => {
    if (!ledgerSupplier) return [];

    const suppPurchases = purchases.filter(
      (p) =>
        p.supplierId === ledgerSupplier.id ||
        (p.vendorName && p.vendorName.toLowerCase().includes(ledgerSupplier.name.toLowerCase()))
    );

    const suppPayments = supplierPayments.filter(
      (sp) => sp.supplierId === ledgerSupplier.id && sp.status !== 'REVERSED'
    );

    interface LedgerRow {
      id: string;
      date: string;
      type: 'OPENING' | 'BILL' | 'PAYMENT' | 'DISCOUNT' | 'ADVANCE';
      refNo: string;
      particulars: string;
      debit: number; // Purchase bill amount (increases liability)
      credit: number; // Cash/Bank payment (decreases liability)
      discount: number; // Discount conceded (decreases liability)
      mode?: string;
      notes?: string;
      paymentId?: string;
      runningBalance: number;
    }

    const rawRows: Omit<LedgerRow, 'runningBalance'>[] = [];

    // 1. Opening Balance
    if (ledgerSupplier.openingBalance && ledgerSupplier.openingBalance > 0) {
      rawRows.push({
        id: 'opening_balance',
        date: ledgerSupplier.createdAt ? ledgerSupplier.createdAt.slice(0, 10) : '2026-01-01',
        type: 'OPENING',
        refNo: 'OPENING',
        particulars: 'Opening Balance / शुरुआती शेष',
        debit: ledgerSupplier.openingBalance,
        credit: 0,
        discount: 0,
      });
    }

    // 2. Purchase Bills
    suppPurchases.forEach((p) => {
      const gross = p.grossAmount || p.totalAmount;
      const initialDisc = p.totalDiscount || 0;
      const billPayable = p.finalPayable || p.totalAmount;

      rawRows.push({
        id: `bill_${p.id}`,
        date: p.date,
        type: 'BILL',
        refNo: p.billNo || 'BILL',
        particulars: `Purchase Bill: ${p.materialName || 'Raw Materials'} ${initialDisc > 0 ? `(Gross ₹${gross} - Disc ₹${initialDisc})` : ''}`,
        debit: billPayable,
        credit: 0,
        discount: 0,
        notes: p.notes,
      });

      // Payments recorded inside the bill document directly (if not in supplierPayments collection to avoid double counting)
      if (p.payments && p.payments.length > 0) {
        p.payments.forEach((pay) => {
          // Check if this payment already exists in supplierPayments collection
          const alreadyInCollection = suppPayments.some((sp) =>
            pay.supplierPaymentId === sp.id ||
            sp.allocatedBills?.some((allocation) =>
              allocation.purchaseId === p.id && Math.abs(allocation.allocatedAmount - pay.amount) < 0.001
            ) ||
            (sp.purchaseId === p.id && sp.date === pay.date && Math.abs(sp.amount - pay.amount) < 0.001) ||
            (!sp.purchaseId && !sp.allocatedBills?.length && sp.date === pay.date && Math.abs(sp.amount - pay.amount) < 0.001)
          );
          if (!alreadyInCollection) {
            rawRows.push({
              id: `bill_pay_${pay.id}`,
              date: pay.date,
              type: 'PAYMENT',
              refNo: pay.referenceNo || p.billNo || 'PAY',
              particulars: `Payment for Bill #${p.billNo || ''}`,
              debit: 0,
              credit: pay.amount,
              discount: 0,
              mode: pay.paymentMode,
              notes: pay.notes,
            });
          }
        });
      }

      // Settlement discounts inside bill document
      if (p.settlementDiscounts && p.settlementDiscounts.length > 0) {
        p.settlementDiscounts.forEach((disc) => {
          const alreadyInCollection = suppPayments.some((sp) =>
            disc.supplierPaymentId === sp.id ||
            sp.allocatedBills?.some((allocation) =>
              allocation.purchaseId === p.id && Math.abs((allocation.settlementDiscount || 0) - disc.amount) < 0.001
            ) ||
            (sp.purchaseId === p.id && sp.date === disc.date && Math.abs((sp.settlementDiscount || 0) - disc.amount) < 0.001) ||
            (!sp.purchaseId && !sp.allocatedBills?.length && sp.date === disc.date && Math.abs((sp.settlementDiscount || 0) - disc.amount) < 0.001)
          );
          if (!alreadyInCollection) {
            rawRows.push({
              id: `bill_disc_${disc.id}`,
              date: disc.date,
              type: 'DISCOUNT',
              refNo: p.billNo || 'DISC',
              particulars: `Settlement Discount / प्राप्त छूट: ${disc.reason || ''}`,
              debit: 0,
              credit: 0,
              discount: disc.amount,
              notes: disc.reason,
            });
          }
        });
      }
    });

    // 3. Supplier Payments from collection
    suppPayments.forEach((sp) => {
      rawRows.push({
        id: `sp_${sp.id}`,
        date: sp.date,
        type: sp.isAdvance ? 'ADVANCE' : 'PAYMENT',
        refNo: sp.referenceNo || sp.billNo || 'PAY',
        particulars: sp.isAdvance
          ? `Advance Payment / पेशगी: ${sp.notes || ''}`
          : `Payment Out: ${sp.billNo ? `Bill #${sp.billNo}` : 'Account'} ${sp.notes ? `(${sp.notes})` : ''}`,
        debit: 0,
        credit: sp.amount,
        discount: 0,
        mode: sp.paymentMode,
        notes: sp.notes,
        paymentId: sp.id,
      });

      if (sp.settlementDiscount && sp.settlementDiscount > 0) {
        rawRows.push({
          id: `sp_disc_${sp.id}`,
          date: sp.date,
          type: 'DISCOUNT',
          refNo: sp.referenceNo || sp.billNo || 'DISC',
          particulars: `Settlement Discount / छूट: ${sp.notes || ''}`,
          debit: 0,
          credit: 0,
          discount: sp.settlementDiscount,
        });
      }
    });

    // Sort chronologically
    rawRows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Filter by dates if selected
    let filtered = rawRows;
    if (ledgerStartDate) {
      filtered = filtered.filter((r) => r.date >= ledgerStartDate);
    }
    if (ledgerEndDate) {
      filtered = filtered.filter((r) => r.date <= ledgerEndDate);
    }

    // Compute running balance
    let balance = 0;
    const computed = filtered.map((r) => {
      balance = balance + r.debit - r.credit - r.discount;
      return {
        ...r,
        runningBalance: balance,
      };
    });
    // Balances are computed oldest-first; display latest entry first.
    return computed.reverse();
  }, [ledgerSupplier, purchases, supplierPayments, ledgerStartDate, ledgerEndDate]);

  // Export Ledger CSV
  const handleExportLedgerCSV = () => {
    if (!ledgerSupplier || supplierLedgerEntries.length === 0) return;

    const headers = ['Date', 'Type', 'Reference No', 'Particulars', 'Debit (Purchase ₹)', 'Credit (Payment ₹)', 'Discount (₹)', 'Mode', 'Running Balance (₹)'];
    const rows = supplierLedgerEntries.map((r) => [
      r.date,
      r.type,
      `"${r.refNo}"`,
      `"${r.particulars.replace(/"/g, '""')}"`,
      r.debit || 0,
      r.credit || 0,
      r.discount || 0,
      r.mode || '',
      r.runningBalance,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Supplier_Ledger_${ledgerSupplier.name.replace(/\s+/g, '_')}_${getTodayDate()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Open Edit Payment Modal
  const handleOpenEditPayment = (pay: SupplierPayment) => {
    setEditingPayment(pay);
    setEditAmount(pay.amount);
    setEditMode(pay.paymentMode);
    setEditDate(pay.date);
    setEditRef(pay.referenceNo || '');
    setEditDiscount(pay.settlementDiscount || '');
    setEditPurchaseId(
      pay.allocatedBills && pay.allocatedBills.length > 1
        ? '__CURRENT__'
        : pay.allocatedBills?.[0]?.purchaseId || pay.purchaseId || ''
    );
    setEditReason('');
    setEditNotes(pay.notes || '');
    setEditError('');
  };

  // Submit Edit Payment
  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayment || editSavingRef.current) return;
    if (!editReason.trim()) {
      setEditError('बदलाव का कारण (Correction Reason) दर्ज करना अनिवार्य है!');
      return;
    }
    if (Number(editAmount) <= 0) {
      setEditError('Payment amount must be greater than zero.');
      return;
    }

    editSavingRef.current = true;
    setSubmitting(true);
    setEditError('');
    try {
      await editSupplierPayment(
        editingPayment.id,
        {
          amount: Number(editAmount),
          paymentMode: editMode,
          date: editDate,
          referenceNo: editRef.trim(),
          notes: editNotes.trim(),
          settlementDiscount: Number(editDiscount) || 0,
          settlementReason: 'Payment Edit Correction',
          purchaseId: editPurchaseId === '__CURRENT__' ? undefined : editPurchaseId || null,
          preserveExistingAllocations: editPurchaseId === '__CURRENT__',
        },
        editReason.trim()
      );
      setEditingPayment(null);
    } catch (err) {
      const message = (err as any)?.message || 'Payment could not be saved. No changes were saved.';
      setEditError(message);
      console.error(err);
    } finally {
      editSavingRef.current = false;
      setSubmitting(false);
    }
  };

  // Open Delete Payment Modal
  const handleOpenDeletePayment = (pay: SupplierPayment) => {
    setDeletingPayment(pay);
    setDeleteReason('Payment deleted by user');
    setDeleteError('');
  };

  // Confirm Delete Payment
  const handleConfirmDeletePayment = async () => {
    if (!deletingPayment || deleteSavingRef.current) return;
    if (!deleteReason.trim()) {
      setDeleteError('हटाने का कारण दर्ज करें / Enter a reason for the audit history.');
      return;
    }

    deleteSavingRef.current = true;
    setSubmitting(true);
    setDeleteError('');
    try {
      await deleteSupplierPayment(deletingPayment.id, deleteReason.trim());
      setDeletingPayment(null);
    } catch (err) {
      setDeleteError((err as any)?.message || 'Payment could not be deleted. No changes were saved.');
      console.error(err);
    } finally {
      deleteSavingRef.current = false;
      setSubmitting(false);
    }
  };

  // Execute Cleanup & Reconciliation (Only runs upon explicit approval in UI!)
  const handleExecuteCleanup = async () => {
    setSubmitting(true);
    try {
      const res = await cleanupSupplierPaymentsAndReconcile();
      setShowCleanupConfirmModal(false);
      setCleanupSuccessMessage(
        `सफलतापूर्वक ${res.deletedCount} पुराने भुगतान हटाए गए। सभी ${res.reconciledSuppliers} सप्लायर के बकाये को कुल ${res.updatedBills} खरीद बिलों के आधार पर रीकंसाइल कर दिया गया है!`
      );
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Truck className="w-6 h-6 text-emerald-800" />
            <span>Supplier Master & Vendor Payments / सप्लायर व भुगतान प्रबंधन</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            सप्लायर खाता बही, बिल-वार भुगतान आवंटन, पेशगी (Advance) व ऑडिट ट्रेल
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add Supplier / नया सप्लायर</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Total Suppliers / कुल सप्लायर</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{suppliers.length}</div>
          <div className="text-[11px] text-emerald-800 font-semibold mt-1">
            Registered Vendors / पंजीकृत विक्रेता
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <div className="text-xs font-semibold text-slate-500">Total Material Purchased / कुल खरीद</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{formatINR(totalPurchased)}</div>
          <div className="text-[11px] text-slate-500 mt-1">Paid: {formatINR(totalPaid)}</div>
        </div>

        <div className="bg-gradient-to-tr from-amber-50 to-amber-100/60 rounded-2xl p-4 border border-amber-200 shadow-xs">
          <div className="text-xs font-bold text-amber-900">Total Payables / कुल देय बकाया</div>
          <div className="text-2xl font-extrabold text-amber-800 mt-1">{formatINR(totalBalanceDue)}</div>
          <div className="text-[11px] text-amber-900 font-medium mt-1">
            सप्लायर को चुकाने योग्य शेष
          </div>
        </div>

        <div className="bg-emerald-50/80 rounded-2xl p-4 border border-emerald-200 shadow-xs">
          <div className="text-xs font-bold text-emerald-900">Advance Balance / पेशगी जमा</div>
          <div className="text-2xl font-extrabold text-emerald-800 mt-1">{formatINR(totalAdvance)}</div>
          <div className="text-[11px] text-emerald-900 font-medium mt-1">
            बिना बिल का एडवांस भुगतान
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex max-w-full overflow-x-auto border-b border-slate-200 gap-2 pb-1">
        <button
          type="button"
          onClick={() => setActiveTab('accounts')}
          className={`shrink-0 pb-3 px-4 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'accounts'
              ? 'border-emerald-700 text-emerald-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>1. सप्लायर सूची व खाता ({suppliers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payments')}
          className={`shrink-0 pb-3 px-4 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'payments'
              ? 'border-emerald-700 text-emerald-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>2. भुगतान रजिस्टर व इतिहास ({supplierPayments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cleanup_preview')}
          className={`shrink-0 pb-3 px-4 text-xs sm:text-sm font-extrabold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'cleanup_preview'
              ? 'border-amber-600 text-amber-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RotateCcw className="w-4 h-4 text-amber-600" />
          <span>3. भुगतान डेटा रीसेट व मिलान पूर्वावलोकन</span>
          {supplierPayments.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
              {supplierPayments.length} Entries
            </span>
          )}
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: SUPPLIERS & ACCOUNTS LIST                              */}
      {/* ============================================================== */}
      {activeTab === 'accounts' && (
        <div className="space-y-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="सप्लायर का नाम, फोन या शहर खोजें..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
            />
          </div>

          {/* Supplier Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredSuppliers.map((supp) => {
              const suppPurchases = purchases.filter(
                (p) =>
                  p.supplierId === supp.id ||
                  (p.vendorName && p.vendorName.toLowerCase().includes(supp.name.toLowerCase()))
              );
              const unpaidBills = suppPurchases.filter((p) => p.paymentStatus !== 'PAID');

              return (
                <div
                  key={supp.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:border-emerald-300 transition-all flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                          <span>{supp.name}</span>
                          {supp.name.includes('मयंक') && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Primary
                            </span>
                          )}
                        </h3>
                        {supp.location && (
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 text-slate-400" />
                            <span>{supp.location}</span>
                          </p>
                        )}
                      </div>

                      <div className="text-right">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">बकाया / Balance Due</div>
                        <div
                          className={`text-base font-extrabold ${
                            supp.balanceDue > 0 ? 'text-amber-800' : 'text-emerald-800'
                          }`}
                        >
                          {formatINR(supp.balanceDue)}
                        </div>
                        {supp.advanceBalance !== undefined && supp.advanceBalance > 0 && (
                          <div className="text-[10px] text-emerald-700 font-bold">
                            Advance: {formatINR(supp.advanceBalance)}
                          </div>
                        )}
                      </div>
                    </div>

                    {supp.phone && (
                      <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-2.5 py-1 rounded-lg w-fit">
                        <Phone className="w-3 h-3 text-emerald-700" />
                        <span className="font-semibold">{supp.phone}</span>
                      </div>
                    )}

                    {/* Summary row */}
                    <div className="mt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-xl text-xs">
                      <div>
                        <span className="text-slate-500 text-[10px] block">Total Billed:</span>
                        <div className="font-bold text-slate-900">{formatINR(supp.totalPurchased)}</div>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] block">Total Paid:</span>
                        <div className="font-bold text-emerald-800">{formatINR(supp.totalPaid)}</div>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] block">Unpaid Bills:</span>
                        <div className="font-bold text-amber-800">{unpaidBills.length} Bills</div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleOpenLedger(supp)}
                      className="py-2 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 active:scale-95 text-slate-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      title="View Supplier Ledger / खाता बही"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-emerald-800" />
                      <span>खाता / Statement</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenPayment(supp)}
                      className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                    >
                      <DollarSign className="w-3.5 h-3.5" />
                      <span>भुगतान करें / Pay</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditSupplier(supp)}
                      className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                      title="Edit Supplier Profile"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: PAYMENT OUT REGISTER & HISTORY                         */}
      {/* ============================================================== */}
      {activeTab === 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-800" />
                <span>सप्लायर भुगतान रजिस्टर (Vendor Payment Out History)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                सभी दर्ज भुगतानों की सूची, बिल आवंटन, संपादन (Edit) व निरस्तीकरण (Audit Trail)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">दिनांक / Date</th>
                  <th className="py-3 px-4">सप्लायर / Supplier</th>
                  <th className="py-3 px-4">बिल नंबर / Allocation</th>
                  <th className="py-3 px-4">माध्यम / Mode</th>
                  <th className="py-3 px-4">Ref #</th>
                  <th className="py-3 px-4 text-right">भुगतान राशि (₹)</th>
                  <th className="py-3 px-4 text-right">छूट (₹)</th>
                  <th className="py-3 px-4 text-center">स्थिति / Status</th>
                  <th className="py-3 px-4 text-center">क्रियाएं / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {supplierPayments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-700">
                      {formatDate(pay.date)}
                    </td>
                    <td className="py-3 px-4 font-extrabold text-slate-900">
                      {pay.supplierName}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {pay.isAdvance ? (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 font-bold text-[10px]">
                          Advance / पेशगी
                        </span>
                      ) : pay.billNo ? (
                        <span className="font-mono font-bold text-slate-800">#{pay.billNo}</span>
                      ) : pay.allocatedBills && pay.allocatedBills.length > 0 ? (
                        <span className="text-[11px] font-semibold text-emerald-800">
                          {pay.allocatedBills.length} Bills Allocated
                        </span>
                      ) : (
                        <span className="text-slate-400">On-Account</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 font-bold text-[10px]">
                        {pay.paymentMode}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {pay.referenceNo || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900 text-sm">
                      {formatINR(pay.amount)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-800">
                      {pay.settlementDiscount ? formatINR(pay.settlementDiscount) : '—'}
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          pay.status === 'REVERSED'
                            ? 'bg-red-100 text-red-800'
                            : pay.status === 'CORRECTED'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {pay.status === 'REVERSED' && pay.auditTrail?.[pay.auditTrail.length - 1]?.action === 'DELETION'
                          ? 'DELETED'
                          : pay.status || 'ACTIVE'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        {pay.status !== 'REVERSED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEditPayment(pay)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                              title="Edit / Correct Payment Entry"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDeletePayment(pay)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-red-100 text-red-600 cursor-pointer"
                              title="Delete / Reverse Payment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}

                {supplierPayments.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      कोई भुगतान दर्ज नहीं है / No payments recorded yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: EXISTING PAYMENT CLEANUP PREVIEW & RECONCILIATION       */}
      {/* ============================================================== */}
      {activeTab === 'cleanup_preview' && (
        <div className="space-y-5 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span className="p-2 rounded-xl bg-amber-100 text-amber-900">
                  <RotateCcw className="w-5 h-5 text-amber-700" />
                </span>
                <div>
                  <h3 className="font-extrabold text-lg text-slate-900">
                    पुराना भुगतान रीसेट व सप्लायर खाता मिलान (Cleanup & Reconciliation Preview)
                  </h3>
                  <p className="text-xs text-slate-500">
                    खरीद बिल (Purchase Invoices) 100% सुरक्षित रहेंगे। केवल पूर्व भुगतान प्रविष्टियां हटाकर बकाये का सटीक मिलान होगा।
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCleanupConfirmModal(true)}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>स्वीकृत रीसेट लागू करें / Execute Approved Cleanup</span>
            </button>
          </div>

          {cleanupSuccessMessage && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{cleanupSuccessMessage}</span>
            </div>
          )}

          {/* Safety Checklist Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl">
              <span className="text-slate-500 text-xs block">हटाए जाने वाले भुगतान:</span>
              <div className="text-xl font-black text-amber-800 mt-1">{supplierPayments.length} प्रविष्टियां</div>
              <span className="text-[11px] text-slate-400">Total Supplier Payment Records</span>
            </div>

            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-2xl">
              <span className="text-emerald-900 text-xs font-semibold block">सुरक्षित खरीद बिल (Preserved):</span>
              <div className="text-xl font-black text-emerald-800 mt-1">{purchases.length} Purchase Bills</div>
              <span className="text-[11px] text-emerald-700">Zero bills will be deleted</span>
            </div>

            <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl">
              <span className="text-blue-900 text-xs font-semibold block">पुनर्गणना योग्य सप्लायर:</span>
              <div className="text-xl font-black text-blue-800 mt-1">{suppliers.length} सप्लायर खाते</div>
              <span className="text-[11px] text-blue-700">Exact reconciliation by retained bills</span>
            </div>
          </div>

          {/* List of Supplier Payments to be deleted */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-3 bg-slate-50 font-bold text-xs text-slate-700 border-b border-slate-200 flex justify-between items-center">
              <span>हटाए जाने वाले भुगतानों की पूरी सूची (List of Payments to be Cleared):</span>
              <span className="text-slate-500 font-semibold">{supplierPayments.length} Items</span>
            </div>
            <div className="overflow-x-auto max-h-60">
              <table className="w-full text-left text-xs">
                <thead className="bg-white border-b border-slate-100 text-slate-500 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3">Bill #</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Discount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {supplierPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 px-3">{formatDate(p.date)}</td>
                      <td className="py-2 px-3 font-bold">{p.supplierName}</td>
                      <td className="py-2 px-3 font-mono">{p.billNo || '—'}</td>
                      <td className="py-2 px-3">{p.paymentMode}</td>
                      <td className="py-2 px-3 text-right font-black">{formatINR(p.amount)}</td>
                      <td className="py-2 px-3 text-right">{p.settlementDiscount ? formatINR(p.settlementDiscount) : '—'}</td>
                    </tr>
                  ))}
                  {supplierPayments.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        कोई पुरानी भुगतान प्रविष्टि नहीं है। खाता पूरी तरह स्वच्छ है।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Reconciled Balances Preview */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-3 bg-slate-50 font-bold text-xs text-slate-700 border-b border-slate-200">
              रीसेट के पश्चात प्रत्येक सप्लायर का नया बकाया (New Reconciled Balance Due Preview):
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white border-b border-slate-100 text-slate-500 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3">Supplier Name</th>
                    <th className="py-2.5 px-3 text-center">Retained Bills Count</th>
                    <th className="py-2.5 px-3 text-right">Total Billed (₹)</th>
                    <th className="py-2.5 px-3 text-right">Opening Balance (₹)</th>
                    <th className="py-2.5 px-3 text-right text-emerald-900 font-bold">New Balance Due (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {suppliers.map((s) => {
                    const suppPurchases = purchases.filter(
                      (p) =>
                        p.supplierId === s.id ||
                        (p.vendorName && p.vendorName.toLowerCase().includes(s.name.toLowerCase()))
                    );
                    const totalBilled = suppPurchases.reduce((sum, p) => sum + (p.finalPayable || p.totalAmount), 0);
                    const openBal = s.openingBalance || 0;
                    const newDue = totalBilled + openBal;

                    return (
                      <tr key={s.id}>
                        <td className="py-2.5 px-3 font-bold text-slate-900">{s.name}</td>
                        <td className="py-2.5 px-3 text-center">{suppPurchases.length} Bills</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatINR(totalBilled)}</td>
                        <td className="py-2.5 px-3 text-right">{formatINR(openBal)}</td>
                        <td className="py-2.5 px-3 text-right font-black text-amber-800 text-sm">
                          {formatINR(newDue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MAKE VENDOR PAYMENT MODAL                                      */}
      {/* ============================================================== */}
      {showPaymentModal && selectedSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowPaymentModal(false)}
          />
          <div className="relative bg-white rounded-3xl max-w-xl w-full shadow-2xl p-5 sm:p-6 z-10 max-h-[92vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-emerald-800" />
                  <span>सप्लायर भुगतान (Make Vendor Payment)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  सप्लायर: <strong className="text-slate-800">{selectedSupplier.name}</strong> • वर्तमान बकाया: <strong className="text-amber-800">{formatINR(selectedSupplier.balanceDue)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Payment Type Switcher Tabs */}
            <div className="flex rounded-xl bg-slate-100 p-1 mt-4">
              <button
                type="button"
                onClick={() => setPaymentType('SPECIFIC')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  paymentType === 'SPECIFIC'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                विशिष्ट बिल आवंटन (Specific Bills)
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('ADVANCE')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  paymentType === 'ADVANCE'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                अग्रिम पेशगी (Advance On-Account)
              </button>
              <button
                type="button"
                onClick={() => setPaymentType('FIFO')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  paymentType === 'FIFO'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                स्वतः आवंटन (FIFO Auto)
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="space-y-4 pt-4 overflow-y-auto flex-1 pr-1">
              {/* Payment Amount */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Payment Amount / भुगतान राशि (₹) *
                </label>
                <input
                  type="number"
                  required
                  step="any"
                  min="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="राशि दर्ज करें"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-black text-slate-900 focus:ring-2 focus:ring-emerald-700 outline-none"
                />
              </div>

              {/* Specific Bill Allocation Table */}
              {paymentType === 'SPECIFIC' && (
                <div className="border border-slate-200 rounded-2xl p-3 bg-slate-50 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold uppercase tracking-wider text-slate-700">
                      भुगतान आवंटित करने हेतु बिल चुनें:
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {allocations.filter((a) => a.selected).length} Selected
                    </span>
                  </div>

                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {allocations.map((alloc, idx) => (
                      <div
                        key={alloc.purchaseId}
                        className={`p-2.5 rounded-xl border transition-all text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 ${
                          alloc.selected
                            ? 'bg-white border-emerald-300 shadow-xs'
                            : 'bg-slate-100/60 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={alloc.selected}
                            onChange={() => handleToggleBillAlloc(idx)}
                            className="w-4 h-4 rounded text-emerald-700 cursor-pointer"
                          />
                          <div>
                            <span className="font-mono font-bold text-slate-900">#{alloc.billNo}</span>
                            <span className="text-slate-400 ml-1.5">{formatDate(alloc.date)}</span>
                            <div className="text-[10px] text-slate-500">
                              कुल: {formatINR(alloc.billTotal)} • शेष: <strong className="text-amber-800">{formatINR(alloc.balanceDue)}</strong>
                            </div>
                          </div>
                        </div>

                        {alloc.selected && (
                          <div className="flex items-center gap-2 w-full sm:w-auto">
                            <div className="flex-1 sm:w-28">
                              <span className="text-[9px] text-slate-400 block">Allocate ₹</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max={alloc.balanceDue}
                                value={alloc.allocatedAmount}
                                onChange={(e) => handleAllocChange(idx, Number(e.target.value))}
                                className="w-full px-2 py-1 rounded-lg border border-slate-300 font-bold text-xs"
                              />
                            </div>
                            <div className="flex-1 sm:w-24">
                              <span className="text-[9px] text-slate-400 block">Disc ₹</span>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={alloc.settlementDiscount}
                                onChange={(e) => handleAllocDiscountChange(idx, Number(e.target.value))}
                                className="w-full px-2 py-1 rounded-lg border border-emerald-300 font-bold text-xs text-emerald-900"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}

                    {allocations.length === 0 && (
                      <div className="py-4 text-center text-slate-400 text-xs">
                        इस सप्लायर का कोई बकाया बिल नहीं है। आप अग्रिम पेशगी (Advance) दर्ज कर सकते हैं।
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Date & Payment Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Date / तारीख
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-700 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode / माध्यम
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white focus:ring-2 focus:ring-emerald-700 outline-none"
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
                    Ref # / UTR
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. UPI Ref / Cheque No"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Notes / विवरण
                  </label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="टिप्पणी"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium outline-none"
                  />
                </div>
              </div>

              {/* Settlement Discount (for FIFO or General mode) */}
              {paymentType !== 'SPECIFIC' && (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <Percent className="w-3.5 h-3.5 text-emerald-800" />
                      <span>सप्लायर छूट / डिस्काउंट (वैकल्पिक)</span>
                    </label>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={settlementDiscount}
                    onChange={(e) => setSettlementDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="छूट राशि ₹"
                    className="w-full px-3 py-2 bg-white rounded-xl border border-emerald-300 text-xs font-bold text-emerald-900 outline-none"
                  />
                </div>
              )}

              {/* Modal Buttons */}
              <div className="flex gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  रद्द करें / Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'सहेज रहे हैं...' : 'भुगतान दर्ज करें / Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SUPPLIER LEDGER STATEMENT MODAL                                */}
      {/* ============================================================== */}
      {showLedgerModal && ledgerSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowLedgerModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-4xl w-full shadow-2xl p-5 sm:p-7 z-10 max-h-[94vh] flex flex-col my-auto border border-slate-100 animate-in zoom-in-95">
            {/* Toolbar */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 print:hidden">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-emerald-800" />
                <span>Supplier Account Statement / सप्लायर खाता बही</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportLedgerCSV}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowLedgerModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Date Range Filter (Print Hidden) */}
            <div className="pt-3 pb-2 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-600 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span>Date Range:</span>
                </span>
                <input
                  type="date"
                  value={ledgerStartDate}
                  onChange={(e) => setLedgerStartDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={ledgerEndDate}
                  onChange={(e) => setLedgerEndDate(e.target.value)}
                  className="px-2 py-1 rounded-lg border border-slate-300 text-xs font-medium"
                />
                {(ledgerStartDate || ledgerEndDate !== getTodayDate()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerStartDate('');
                      setLedgerEndDate(getTodayDate());
                    }}
                    className="text-emerald-700 font-bold hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="text-right text-slate-500 font-medium">
                कुल प्रविष्टियां: <strong className="text-slate-900">{supplierLedgerEntries.length}</strong>
              </div>
            </div>

            {/* Statement Header */}
            <div className="pt-4 pb-3 flex justify-between items-start border-b border-slate-200">
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900 uppercase">
                  {ledgerSupplier.name}
                </h2>
                {ledgerSupplier.location && (
                  <p className="text-xs text-slate-500">{ledgerSupplier.location}</p>
                )}
                {ledgerSupplier.phone && (
                  <p className="text-xs text-slate-500">Phone: {ledgerSupplier.phone}</p>
                )}
              </div>

              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">वर्तमान शुद्ध बकाया / Net Due</span>
                <span className="text-lg font-black text-amber-800">
                  {formatINR(suppliers.find((supplier) => supplier.id === ledgerSupplier.id)?.balanceDue ?? ledgerSupplier.balanceDue)}
                </span>
              </div>
            </div>

            {/* Statement Table */}
            <div className="overflow-y-auto flex-1 pt-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Ref #</th>
                    <th className="py-2.5 px-3">Particulars / विवरण</th>
                    <th className="py-2.5 px-3 text-right">Debit (खरीद ₹)</th>
                    <th className="py-2.5 px-3 text-right">Credit (भुगतान ₹)</th>
                    <th className="py-2.5 px-3 text-right">Discount (₹)</th>
                    <th className="py-2.5 px-3 text-right">Running Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {supplierLedgerEntries.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                        {row.refNo}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800">
                        {row.particulars}
                        {row.mode && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                            {row.mode}
                          </span>
                        )}
                        {row.paymentId && (
                          <span className="ml-2 inline-flex items-center gap-1 align-middle print:hidden">
                            <button
                              type="button"
                              aria-label={`Edit payment ${row.refNo}`}
                              title="Edit Payment"
                              onClick={() => {
                                const payment = supplierPayments.find((candidate) => candidate.id === row.paymentId);
                                if (payment) handleOpenEditPayment(payment);
                              }}
                              className="inline-flex p-1 rounded-md bg-slate-100 hover:bg-emerald-100 text-emerald-800 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete payment ${row.refNo}`}
                              title="Delete Payment"
                              onClick={() => {
                                const payment = supplierPayments.find((candidate) => candidate.id === row.paymentId);
                                if (payment) handleOpenDeletePayment(payment);
                              }}
                              className="inline-flex p-1 rounded-md bg-slate-100 hover:bg-red-100 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-slate-900">
                        {row.debit > 0 ? formatINR(row.debit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-emerald-800">
                        {row.credit > 0 ? formatINR(row.credit) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-900">
                        {row.discount > 0 ? formatINR(row.discount) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-black text-slate-900 whitespace-nowrap">
                        {formatINR(row.runningBalance)}
                      </td>
                    </tr>
                  ))}

                  {supplierLedgerEntries.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        इस अवधि में कोई खाता प्रविष्टि नहीं मिली
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Statement Footer */}
            <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-xs">
              <span className="text-slate-500 font-medium">Karni Productions SweetBox Accounting Statement</span>
              <button
                type="button"
                onClick={() => setShowLedgerModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
              >
                बंद करें / Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* EDIT PAYMENT MODAL                                             */}
      {/* ============================================================== */}
      {editingPayment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => { if (!submitting) setEditingPayment(null); }}
          />
          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-5 sm:p-6 z-10 animate-in zoom-in-95 max-h-[94vh] overflow-y-auto my-auto">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2 mb-2">
              <Edit2 className="w-5 h-5 text-emerald-800" />
              <span>भुगतान प्रविष्टि संपादन (Edit Payment)</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              सप्लायर: <strong>{editingPayment.supplierName}</strong> • मूल राशि: <strong>{formatINR(editingPayment.amount)}</strong>
            </p>

            <form onSubmit={handleSaveEditPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Corrected Amount / संशोधित राशि (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  min="0.01"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-black text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={editMode}
                    onChange={(e) => setEditMode(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="CASH">Cash</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="edit-payment-bill" className="block text-xs font-bold text-slate-700 mb-1">Linked Purchase Bill / खरीद बिल</label>
                <select
                  id="edit-payment-bill"
                  value={editPurchaseId}
                  onChange={(e) => setEditPurchaseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                >
                  {editingPayment.allocatedBills && editingPayment.allocatedBills.length > 1 && (
                    <option value="__CURRENT__">Keep current {editingPayment.allocatedBills.length}-bill allocation</option>
                  )}
                  <option value="">No linked bill / On account</option>
                  {purchases
                    .filter((purchase) =>
                      purchase.supplierId === editingPayment.supplierId ||
                      (purchase.vendorName && purchase.vendorName.toLowerCase().includes(editingPayment.supplierName.toLowerCase()))
                    )
                    .map((purchase) => (
                      <option key={purchase.id} value={purchase.id}>
                        {purchase.billNo || purchase.id} — {formatDate(purchase.date)} — Due {formatINR(purchase.balanceDue)}
                      </option>
                    ))}
                </select>
                {editPurchaseId === '__CURRENT__' && Number(editAmount) !== Number(editingPayment.amount) && (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-800">
                    Choose one purchase bill to change the amount of this multi-bill payment.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Transaction Ref #</label>
                <input
                  type="text"
                  value={editRef}
                  onChange={(e) => setEditRef(e.target.value)}
                  placeholder="Ref / UTR"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono font-medium"
                />
              </div>

              <div>
                <label htmlFor="edit-payment-notes" className="block text-xs font-bold text-slate-700 mb-1">Notes / टिप्पणी</label>
                <textarea
                  id="edit-payment-notes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Payment notes"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  संशोधन का कारण (Mandatory Reason for Audit Trail) *
                </label>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="e.g. बैंक खाते में सही राशि का सुधार"
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 text-xs font-bold text-slate-900"
                />
              </div>

              {editError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {editError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setEditingPayment(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'सहेज रहे हैं...' : 'संशोधन सहेजें / Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DELETE PAYMENT CONFIRMATION MODAL                              */}
      {/* ============================================================== */}
      {deletingPayment && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="delete-payment-title">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => { if (!submitting) setDeletingPayment(null); }}
          />
          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 z-10 animate-in zoom-in-95">
            <h3 id="delete-payment-title" className="text-base sm:text-lg font-extrabold text-red-700 flex items-center gap-2 mb-2">
              <Trash2 className="w-5 h-5 text-red-600" />
              <span>भुगतान प्रविष्टि हटाएं (Delete Payment)?</span>
            </h3>
            <p className="text-xs text-slate-600 mb-4">
              यह भुगतान ({formatINR(deletingPayment.amount)}) सप्लायर <strong>{deletingPayment.supplierName}</strong> के खाते से हटा दिया जाएगा। संबंधित खरीद बिलों और सप्लायर के बकाये को पुनः पूर्ववत (Restored) कर दिया जाएगा।
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  हटाने का कारण / Reason:
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium"
                />
              </div>

              {deleteError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {deleteError}
                </div>
              )}

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setDeletingPayment(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDeletePayment}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'हटा रहे हैं...' : 'हां, हटाएं / Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* CLEANUP EXECUTION APPROVAL MODAL                               */}
      {/* ============================================================== */}
      {showCleanupConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowCleanupConfirmModal(false)}
          />
          <div className="relative bg-white rounded-3xl max-w-lg w-full shadow-2xl p-6 z-10 animate-in zoom-in-95">
            <h3 className="text-base sm:text-lg font-extrabold text-amber-900 flex items-center gap-2 mb-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <span>पुराने भुगतान रीसेट करने की पुष्टि करें (Confirm Cleanup)</span>
            </h3>

            <div className="text-xs text-slate-600 space-y-2 mb-4">
              <p>
                आप कुल <strong className="text-slate-900">{supplierPayments.length} पुरानी भुगतान प्रविष्टियां</strong> हटाने जा रहे हैं ताकि आप नए सिस्टम के अनुसार भुगतान पुनः दर्ज कर सकें।
              </p>
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1 font-semibold text-amber-950">
                <div>✓ सभी <strong>{purchases.length} खरीद बिल</strong> पूरी तरह सुरक्षित रहेंगे।</div>
                <div>✓ सप्लायर बकाये की पुनर्गणना खरीद बिलों के आधार पर की जाएगी।</div>
                <div>✓ ग्राहक, बिक्री, स्टॉक और खर्च में कोई बदलाव नहीं होगा।</div>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowCleanupConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 cursor-pointer"
              >
                रद्द करें / Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleExecuteCleanup}
                className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'प्रक्रिया जारी है...' : 'हां, रीसेट लागू करें / Execute'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* ADD / EDIT SUPPLIER MODAL                                      */}
      {/* ============================================================== */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowAddModal(false)}
          />
          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 z-10 animate-in zoom-in-95">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2 mb-4">
              <Truck className="w-5 h-5 text-emerald-800" />
              <span>{editingSupplier ? 'सप्लायर संपादन / Edit Supplier' : 'नया सप्लायर / Add Supplier'}</span>
            </h3>

            <form onSubmit={handleSaveSupplier} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Supplier Name / सप्लायर का नाम *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. मयंक बाकोलिया"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Location / शहर / पता
                </label>
                <input
                  type="text"
                  placeholder="e.g. सुजानगढ़, चूरू"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mobile / फोन नंबर
                  </label>
                  <input
                    type="tel"
                    placeholder="10 अंक"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Opening Balance (₹)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    placeholder="शुरुआती बकाया"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notes / श्रेणी विवरण
                </label>
                <input
                  type="text"
                  placeholder="कागज़, बोर्ड, पट्टी सप्लायर"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-emerald-700 outline-none"
                />
              </div>

              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  रद्द करें / Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'सहेज रहे हैं...' : 'सहेजें / Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
