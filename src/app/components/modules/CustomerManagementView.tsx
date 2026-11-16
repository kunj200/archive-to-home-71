// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { useState, useMemo } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { buildCustomerLedgerMessage, customerLedgerWhatsAppUrl } from '../../utils/customerLedgerWhatsApp';
import { Customer, Sale, PaymentMethod } from '../../types';
import {
  Users,
  Plus,
  Search,
  Phone,
  MapPin,
  CheckCircle2,
  Clock,
  ArrowDownLeft,
  Edit2,
  Trash2,
  Building,
  Coins,
  MessageSquare,
  PhoneCall,
  BookOpen,
  Printer,
  Download,
  X,
  Percent,
} from 'lucide-react';

export const CustomerManagementView: React.FC = () => {
  const { customers, sales, businessProfile, addCustomer, updateCustomer, deleteCustomer, recordCustomerPayment } =
    useData();

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [ledgerCustomer, setLedgerCustomer] = useState<Customer | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add/Edit Form State
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');

  // Payment Form State
  const [payInvoiceId, setPayInvoiceId] = useState<string>('ALL');
  const [paymentAmount, setPaymentAmount] = useState<number | ''>('');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('UPI');
  const [payDate, setPayDate] = useState(getTodayDate());
  const [settlementDiscount, setSettlementDiscount] = useState<number | ''>('');
  const [settlementReason, setSettlementReason] = useState('Round-off / ग्राहक छूट');
  const [payRef, setPayRef] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [paymentError, setPaymentError] = useState('');

  const resetForm = () => {
    setName('');
    setShopName('');
    setPhone('');
    setCity('');
    setAddress('');
    setGstin('');
    setEditingCustomer(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setShowAddModal(true);
  };

  const handleOpenEdit = (c: Customer) => {
    setEditingCustomer(c);
    setName(c.name);
    setShopName(c.shopName || '');
    setPhone(c.phone);
    setCity(c.city || '');
    setAddress(c.address || '');
    setGstin(c.gstin || '');
    setShowAddModal(true);
  };

  const handleOpenPayment = (c: Customer) => {
    setSelectedCustomer(c);
    setPayInvoiceId('ALL');
    setPaymentAmount(c.balanceDue > 0 ? c.balanceDue : '');
    setPaymentMode('UPI');
    setPayDate(getTodayDate());
    setSettlementDiscount('');
    setSettlementReason('Round-off / ग्राहक छूट');
    setPayRef('');
    setPaymentNotes('');
    setPaymentError('');
    setShowPaymentModal(true);
  };

  const handleSelectInvoiceInPayment = (invId: string) => {
    setPayInvoiceId(invId);
    if (invId === 'ALL') {
      if (selectedCustomer) {
        setPaymentAmount(selectedCustomer.balanceDue > 0 ? selectedCustomer.balanceDue : '');
      }
    } else {
      const inv = sales.find((s) => s.id === invId);
      if (inv) {
        const remaining = inv.balanceDue !== undefined ? inv.balanceDue : (inv.finalPayable || inv.totalAmount) - (inv.amountPaid || 0);
        setPaymentAmount(remaining > 0 ? remaining : '');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) return;

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        shopName: shopName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address: address.trim(),
        gstin: gstin.trim(),
        totalBilled: editingCustomer ? editingCustomer.totalBilled : 0,
        totalPaid: editingCustomer ? editingCustomer.totalPaid : 0,
        balanceDue: editingCustomer ? editingCustomer.balanceDue : 0,
        totalDiscountsAllowed: editingCustomer ? (editingCustomer.totalDiscountsAllowed || 0) : 0,
        advanceBalance: editingCustomer ? (editingCustomer.advanceBalance || 0) : 0,
      };

      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, payload);
      } else {
        await addCustomer(payload);
      }

      setShowAddModal(false);
      resetForm();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;

    const numericAmount = Number(paymentAmount) || 0;
    const numericDiscount = Number(settlementDiscount) || 0;
    if (numericAmount <= 0 && numericDiscount <= 0) return;

    setSubmitting(true);
    setPaymentError('');
    try {
      await recordCustomerPayment(
        selectedCustomer.id,
        numericAmount,
        paymentMode,
        {
          saleId: payInvoiceId !== 'ALL' ? payInvoiceId : undefined,
          settlementDiscount: numericDiscount,
          settlementReason: settlementReason.trim(),
          referenceNo: payRef.trim(),
          notes: paymentNotes.trim(),
          date: payDate,
        }
      );
      setShowPaymentModal(false);
      setSelectedCustomer(null);
    } catch (err: any) {
      console.error(err);
      setPaymentError(err?.message || 'Could not record this receipt. No payment was saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenLedger = (c: Customer) => {
    setLedgerCustomer(c);
    setShowLedgerModal(true);
  };

  // Compile full ledger entries for ledgerCustomer
  const customerLedgerEntries = useMemo(() => {
    if (!ledgerCustomer) return [];

    const custSales = sales.filter(
      (s) =>
        s.customerId === ledgerCustomer.id ||
        (s.customerName && s.customerName.toLowerCase().includes(ledgerCustomer.name.toLowerCase()))
    );

    interface CustomerLedgerRow {
      id: string;
      date: string;
      type: 'INVOICE' | 'PAYMENT' | 'DISCOUNT';
      refNo: string;
      particulars: string;
      debit: number; // Invoice amount (increases customer dues)
      credit: number; // Payment received (decreases customer dues)
      discount: number; // Discount conceded (decreases customer dues)
      mode?: string;
      notes?: string;
      runningBalance: number;
    }

    const rawRows: Omit<CustomerLedgerRow, 'runningBalance'>[] = [];

    custSales.forEach((s) => {
      const gross = s.grossAmount || s.subtotal || s.totalAmount;
      const initialDisc = s.totalDiscount !== undefined ? s.totalDiscount : (s.discount || 0);
      const invoicePayable = s.finalPayable || s.totalAmount;

      rawRows.push({
        id: `inv_${s.id}`,
        date: s.date,
        type: 'INVOICE',
        refNo: s.invoiceNo || 'INV',
        particulars: `Sales Invoice: ${s.items?.length || 1} Box Items ${initialDisc > 0 ? `(Gross ₹${gross} - Disc ₹${initialDisc})` : ''}`,
        debit: invoicePayable,
        credit: 0,
        discount: 0,
        notes: s.notes,
      });

      // Add Payments linked to this invoice
      if (s.payments && s.payments.length > 0) {
        s.payments.forEach((pay) => {
          rawRows.push({
            id: `pay_${pay.id}`,
            date: pay.date,
            type: 'PAYMENT',
            refNo: pay.referenceNo || s.invoiceNo || 'PAY',
            particulars: `Payment Received for Inv #${s.invoiceNo || ''}`,
            debit: 0,
            credit: pay.amount,
            discount: 0,
            mode: pay.paymentMode,
            notes: pay.notes,
          });
        });
      }

      // Add Settlement Discounts
      if (s.settlementDiscounts && s.settlementDiscounts.length > 0) {
        s.settlementDiscounts.forEach((disc) => {
          rawRows.push({
            id: `disc_${disc.id}`,
            date: disc.date,
            type: 'DISCOUNT',
            refNo: s.invoiceNo || 'DISC',
            particulars: `Settlement Discount / दी गई छूट: ${disc.reason || ''}`,
            debit: 0,
            credit: 0,
            discount: disc.amount,
            notes: disc.reason,
          });
        });
      }
    });

    rawRows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    let balance = 0;
    const computedRows: CustomerLedgerRow[] = rawRows.map((r) => {
      balance = balance + r.debit - r.credit - r.discount;
      return {
        ...r,
        runningBalance: balance,
      };
    });

    // Balances are computed oldest-first; display latest entry first.
    return computedRows.reverse();
  }, [ledgerCustomer, sales]);

  // Export Customer Ledger CSV
  const handleExportCSV = () => {
    if (!ledgerCustomer || customerLedgerEntries.length === 0) return;

    const headers = ['Date', 'Type', 'Reference No', 'Particulars', 'Debit (Sales ₹)', 'Credit (Received ₹)', 'Discount (₹)', 'Mode', 'Running Balance (₹)'];
    const rows = customerLedgerEntries.map((r) => [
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
    link.setAttribute('download', `Customer_Ledger_${ledgerCustomer.name.replace(/\s+/g, '_')}_${getTodayDate()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintLedger = () => {
    window.print();
  };

  const handleWhatsAppLedger = () => {
    if (!ledgerCustomer) return;
    try {
      const message = buildCustomerLedgerMessage(
        ledgerCustomer,
        customerLedgerEntries,
        businessProfile?.businessName || 'Karni Productions',
      );
      window.open(customerLedgerWhatsAppUrl(ledgerCustomer.phone, message), '_blank', 'noopener,noreferrer');
    } catch (error: any) {
      window.alert(error?.message || 'Could not prepare WhatsApp ledger.');
    }
  };

  // Filter customers
  const filteredCustomers = customers.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.shopName && c.shopName.toLowerCase().includes(q)) ||
      c.phone.includes(q) ||
      (c.city && c.city.toLowerCase().includes(q))
    );
  });

  const totalOutstanding = customers.reduce((sum, c) => sum + (c.balanceDue || 0), 0);
  const totalBilled = customers.reduce((sum, c) => sum + (c.totalBilled || 0), 0);
  const totalReceived = customers.reduce((sum, c) => sum + (c.totalPaid || 0), 0);
  const totalDiscountsAllowed = customers.reduce((sum, c) => sum + (c.totalDiscountsAllowed || 0), 0);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-800" />
            <span>Customer Management & Khata / ग्राहक खाता बही</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            मिठाई दुकानें, हलवाई, उधारी (खाता बही), भुगतान रसीद व छूट प्रबंधन
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ Add Customer / नया ग्राहक जोड़ें</span>
        </button>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Clients</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{customers.length}</div>
          <div className="text-[10px] text-slate-400">दर्ज मिठाई दुकानें</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Billed</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{formatINR(totalBilled)}</div>
          <div className="text-[10px] text-emerald-800 font-semibold">Received: {formatINR(totalReceived)}</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Outstanding (उधारी)</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">{formatINR(totalOutstanding)}</div>
          <div className="text-[10px] text-amber-700 font-semibold">मार्केट से वसूलने योग्य</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Discounts Allowed (छूट)</div>
          <div className="text-lg font-black text-indigo-700 mt-0.5">
            {formatINR(totalDiscountsAllowed)}
          </div>
          <div className="text-[10px] text-slate-400">ग्राहकों को दी गई कुल छूट</div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer, sweet shop name, phone or city / ग्राहक या दुकान खोजें..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
        />
      </div>

      {/* Customer Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredCustomers.map((c) => (
          <div
            key={c.id}
            className={`bg-white rounded-3xl p-5 border transition-all shadow-xs flex flex-col justify-between ${
              c.balanceDue > 0
                ? 'border-amber-200 hover:border-amber-400'
                : 'border-slate-200/80 hover:border-emerald-300'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                  {c.city || 'Local Client'}
                </span>

                {c.balanceDue > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>उधारी: {formatINR(c.balanceDue)}</span>
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>खाता साफ (Nil)</span>
                  </span>
                )}
              </div>

              <h3 className="font-extrabold text-base text-slate-900 mt-2.5 leading-snug">
                {c.shopName || c.name}
              </h3>
              {c.shopName && c.name && (
                <p className="text-xs text-slate-500 font-medium">Owner: {c.name}</p>
              )}

              <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="font-mono font-bold text-slate-900">{c.phone}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`tel:${c.phone}`}
                      className="p-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      title="Call Customer"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        const rawPhone = c.phone.replace(/[^0-9]/g, '');
                        const ph = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
                        const msg = `नमस्ते ${c.name} जी,\nकरणी प्रोडक्शन्स, तालछापर (मो: 8955969219)।${
                          c.balanceDue > 0 ? `\nआपके खाते में बकाया राशि: ${formatINR(c.balanceDue)} है।` : ''
                        }`;
                        window.open(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`, '_blank');
                      }}
                      className="p-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      title="Chat on WhatsApp"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {c.address && (
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{c.address}</span>
                  </div>
                )}
                {c.gstin && (
                  <div className="text-[10px] font-mono text-slate-400 pt-0.5">
                    GSTIN: {c.gstin}
                  </div>
                )}
              </div>

              {/* Khatta Summary Bar */}
              <div className="mt-4 p-3 rounded-2xl bg-slate-50 border border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">
                    Billed
                  </span>
                  <span className="font-extrabold text-slate-900">
                    {formatINR(c.totalBilled)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">
                    Paid
                  </span>
                  <span className="font-extrabold text-emerald-800">
                    {formatINR(c.totalPaid)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">
                    Discounts
                  </span>
                  <span className="font-extrabold text-indigo-700">
                    {formatINR(c.totalDiscountsAllowed || 0)}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 flex-1">
                <button
                  type="button"
                  onClick={() => handleOpenLedger(c)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                  title="View Ledger"
                >
                  <BookOpen className="w-3.5 h-3.5 text-emerald-800" />
                  <span>खाता बही</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenPayment(c)}
                  className="flex-1 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                >
                  <Coins className="w-3.5 h-3.5 text-emerald-300" />
                  <span>जमा लें / Receive</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(c)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                  title="Edit"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Delete customer "${c.name}"?`)) {
                      deleteCustomer(c.id);
                    }
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <h3 className="font-black text-lg text-slate-900 mb-1">
              {editingCustomer ? 'Edit Customer / ग्राहक विवरण बदलें' : 'Add New Customer / नया ग्राहक जोड़ें'}
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              Sweet Shop, Retailer, Wholesale Trader or Party
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Owner / Contact Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ramesh Chandra"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Sweet Shop / Firm Name
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Bikaner Sweets & Namkeen"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Phone / Mobile *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98290XXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    City / शहर
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Sujangarh / Churu"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Shop Address / पता
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Station Road, Near Clock Tower"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  GSTIN Number (Optional)
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  placeholder="08AAAAA0000A1Z5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none uppercase"
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Customer / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Receipt Modal */}
      {showPaymentModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowPaymentModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-lg w-full shadow-2xl p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Coins className="w-5 h-5 text-emerald-800" />
                <span>Receive Payment / ग्राहक से भुगतान प्राप्त करें</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mt-2 mb-4">
              ग्राहक: <strong className="text-slate-800">{selectedCustomer.shopName || selectedCustomer.name}</strong> ({selectedCustomer.city || 'स्थानीय'})
            </p>

            <form onSubmit={handleConfirmPayment} className="space-y-4">
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-amber-900">कुल देय उधारी (Current Outstanding):</span>
                <span className="font-extrabold text-amber-800 text-base">
                  {formatINR(selectedCustomer.balanceDue)}
                </span>
              </div>

              {/* Invoice Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Select Invoice / किस बिल की उधारी जमा करनी है?
                </label>
                <select
                  value={payInvoiceId}
                  onChange={(e) => handleSelectInvoiceInPayment(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-emerald-700 outline-none"
                >
                  <option value="ALL">सामान्य खाता जमा (General Payment across all invoices)</option>
                  {sales
                    .filter(
                      (s) =>
                        (s.customerId === selectedCustomer.id ||
                          (s.customerName && s.customerName.toLowerCase().includes(selectedCustomer.name.toLowerCase()))) &&
                        s.paymentStatus !== 'PAID'
                    )
                    .map((s) => {
                      const remaining = s.balanceDue !== undefined ? s.balanceDue : (s.finalPayable || s.totalAmount) - (s.amountPaid || 0);
                      return (
                        <option key={s.id} value={s.id}>
                          {s.invoiceNo} ({formatDate(s.date)}) — शेष: {formatINR(remaining)}
                        </option>
                      );
                    })}
                </select>
              </div>

              {/* Payment Amount */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Amount Received / प्राप्त नकद या बैंक राशि (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={paymentAmount}
                  onChange={(e) =>
                    setPaymentAmount(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  placeholder="₹ Amount"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {/* Settlement Discount */}
              <div className="bg-indigo-50/70 p-3.5 rounded-2xl border border-indigo-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-indigo-950 flex items-center gap-1.5">
                    <Percent className="w-3.5 h-3.5 text-indigo-700" />
                    <span>ग्राहक छूट / डिस्काउंट (Customer Settlement Discount)</span>
                  </label>
                  <span className="text-[10px] font-semibold text-indigo-800 bg-white px-2 py-0.5 rounded-full border border-indigo-200">
                    बिक्री छूट दर्ज होगी
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={settlementDiscount}
                    onChange={(e) => setSettlementDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="छूट राशि ₹ (e.g. 50)"
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-xl text-xs font-bold text-indigo-900 focus:ring-2 focus:ring-indigo-700 outline-none"
                  />
                  <input
                    type="text"
                    value={settlementReason}
                    onChange={(e) => setSettlementReason(e.target.value)}
                    placeholder="छूट का कारण"
                    className="w-full px-3 py-2 bg-white border border-indigo-300 rounded-xl text-xs font-medium text-slate-800 focus:ring-2 focus:ring-indigo-700 outline-none"
                  />
                </div>
                <p className="text-[11px] text-indigo-900">
                  यह छूट ग्राहक की उधारी से कम हो जाएगी और सेल्स डिस्काउंट के रूप में दर्ज होगी।
                </p>
              </div>

              {/* Date & Payment Mode */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Receipt Date / दिनांक
                  </label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as any)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="UPI">UPI / Google Pay / PhonePe (Bank)</option>
                    <option value="CASH">Cash / नकद (रोकड़)</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT / RTGS</option>
                    <option value="CHEQUE">Cheque / चेक</option>
                    <option value="OTHER">Other / अन्य</option>
                  </select>
                </div>
              </div>

              {/* Reference ID & Notes */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Ref / Txn ID
                  </label>
                  <input
                    type="text"
                    placeholder="UPI Ref / Cheque No"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Notes / टिप्पणी
                  </label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="e.g. Received full settlement"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Live Settlement Breakdown */}
              <div className="bg-slate-100/90 p-3.5 rounded-2xl text-xs space-y-1.5 border border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>प्राप्त राशि (Actual Cash/Bank Received):</span>
                  <span className="font-bold text-slate-900">{formatINR(Number(paymentAmount) || 0)}</span>
                </div>
                <div className="flex justify-between text-indigo-800">
                  <span>दी गई छूट (Discount Allowed):</span>
                  <span className="font-bold">+{formatINR(Number(settlementDiscount) || 0)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-extrabold pt-1.5 border-t border-slate-200">
                  <span>ग्राहक खाते से कम होने वाली कुल उधारी:</span>
                  <span className="text-emerald-800">{formatINR((Number(paymentAmount) || 0) + (Number(settlementDiscount) || 0))}</span>
                </div>
                <div className="flex justify-between text-amber-900 font-semibold pt-1">
                  <span>शेष बकाया (Remaining Balance):</span>
                  <span>{formatINR(Math.max(0, selectedCustomer.balanceDue - ((Number(paymentAmount) || 0) + (Number(settlementDiscount) || 0))))}</span>
                </div>
              </div>

              {paymentError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {paymentError}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPaymentModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Recording...' : 'Save Receipt / जमा पर्ची दर्ज करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Ledger Modal */}
      {showLedgerModal && ledgerCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setShowLedgerModal(false)}
          />
          <div className="relative bg-white rounded-3xl max-w-4xl w-full shadow-2xl p-6 z-10 animate-in zoom-in-95 max-h-[92vh] overflow-y-auto print:max-w-none print:shadow-none print:p-0">
            {/* Modal Header */}
            <div className="flex items-start justify-between pb-4 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-extrabold text-slate-900">
                    {ledgerCustomer.shopName || ledgerCustomer.name} — ग्राहक खाता बही
                  </h3>
                  {ledgerCustomer.city && (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                      {ledgerCustomer.city}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {businessProfile?.businessName || 'Karni Productions'} • Sweet Box Sales & Customer Account
                </p>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV / Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintLedger}
                  className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppLedger}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLedgerModal(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 ml-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-4">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500">कुल माल दिया (Total Billed)</div>
                <div className="text-base font-extrabold text-slate-900 mt-0.5">
                  {formatINR(ledgerCustomer.totalBilled)}
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500">कुल जमा (Total Received)</div>
                <div className="text-base font-extrabold text-emerald-800 mt-0.5">
                  {formatINR(ledgerCustomer.totalPaid)}
                </div>
              </div>

              <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-200">
                <div className="text-[11px] font-semibold text-indigo-900">दी गई छूट (Discounts)</div>
                <div className="text-base font-extrabold text-indigo-800 mt-0.5">
                  {formatINR(ledgerCustomer.totalDiscountsAllowed || 0)}
                </div>
              </div>

              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                <div className="text-[11px] font-semibold text-amber-900">वर्तमान बकाया (Balance Due)</div>
                <div className="text-base font-extrabold text-amber-800 mt-0.5">
                  {formatINR(ledgerCustomer.balanceDue)}
                </div>
              </div>
            </div>

            {/* Detailed Ledger Table */}
            <div className="border border-slate-200 rounded-2xl overflow-hidden mt-4">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3">दिनांक (Date)</th>
                      <th className="py-3 px-3">संदर्भ (Invoice #)</th>
                      <th className="py-3 px-3">विवरण (Particulars)</th>
                      <th className="py-3 px-3 text-right">बिक्री (Debit ₹)</th>
                      <th className="py-3 px-3 text-right">जमा (Credit ₹)</th>
                      <th className="py-3 px-3 text-right">छूट (Discount ₹)</th>
                      <th className="py-3 px-3 text-right">बकाया (Balance ₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerLedgerEntries.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                          {formatDate(row.date)}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          {row.refNo}
                          {row.mode && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {row.mode}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-xs truncate">
                          {row.particulars}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900">
                          {row.debit > 0 ? formatINR(row.debit) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-emerald-800">
                          {row.credit !== 0 ? formatINR(row.credit) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-indigo-900">
                          {row.discount > 0 ? formatINR(row.discount) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                          {formatINR(row.runningBalance)}
                        </td>
                      </tr>
                    ))}

                    {customerLedgerEntries.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400 font-medium">
                          इस ग्राहक का कोई लेन-देन दर्ज नहीं है।
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {customerLedgerEntries.length > 0 && (
                    <tfoot className="bg-slate-50 font-bold border-t-2 border-slate-200">
                      <tr>
                        <td colSpan={3} className="py-3 px-3 text-slate-800">
                          कुल योग (Grand Total)
                        </td>
                        <td className="py-3 px-3 text-right text-slate-900">
                          {formatINR(customerLedgerEntries.reduce((s, r) => s + r.debit, 0))}
                        </td>
                        <td className="py-3 px-3 text-right text-emerald-800">
                          {formatINR(customerLedgerEntries.reduce((s, r) => s + r.credit, 0))}
                        </td>
                        <td className="py-3 px-3 text-right text-indigo-900">
                          {formatINR(customerLedgerEntries.reduce((s, r) => s + r.discount, 0))}
                        </td>
                        <td className="py-3 px-3 text-right text-amber-800 font-extrabold">
                          {formatINR(ledgerCustomer.balanceDue)}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 print:hidden">
              <span>कंप्यूटर जनरेटेड ग्राहक खाता विवरण • Karni Productions SweetBox Manager</span>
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
    </div>
  );
};
