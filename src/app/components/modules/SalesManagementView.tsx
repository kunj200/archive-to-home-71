// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import { compareInvoiceEntryDesc } from '../../utils/entrySort';
import React, { useMemo, useRef, useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { Sale, SaleItem } from '../../types';
import { Button } from '@/components/ui/button';
import { DEFAULT_SALES_GST_PERCENT, nextSalesInvoiceNumber } from '../../utils/salesInvoiceDefaults';
import { hasSaleStockChanges, planSaleStockEdit } from '../../utils/saleEdit';
import { createSaveRequestId } from '../../utils/saveRequest';
import {
  Receipt,
  Plus,
  Search,
  Calendar,
  Printer,
  Trash2,
  CheckCircle2,
  Clock,
  User,
  Phone,
  Building,
  MessageSquare,
  Share2,
  Percent,
  Edit2,
  History,
} from 'lucide-react';

const historyValue = (value: unknown) => value === null || value === undefined || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

export const SalesManagementView: React.FC = () => {
  const { sales, customers, products, stockLedger, businessProfile, recordSale, updateSale } = useData();

  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [viewingInvoice, setViewingInvoice] = useState<Sale | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<Sale | null>(null);
  const [showEditReasonModal, setShowEditReasonModal] = useState(false);
  const [editReason, setEditReason] = useState('');
  const [formError, setFormError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const savingRef = useRef(false);
  const createRequestRef = useRef('');
  const editRequestRef = useRef('');

  // Form State
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [invoiceNo, setInvoiceNo] = useState(
    nextSalesInvoiceNumber(sales)
  );
  const [date, setDate] = useState(getTodayDate());
  const [discount, setDiscount] = useState<number | ''>('');
  const [billDiscountType, setBillDiscountType] = useState<'FIXED' | 'PERCENTAGE'>('FIXED');
  const [billDiscountPercent, setBillDiscountPercent] = useState<number | ''>('');
  const [additionalCharges, setAdditionalCharges] = useState<number | ''>('');
  const [additionalChargesNotes, setAdditionalChargesNotes] = useState('Packaging & Delivery / भाड़ा');
  const [taxPercent, setTaxPercent] = useState<number>(DEFAULT_SALES_GST_PERCENT);
  const [amountPaid, setAmountPaid] = useState<number | ''>('');
  const [paymentMode, setPaymentMode] = useState<Sale['paymentMode']>('UPI');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');

  // Line items
  const [items, setItems] = useState<SaleItem[]>([
    {
      productId: products[0]?.id || '',
      productName: products[0] ? `${products[0].name} (${products[0].size})` : '',
      quantity: 500,
      rate: products[0]?.salePrice || 18,
      total: (500 * (products[0]?.salePrice || 18)),
    },
  ]);

  const editStockChanges = editingInvoice ? hasSaleStockChanges(editingInvoice, { items }) : false;
  const editStockPlan = useMemo(
    () => editingInvoice && hasSaleStockChanges(editingInvoice, { items })
      ? planSaleStockEdit(editingInvoice, { items }, products, stockLedger)
      : null,
    [editingInvoice, items, products, stockLedger],
  );

  const resetForm = () => {
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setCustomerGstin('');
    setInvoiceNo(nextSalesInvoiceNumber(sales));
    setDate(getTodayDate());
    setDiscount('');
    setBillDiscountType('FIXED');
    setBillDiscountPercent('');
    setAdditionalCharges('');
    setAdditionalChargesNotes('Packaging & Delivery / भाड़ा');
    setTaxPercent(DEFAULT_SALES_GST_PERCENT);
    setAmountPaid('');
    setPaymentMode('UPI');
    setPaymentReference('');
    setNotes('');
    setEditingInvoice(null);
    setShowEditReasonModal(false);
    setEditReason('');
    setFormError('');
    setItems([
      {
        productId: products[0]?.id || '',
        productName: products[0] ? `${products[0].name} (${products[0].size})` : '',
        quantity: 500,
        rate: products[0]?.salePrice || 18,
        total: 500 * (products[0]?.salePrice || 18),
      },
    ]);
  };

  const handleOpenAdd = () => {
    resetForm();
    createRequestRef.current = createSaveRequestId('sale');
    setSaveSuccess('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (sale: Sale) => {
    setSaveSuccess('');
    editRequestRef.current = createSaveRequestId('sale-edit');
    setEditingInvoice(sale);
    setCustomerId(sale.customerId || '');
    setCustomerName(sale.customerName);
    setCustomerPhone(sale.customerPhone || '');
    setCustomerGstin(sale.customerGstin || '');
    setInvoiceNo(sale.invoiceNo);
    setDate(sale.date);
    setBillDiscountType(sale.billDiscountType || 'FIXED');
    setDiscount(sale.billDiscount ?? sale.discount ?? '');
    setBillDiscountPercent(sale.billDiscountPercent ?? '');
    setAdditionalCharges(sale.additionalCharges || '');
    setAdditionalChargesNotes(sale.additionalChargesNotes || '');
    setTaxPercent(sale.taxPercent ?? (sale.subtotal > 0 ? Math.round((sale.taxAmount / sale.subtotal) * 10000) / 100 : 0));
    setAmountPaid(sale.amountPaid || 0);
    setPaymentMode(sale.paymentMode || 'UPI');
    setPaymentReference(sale.paymentReference || '');
    setNotes(sale.notes || '');
    setItems(sale.items.map((item) => ({ ...item })));
    setEditReason('');
    setFormError('');
    setShowAddModal(true);
  };

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((cust) => cust.id === id);
    if (c) {
      setCustomerName(c.shopName ? `${c.name} (${c.shopName})` : c.name);
      setCustomerPhone(c.phone || '');
      setCustomerGstin(c.gstin || '');
    }
  };

  // Line item updates
  const handleAddItem = () => {
    const p = products[0];
    setItems([
      ...items,
      {
        productId: p?.id || '',
        productName: p ? `${p.name} (${p.size})` : '',
        quantity: 100,
        rate: p?.salePrice || 20,
        total: 100 * (p?.salePrice || 20),
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (
    index: number,
    field: 'productId' | 'quantity' | 'rate' | 'itemDiscount',
    val: string | number
  ) => {
    const updated = [...items];
    if (field === 'productId') {
      const prod = products.find((p) => p.id === val);
      const rate = prod ? prod.salePrice : updated[index].rate;
      const total = updated[index].quantity * rate;
      updated[index] = {
        ...updated[index],
        productId: String(val),
        productName: prod ? `${prod.name} (${prod.size})` : '',
        rate,
        total,
      };
    } else if (field === 'quantity') {
      const qty = Number(val) || 0;
      updated[index] = {
        ...updated[index],
        quantity: qty,
        total: qty * updated[index].rate,
      };
    } else if (field === 'rate') {
      const rate = Number(val) || 0;
      updated[index] = {
        ...updated[index],
        rate,
        total: updated[index].quantity * rate,
      };
    } else {
      updated[index] = {
        ...updated[index],
        itemDiscount: Math.max(0, Number(val) || 0),
      };
    }
    setItems(updated);
  };

  // Calculations
  const grossTotal = items.reduce((sum, item) => sum + (item.total || item.quantity * item.rate), 0);
  const itemDiscountTotal = items.reduce((sum, item) => sum + (item.itemDiscount || 0), 0);
  const billDiscountAmount = billDiscountType === 'PERCENTAGE'
    ? Math.round(((grossTotal - itemDiscountTotal) * (Number(billDiscountPercent) || 0)) / 100)
    : (Number(discount) || 0);
  const totalDiscount = itemDiscountTotal + billDiscountAmount;
  const addCharges = Number(additionalCharges) || 0;
  const taxableAmount = Math.max(0, grossTotal - totalDiscount);
  const taxAmount = Math.round((taxableAmount * taxPercent) / 100);
  const grandTotal = Math.max(0, taxableAmount + addCharges + taxAmount);
  const paidNum = amountPaid === '' ? grandTotal : Number(amountPaid);
  const balanceDue = Math.max(0, grandTotal - paidNum);

  const paymentStatus: Sale['paymentStatus'] =
    balanceDue === 0 ? 'PAID' : paidNum > 0 ? 'PARTIAL' : 'UNPAID';

  const invoicePayload = () => ({
    invoiceNo: editingInvoice?.invoiceNo || invoiceNo.trim(),
    date,
    customerId: customerId || undefined,
    customerName: customerName.trim(),
    customerPhone: customerPhone.trim(),
    customerGstin: customerGstin.trim(),
    items: items.map((item) => ({ ...item, lineTotal: item.total - (item.itemDiscount || 0) })),
    subtotal: taxableAmount,
    grossAmount: grossTotal,
    itemDiscountTotal,
    billDiscount: billDiscountAmount,
    billDiscountType,
    billDiscountPercent: Number(billDiscountPercent) || undefined,
    totalDiscount,
    additionalCharges: addCharges,
    additionalChargesNotes: additionalChargesNotes.trim(),
    finalPayable: grandTotal,
    discount: totalDiscount,
    taxPercent,
    taxAmount,
    totalAmount: grandTotal,
    amountPaid: paidNum,
    balanceDue,
    paymentMode,
    paymentStatus,
    paymentReference: paymentReference.trim() || undefined,
    notes: notes.trim(),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || items.length === 0) return;
    if (editingInvoice) {
      if (editStockPlan?.errors.length) {
        setFormError(editStockPlan.errors.join(' '));
        return;
      }
      setFormError('');
      setShowEditReasonModal(true);
      return;
    }

    if (savingRef.current) return;
    savingRef.current = true;
    setSubmitting(true);
    setFormError('');
    setSaveSuccess('');
    try {
      await recordSale(invoicePayload() as any, createRequestRef.current || undefined);
      setSaveSuccess(`Invoice ${invoiceNo.trim()} saved successfully.`);
      setShowAddModal(false);
      resetForm();
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Could not save this invoice. No changes were saved.');
    } finally {
      savingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice || !editReason.trim() || savingRef.current) return;
    savingRef.current = true;
    setSubmitting(true);
    setFormError('');
    setSaveSuccess('');
    try {
      await updateSale(editingInvoice.id, invoicePayload(), editReason, editRequestRef.current || undefined);
      setSaveSuccess(`Invoice ${editingInvoice.invoiceNo} updated successfully.`);
      setShowEditReasonModal(false);
      setShowAddModal(false);
      resetForm();
    } catch (err: any) {
      console.error(err);
      setFormError(err?.message || 'Could not edit this invoice. No changes were saved.');
      setShowEditReasonModal(false);
    } finally {
      savingRef.current = false;
      setSubmitting(false);
    }
  };

  // Filter sales
  const filteredSales = sales
    .filter((s) => {
      const q = search.toLowerCase();
      return (
        s.customerName.toLowerCase().includes(q) ||
        s.invoiceNo.toLowerCase().includes(q) ||
        (s.customerPhone && s.customerPhone.includes(q))
      );
    })
    .sort(compareInvoiceEntryDesc);

  const totalSalesRevenue = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
  const totalOutstanding = sales.reduce((sum, s) => sum + (s.balanceDue || 0), 0);
  const totalCashCollected = sales.reduce((sum, sale) => sum + (sale.payments?.length
    ? sale.payments.filter((payment) => payment.status !== 'REVERSED').reduce((paid, payment) => paid + (payment.amount || 0), 0)
    : (sale.amountPaid || 0)), 0);

  const shareOnWhatsApp = (sale: Sale) => {
    const rawPhone = sale.customerPhone ? sale.customerPhone.replace(/[^0-9]/g, '') : '';
    const phone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
    const itemsText = sale.items
      .map((it, i) => `${i + 1}. ${it.productName} - ${formatIndianNumber(it.quantity)} Pcs @ ₹${it.rate} = ₹${it.total}`)
      .join('\n');

    const msg = `*${businessProfile?.businessName || 'Karni Productions'}*\n_The Art of Perfect Packaging_\nतालछापर | मो: ${businessProfile?.phone || '8955969219'}\n\n*TAX INVOICE / बिल*\n*बिल नं:* ${sale.invoiceNo}\n*तारीख:* ${formatDate(sale.date)}\n*ग्राहक:* ${sale.customerName}\n--------------------------------\n*आइटम विवरण:*\n${itemsText}\n--------------------------------\n*कुल बिल:* ${formatINR(sale.totalAmount)}\n*जमा राशि:* ${formatINR(sale.amountPaid)}\n*बाकी बकाया:* ${formatINR(sale.balanceDue)}\n--------------------------------\nधन्यवाद! करणी प्रोडक्शन्स।`;

    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {saveSuccess && (
        <div role="status" className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Receipt className="w-6 h-6 text-emerald-800" />
            <span>Sales & Invoicing / बिक्री व चालान</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            मिठाई दुकानों, हलवाई व कैटरर्स के लिए टैक्स इनवॉइस व चालान बनाएं (तैयार स्टॉक अपने आप कट जाएगा)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right hidden sm:block">
            <div className="text-xs text-slate-500 font-semibold">Total Revenue / कुल बिक्री</div>
            <div className="text-base font-extrabold text-slate-900">
              {formatINR(totalSalesRevenue)}
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenAdd}
            className="w-full sm:w-auto px-4 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Create Invoice / नया बिल बनाएं</span>
          </button>
        </div>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Invoices</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{sales.length}</div>
          <div className="text-[10px] text-slate-400">कुल कटे हुए बिल</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Cash Collected</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">
            {formatINR(totalCashCollected)}
          </div>
          <div className="text-[10px] text-emerald-700">प्राप्त नकद / UPI भुगतान</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Pending Due (उधारी)</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">
            {formatINR(totalOutstanding)}
          </div>
          <div className="text-[10px] text-amber-700">ग्राहकों से बाकी बकाया</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Payment Clearance</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">
            {sales.filter((s) => s.paymentStatus === 'PAID').length} / {sales.length}
          </div>
          <div className="text-[10px] text-slate-400">पूर्ण भुगतान किए गए बिल</div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name, shop name, or invoice number / ग्राहक या बिल नंबर से खोजें..."
          className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-xs lg:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
        />
      </div>

      {/* Sales Invoices Table */}
      {filteredSales.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-700">No sales invoices yet</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Create sweet box sales bills for sweet shops, automatically updating finished box inventory and customer ledger.
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white font-bold text-xs shadow-xs hover:bg-emerald-900 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create First Invoice</span>
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3.5 px-4">Invoice / तारीख</th>
                  <th className="py-3.5 px-4">Customer / ग्राहक</th>
                  <th className="py-3.5 px-4">Sweet Boxes / डिब्बे</th>
                  <th className="py-3.5 px-4 text-right">Bill Total (₹)</th>
                  <th className="py-3.5 px-4 text-right">Paid (₹)</th>
                  <th className="py-3.5 px-4 text-right">Balance Due / उधारी</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-center">Actions / कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-extrabold text-slate-900">{s.invoiceNo}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3 text-emerald-700" />
                        <span>{formatDate(s.date)}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{s.customerName}</div>
                      {s.customerPhone && (
                        <div className="text-[11px] text-slate-500 font-mono">
                          {s.customerPhone}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="max-w-xs truncate text-slate-700">
                        {s.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {s.items.reduce((sum, i) => sum + i.quantity, 0)} Pcs Total
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 text-sm whitespace-nowrap">
                      {formatINR(s.totalAmount)}
                    </td>

                    <td className="py-3.5 px-4 text-right font-bold text-emerald-800 whitespace-nowrap">
                      {formatINR(s.amountPaid)}
                    </td>

                    <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                      <span className={s.balanceDue > 0 ? 'text-amber-700' : 'text-slate-400'}>
                        {formatINR(s.balanceDue)}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          s.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : s.paymentStatus === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {s.paymentStatus === 'PAID' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{s.paymentStatus}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(s)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                          title="Edit Invoice"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => shareOnWhatsApp(s)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                          title="WhatsApp पर भेजें"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingInvoice(s)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                          title="Print / View Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Bill</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Sales Invoice Modal */}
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
                  {editingInvoice ? `Edit ${editingInvoice.invoiceNo} / बिल संशोधित करें` : 'New Sales Invoice / नया ग्राहक बिल'}
                </h3>
                <p className="text-xs text-slate-500">{editingInvoice ? 'Invoice number and payment history are preserved' : 'डिब्बों की बिक्री व ग्राहक चालान दर्ज करें'}</p>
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
              {/* Customer Selector / Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Customer / ग्राहक चुनें *
                  </label>
                  {customers.length > 0 && (
                    <span className="text-[11px] text-slate-400">or type below</span>
                  )}
                </div>

                {customers.length > 0 && (
                  <select
                    value={customerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white mb-2"
                  >
                    <option value="">-- Choose Existing Sweet Shop / Client --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shopName ? `${c.shopName} (${c.name})` : c.name} • Dues: ₹{c.balanceDue}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Shop / Customer Name *"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Phone (+91)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={customerGstin}
                      onChange={(e) => setCustomerGstin(e.target.value)}
                      placeholder="GSTIN (Optional)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Invoice No & Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    required
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    readOnly={!!editingInvoice}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none read-only:bg-slate-100 read-only:text-slate-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Invoice Date / बिल तारीख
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

              {/* Items in Invoice */}
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Sweet Box Items / डिब्बों का विवरण:
                  </span>
                </div>

                <div className="space-y-2.5">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col md:flex-row md:flex-wrap items-center gap-2.5"
                    >
                      <div className="w-full">
                        <select
                          value={item.productId}
                          onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                          aria-label={`Item ${idx + 1} sweet box product`}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 bg-white"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.size}) • Stock: {p.currentStock} Pcs
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          required
                          value={item.quantity}
                          onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                          placeholder="Qty"
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                        />
                        <span className="text-xs text-slate-500 font-bold shrink-0">Pcs</span>
                      </div>

                      <div className="w-full sm:w-28 flex items-center gap-1">
                        <span className="text-xs text-slate-400">@ ₹</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={item.rate}
                          onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                          placeholder="Rate"
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                        />
                      </div>

                      <div className="w-full md:w-28 flex items-center gap-1">
                        <span className="text-xs text-slate-400">Disc ₹</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          max={item.total}
                          value={item.itemDiscount || ''}
                          onChange={(e) => handleItemChange(idx, 'itemDiscount', e.target.value)}
                          placeholder="0"
                          aria-label={`Item ${idx + 1} discount`}
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 text-xs font-bold text-center"
                        />
                      </div>

                      <div className="w-24 text-right font-extrabold text-xs text-slate-800 shrink-0">
                        {formatINR(item.total)}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        disabled={items.length <= 1}
                        className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <Button type="button" variant="outline" onClick={handleAddItem} className="w-full text-primary">
                    <Plus className="w-3 h-3" />
                    <span>+ Add Box Item</span>
                  </Button>
                </div>

                {editingInvoice && !editStockChanges && (
                  <section aria-label="Invoice edit stock unchanged" className="mt-4 rounded-xl border border-border bg-muted/30 p-3">
                    <h4 className="text-xs font-extrabold text-foreground">Stock Unchanged / स्टॉक अपरिवर्तित</h4>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Products and quantities are unchanged. This edit will not read, reverse, deduct or add finished stock or stock-ledger entries.
                    </p>
                  </section>
                )}

                {editingInvoice && editStockPlan && (
                  <section aria-label="Invoice edit stock breakdown" className="mt-4 rounded-xl border border-border bg-background p-3 space-y-3">
                    <div>
                      <h4 className="text-xs font-extrabold text-foreground">Stock Check / स्टॉक जाँच</h4>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        Current finished stock includes this invoice. The original sale is reversed once, then only the revised difference is applied.
                      </p>
                    </div>
                    {editStockPlan.breakdown.map((row) => {
                      const ledgerMismatch = Math.abs(row.ledgerQuantity - row.originalQuantity) > 0.000001;
                      return (
                        <div key={row.productId} data-testid={`edit-stock-${row.productId}`} className="rounded-lg border border-border bg-muted/30 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-foreground">{row.productName}</span>
                            <span className={`text-[11px] font-bold ${row.netStockDelta > 0 ? 'text-primary' : row.netStockDelta < 0 ? 'text-amber-700' : 'text-muted-foreground'}`}>
                              {row.netStockDelta > 0
                                ? `+${formatIndianNumber(row.netStockDelta)} PCS returned`
                                : row.netStockDelta < 0
                                  ? `${formatIndianNumber(row.netStockDelta)} PCS additional deduction`
                                  : 'No net stock change'}
                            </span>
                          </div>
                          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                            <div><dt className="text-muted-foreground">Current finished stock</dt><dd className="font-extrabold text-foreground">{formatIndianNumber(row.currentStock)} PCS</dd></div>
                            <div><dt className="text-muted-foreground">Original sale quantity</dt><dd className="font-extrabold text-foreground">{formatIndianNumber(row.originalQuantity)} PCS</dd></div>
                            <div><dt className="text-muted-foreground">Available after reversal</dt><dd className="font-extrabold text-foreground">{formatIndianNumber(row.availableAfterReversal)} PCS</dd></div>
                            <div><dt className="text-muted-foreground">Revised sale quantity</dt><dd className="font-extrabold text-foreground">{formatIndianNumber(row.revisedQuantity)} PCS</dd></div>
                            <div className="col-span-2 sm:col-span-1"><dt className="text-muted-foreground">Final stock</dt><dd className={`font-extrabold ${row.finalStock < 0 ? 'text-destructive' : 'text-primary'}`}>{formatIndianNumber(row.finalStock)} PCS</dd></div>
                          </dl>
                          <p className="text-[10px] text-muted-foreground">Linked ledger net original sale: {formatIndianNumber(row.ledgerQuantity)} PCS</p>
                          {ledgerMismatch && (
                            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-[11px] font-semibold text-destructive">
                              Invoice and stock ledger quantities do not match. Saving is blocked so stock is not guessed or deducted twice.
                            </p>
                          )}
                          {!ledgerMismatch && row.finalStock < 0 && (
                            <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-[11px] font-semibold text-amber-800">
                              Negative stock after this edit: {formatIndianNumber(row.finalStock)} PCS. The exact net correction will be saved; no stock will be fabricated or clamped to zero.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </section>
                )}
              </div>

              {/* Discounts & Additional Charges */}
              <div className="space-y-3">
                <div className="p-3 bg-emerald-50/70 rounded-2xl border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-emerald-950 flex items-center gap-1">
                      <Percent className="w-3.5 h-3.5 text-emerald-800" />
                      <span>Sales Discount / ग्राहक को छूट:</span>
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
                        value={discount}
                        onChange={(e) => setDiscount(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="छूट राशि ₹ (e.g. 100)"
                        className="flex-1 px-3 py-2 rounded-xl border border-emerald-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500 bg-white"
                      />
                    ) : (
                      <div className="flex-1 flex items-center gap-1 bg-white border border-emerald-300 rounded-xl px-3 py-1.5">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="any"
                          value={billDiscountPercent}
                          onChange={(e) => setBillDiscountPercent(e.target.value === '' ? '' : Number(e.target.value))}
                          placeholder="छूट प्रतिशत % (e.g. 2)"
                          className="w-full text-xs font-bold text-emerald-900 outline-none"
                        />
                        <span className="text-xs font-bold text-emerald-800">%</span>
                      </div>
                    )}
                    <span className="text-xs font-black text-emerald-800 shrink-0">
                      -{formatINR(totalDiscount)}
                    </span>
                  </div>
                </div>

                {/* Additional Charges (Transport / Packing / Delivery) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Delivery / Freight Charges (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={additionalCharges}
                      onChange={(e) => setAdditionalCharges(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="₹ भाड़ा / डिलीवरी"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                      Charges Note
                    </label>
                    <input
                      type="text"
                      value={additionalChargesNotes}
                      onChange={(e) => setAdditionalChargesNotes(e.target.value)}
                      placeholder="e.g. टेम्पो भाड़ा"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    GST Tax (%)
                  </label>
                  <select
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value={0}>0% (Without GST)</option>
                    <option value={5}>5% (Packaging)</option>
                    <option value={12}>12% (Standard)</option>
                    <option value={18}>18%</option>
                    {![0, 5, 12, 18].includes(taxPercent) && <option value={taxPercent}>{taxPercent}% (Existing)</option>}
                  </select>
                </div>
              </div>

              {/* Calculations Box */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Gross Sales Total (सकल बिक्री):</span>
                  <span className="font-bold">{formatINR(grossTotal)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex justify-between text-emerald-800 font-semibold">
                    <span>Discount Allowed (दी गई छूट):</span>
                    <span>-{formatINR(totalDiscount)}</span>
                  </div>
                )}
                {addCharges > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Additional Charges (भाड़ा/डिलीवरी):</span>
                    <span className="font-bold">+{formatINR(addCharges)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>GST ({taxPercent}%):</span>
                  <span className="font-bold">+{formatINR(taxAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-extrabold text-base pt-2 border-t border-slate-200">
                  <span>Final Invoice Amount (कुल अंतिम बिल):</span>
                  <span className="text-emerald-800">{formatINR(grandTotal)}</span>
                </div>
              </div>

              {/* Payment Amount, Mode & Reference */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Amount Paid Now / अभी प्राप्त राशि (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder={`Full ${grandTotal}`}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <div className="text-[11px] text-slate-500 mt-1 font-semibold">
                    Balance Due: <strong className={balanceDue > 0 ? 'text-amber-700' : 'text-emerald-700'}>{formatINR(balanceDue)}</strong>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => {
                      const mode = e.target.value as Sale['paymentMode'];
                      setPaymentMode(mode);
                      if (mode === 'CREDIT') setAmountPaid(0);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="UPI">UPI / Google Pay / PhonePe</option>
                    <option value="CASH">Cash / नकद</option>
                    <option value="BANK_TRANSFER">Bank Transfer / IMPS</option>
                    <option value="CREDIT">Full Credit (उधारी)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Ref / Txn ID
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="UPI / Bank reference"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {editingInvoice && (
                <p className="text-[11px] text-slate-500 -mt-1">Changing Paid Amount adds a dated payment adjustment; existing receipt entries remain unchanged.</p>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Dispatch / Order Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Sent via Tempo to Johari Bazaar"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              {formError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {formError}
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancel / रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingInvoice ? 'Continue to Edit Reason / कारण दर्ज करें' : 'Create Invoice & Dispatch / बिल बनाएं'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditReasonModal && editingInvoice && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs" onClick={() => !submitting && setShowEditReasonModal(false)} />
          <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-800">
              <History className="h-5 w-5" />
              <h3 className="text-lg font-extrabold">Reason for Editing / संशोधन का कारण</h3>
            </div>
            <p className="mt-2 text-xs text-slate-500">This reason, date/time and all changed fields will be permanently saved in Invoice Edit History.</p>
            <form onSubmit={handleConfirmEdit} className="mt-4 space-y-4">
              <textarea
                required
                autoFocus
                rows={4}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Example: Customer name and dispatched quantity were incorrect"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <div className="flex gap-3">
                <button type="button" disabled={submitting} onClick={() => setShowEditReasonModal(false)} className="flex-1 rounded-xl border border-slate-300 py-3 text-xs font-bold text-slate-700">Back</button>
                <button type="submit" disabled={submitting || !editReason.trim()} className="flex-1 rounded-xl bg-amber-700 py-3 text-xs font-bold text-white disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Confirm & Save Edit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {viewingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setViewingInvoice(null)}
          />

          <div className="relative bg-white rounded-3xl max-w-2xl w-full min-w-0 max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl p-4 sm:p-8 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            {/* Top Toolbar (No-print) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 no-print">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Tax Invoice Preview / चालान व बिल
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => shareOnWhatsApp(viewingInvoice)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / PDF Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingInvoice(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center hover:bg-slate-200 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Actual Invoice Sheet */}
            <div className="pt-6 space-y-6 text-slate-800 text-xs">
              {/* Factory Header with Logo */}
              <div className="flex justify-between items-start border-b border-slate-200 pb-4 gap-4">
                <div className="flex items-start gap-4">
                  <img
                    src={businessProfile?.logoUrl || '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png'}
                    alt="Karni Productions"
                    className="h-16 w-auto object-contain shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div>
                    <h1 className="text-xl font-black text-slate-900 tracking-tight">
                      {businessProfile?.businessName || 'Karni Productions'}
                    </h1>
                    <p className="text-xs text-emerald-800 font-semibold mt-0.5">
                      {businessProfile?.tagline || 'The Art of Perfect Packaging'}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-1 max-w-sm">
                      {businessProfile?.address || 'शाम मंदिर के अगले वाली गली, नियर कुच्चीपला विष्णुजी मंदिर, वार्ड नंबर 17, छेताखेरी, तालछापर'}
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      मोबाइल: <strong className="font-semibold text-slate-800">{businessProfile?.phone || '8955969219'}</strong>
                      {businessProfile?.gstin && <span> • GSTIN: <strong className="font-mono">{businessProfile.gstin}</strong></span>}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="inline-block px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-sm uppercase">
                    TAX INVOICE
                  </span>
                  <div className="font-extrabold text-slate-900 text-sm mt-2">
                    {viewingInvoice.invoiceNo}
                  </div>
                  <div className="text-slate-500 text-xs">
                    Date: {formatDate(viewingInvoice.date)}
                  </div>
                </div>
              </div>

              {/* Billed To */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Billed To (ग्राहक):
                  </span>
                  <div className="font-extrabold text-sm text-slate-900 mt-0.5">
                    {viewingInvoice.customerName}
                  </div>
                  {viewingInvoice.customerPhone && (
                    <div className="text-xs text-slate-600 mt-0.5">
                      Phone: {viewingInvoice.customerPhone}
                    </div>
                  )}
                  {viewingInvoice.customerGstin && (
                    <div className="text-xs text-slate-600 font-mono">
                      GSTIN: {viewingInvoice.customerGstin}
                    </div>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Payment Mode:
                  </span>
                  <div className="font-bold text-xs text-slate-800 mt-0.5">
                    {viewingInvoice.paymentMode}
                  </div>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      viewingInvoice.paymentStatus === 'PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : viewingInvoice.paymentStatus === 'PARTIAL'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {viewingInvoice.paymentStatus}
                  </span>
                </div>
              </div>

              {/* Invoice Items Table */}
              <div className="responsive-table max-w-full overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                    <th className="border border-slate-200 p-2 text-center w-10">#</th>
                    <th className="border border-slate-200 p-2 text-left">Description of Goods</th>
                    <th className="border border-slate-200 p-2 text-center">HSN</th>
                    <th className="border border-slate-200 p-2 text-right">Qty</th>
                    <th className="border border-slate-200 p-2 text-right">Rate</th>
                    <th className="border border-slate-200 p-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {viewingInvoice.items.map((it, idx) => (
                    <tr key={idx} className="border-b border-slate-200">
                      <td className="border border-slate-200 p-2 text-center">{idx + 1}</td>
                      <td className="border border-slate-200 p-2 font-semibold text-slate-900">
                        {it.productName}
                      </td>
                      <td className="border border-slate-200 p-2 text-center text-slate-500 font-mono">
                        4819
                      </td>
                      <td className="border border-slate-200 p-2 text-right font-bold">
                        {formatIndianNumber(it.quantity)} Pcs
                      </td>
                      <td className="border border-slate-200 p-2 text-right">₹{it.rate}</td>
                      <td className="border border-slate-200 p-2 text-right font-bold">
                        {formatINR(it.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>

              {/* Total Summary */}
              <div className="flex justify-end">
                <div className="w-72 space-y-1.5 border-t border-slate-200 pt-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Gross Amount / सकल राशि:</span>
                    <span className="font-bold">{formatINR(viewingInvoice.grossAmount ?? viewingInvoice.subtotal)}</span>
                  </div>
                  {((viewingInvoice.totalDiscount || viewingInvoice.discount || 0) > 0) && (
                    <div className="flex justify-between text-rose-600 font-medium">
                      <span>
                        Sales Discount {viewingInvoice.billDiscountType === 'PERCENTAGE' ? `(${viewingInvoice.billDiscountPercent}%)` : ''}:
                      </span>
                      <span>-{formatINR(viewingInvoice.totalDiscount ?? viewingInvoice.discount ?? 0)}</span>
                    </div>
                  )}
                  {((viewingInvoice.additionalCharges || 0) > 0) && (
                    <div className="flex justify-between text-slate-700 font-medium">
                      <span>
                        Freight / Charges {viewingInvoice.additionalChargesNotes ? `(${viewingInvoice.additionalChargesNotes})` : ''}:
                      </span>
                      <span>+{formatINR(viewingInvoice.additionalCharges || 0)}</span>
                    </div>
                  )}
                  {(viewingInvoice.taxAmount || 0) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>GST Amount:</span>
                      <span>+{formatINR(viewingInvoice.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-black text-slate-900 text-sm pt-2 border-t border-slate-300">
                    <span>Final Payable / कुल देय:</span>
                    <span className="text-emerald-800">{formatINR(viewingInvoice.finalPayable ?? viewingInvoice.totalAmount)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-800 font-bold pt-1">
                    <span>Amount Received (जमा):</span>
                    <span>{formatINR(viewingInvoice.amountPaid)}</span>
                  </div>
                  {((viewingInvoice.settlementDiscountTotal || 0) > 0) && (
                    <div className="flex justify-between text-indigo-700 font-semibold pt-0.5">
                      <span>Settlement Discount (छूट):</span>
                      <span>{formatINR(viewingInvoice.settlementDiscountTotal || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-amber-800 font-extrabold pt-1 border-t border-slate-100">
                    <span>Balance Due (बाकी उधारी):</span>
                    <span>{formatINR(viewingInvoice.balanceDue)}</span>
                  </div>
                </div>
              </div>

              {/* Payments History on Invoice if any */}
              {viewingInvoice.payments && viewingInvoice.payments.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <span className="font-bold text-xs uppercase tracking-wider text-slate-700">
                    Payment Receipts / भुगतान रसीदें:
                  </span>
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 font-bold text-[10px]">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Mode</th>
                          <th className="p-2">Ref / UTR #</th>
                          <th className="p-2">Notes</th>
                          <th className="p-2 text-right">Amount Received</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewingInvoice.payments.map((pay) => (
                          <tr key={pay.id}>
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

              {/* Settlement Discounts History if any */}
              {viewingInvoice.settlementDiscounts && viewingInvoice.settlementDiscounts.length > 0 && (
                <div className="space-y-1.5">
                  <span className="font-bold text-xs uppercase tracking-wider text-indigo-900">
                    Settlement Discounts / दी गई छूट इतिहास:
                  </span>
                  <div className="border border-indigo-200 bg-indigo-50/50 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-indigo-100/60 text-indigo-900 font-bold text-[10px]">
                        <tr>
                          <th className="p-2">Date</th>
                          <th className="p-2">Reason</th>
                          <th className="p-2 text-right">Discount Allowed (₹)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-indigo-100">
                        {viewingInvoice.settlementDiscounts.map((disc) => (
                          <tr key={disc.id}>
                            <td className="p-2 font-medium">{formatDate(disc.date)}</td>
                            <td className="p-2">{disc.reason || 'Settlement Round-off'}</td>
                            <td className="p-2 text-right font-black text-indigo-900">{formatINR(disc.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {viewingInvoice.editHistory && viewingInvoice.editHistory.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 pt-4 no-print">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700"><History className="h-4 w-4" /> Invoice Edit History</h4>
                  {viewingInvoice.editHistory.map((entry) => (
                    <details key={entry.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                      <summary className="cursor-pointer text-xs font-bold text-amber-950">{new Date(entry.editedAt).toLocaleString('en-IN')} — {entry.reason}</summary>
                      <div className="mt-2 space-y-1 text-[11px] text-slate-700">
                        {entry.changes.map((change, index) => (
                          <div key={`${change.field}-${index}`} className="break-words"><strong>{change.field}:</strong> {historyValue(change.previous)} → {historyValue(change.current)}</div>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              )}

              {/* Bank & UPI QR info */}
              <div className="border-t border-slate-200 pt-4 flex justify-between items-end text-[11px] text-slate-500">
                <div>
                  <div className="font-bold text-slate-800 uppercase text-[10px]">Bank Details:</div>
                  <div>Bank: {businessProfile?.bankName || 'State Bank of India'}</div>
                  <div>A/c: {businessProfile?.accountNo || '34820193849'} • IFSC: {businessProfile?.ifsc || 'SBIN0004210'}</div>
                  <div>UPI ID: <strong className="text-slate-800">{businessProfile?.upiId || 'shreeganesh@upi'}</strong></div>
                </div>

                <div className="text-right">
                  <div className="h-10 border-b border-slate-400 w-36 mb-1" />
                  <div className="font-bold text-slate-800">Authorized Signatory</div>
                  <div>For {businessProfile?.businessName || 'SweetBox Packaging'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
