// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import { compareEntryDesc } from '../../utils/entrySort';
import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { calculateMaterialStockValue } from '../../utils/inventoryCalculations';
import { buildFinancialTransactions } from '../../utils/financialTransactions';
import { SupplierPayment, CustomerPayment } from '../../types';
import {
  BookOpenCheck,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Coins,
  Building2,
  Calendar,
  Wallet,
  Landmark,
  Tag,
  Percent,
  Download,
  Printer,
  Receipt,
  ShoppingCart,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export const AccountingView: React.FC = () => {
  const {
    sales,
    purchases,
    wages,
    expenses,
    customers,
    suppliers,
    materials,
    products,
    supplierPayments,
    customerPayments,
    cashInHand,
    bankBalance,
    totalPurchaseDiscountsReceived,
    totalSalesDiscountsAllowed,
    businessProfile,
  } = useData();

  const [dateFilter, setDateFilter] = useState<string>('ALL'); // ALL or YYYY-MM
  const [bookFilter, setBookFilter] = useState<'ALL' | 'CASH' | 'BANK' | 'DISCOUNTS'>('ALL');

  const today = getTodayDate();
  const currentMonth = today.substring(0, 7);

  // Filter transactions based on date filter
  const filterByDate = (d?: string) => {
    if (dateFilter === 'ALL') return true;
    if (!d) return false;
    return d.startsWith(dateFilter);
  };

  const filteredSales = sales.filter((s) => filterByDate(s.date));
  const filteredPurchases = purchases.filter((p) => filterByDate(p.date));
  const filteredWages = wages.filter((w) => filterByDate(w.date));
  const filteredExpenses = expenses.filter((e) => (e as any).status !== 'REVERSED' && filterByDate(e.date));
  const filteredSupplierPayments = (supplierPayments || []).filter((sp: SupplierPayment) => filterByDate(sp.date));
  const filteredCustomerPayments = (customerPayments || []).filter((cp: CustomerPayment) => cp.status !== 'REVERSED' && filterByDate(cp.date));

  // Calculations for P&L
  const totalSalesRevenue = filteredSales.reduce((sum, s) => sum + (s.finalPayable ?? s.totalAmount ?? 0), 0);
  const totalPurchasesCost = filteredPurchases.reduce((sum, p) => sum + (p.finalPayable ?? p.totalAmount ?? 0), 0);
  const totalWagesCost = filteredWages.filter((wage) => wage.status === 'PAID' && wage.type !== 'ADVANCE').reduce((sum, w) => sum + (w.amount || 0), 0);
  const totalExpensesCost = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  const totalOperatingCosts = totalPurchasesCost + totalWagesCost + totalExpensesCost;
  const netEarnings = totalSalesRevenue - totalOperatingCosts;

  // Receivables & Payables
  const totalReceivables = customers.reduce((sum, c) => sum + (c.balanceDue || 0), 0);
  const totalPayables = suppliers.reduce((sum, s) => sum + (s.balanceDue || 0), 0);

  // Stock assets valuation
  const rawMaterialValuation = calculateMaterialStockValue(materials);
  const readyBoxValuation = products.reduce(
    (sum, p) => sum + (p.currentStock || 0) * (p.estCost ?? 0),
    0
  );
  const totalAssetValuation = rawMaterialValuation + readyBoxValuation;

  // Unified Transaction Register
  interface RegisterItem {
    id: string;
    date: string;
    title: string;
    subtitle?: string;
    partyName: string;
    type: 'IN' | 'OUT' | 'DISCOUNT_RECEIVED' | 'DISCOUNT_GIVEN';
    channel: 'CASH' | 'BANK' | 'NON_CASH';
    mode: string;
    referenceNo?: string;
    amount: number;
    category: string;
    notes?: string;
  }

  const legacyRegisterEntries: RegisterItem[] = [];

  // 1. Initial down payment on Sales (if paid immediately on invoice creation)
  filteredSales.forEach((s) => {
    // If sale has specific payments recorded
    if (s.payments && s.payments.length > 0) {
      s.payments.forEach((p, idx) => {
        const isCash = p.paymentMode === 'CASH';
        legacyRegisterEntries.push({
          id: `sale_p_${s.id}_${idx}`,
          date: p.date || s.date,
          title: `Sales Receipt: ${s.customerName}`,
          subtitle: `Invoice #${s.invoiceNo}`,
          partyName: s.customerName,
          type: 'IN',
          channel: isCash ? 'CASH' : 'BANK',
          mode: p.paymentMode || 'CASH',
          referenceNo: p.referenceNo,
          amount: p.amount,
          category: 'Customer Sale / बिक्री',
          notes: p.notes,
        });
      });
    } else if (s.amountPaid && s.amountPaid > 0) {
      const isCash = s.paymentMode === 'CASH';
      legacyRegisterEntries.push({
        id: `sale_init_${s.id}`,
        date: s.date,
        title: `Sales Receipt: ${s.customerName}`,
        subtitle: `Invoice #${s.invoiceNo}`,
        partyName: s.customerName,
        type: 'IN',
        channel: isCash ? 'CASH' : 'BANK',
        mode: s.paymentMode || 'CASH',
        amount: s.amountPaid,
        category: 'Customer Sale / बिक्री',
        notes: s.notes,
      });
    }

    // Bill-level sales discount
    const saleDiscount = s.totalDiscount || s.discount || 0;
    if (saleDiscount > 0) {
      legacyRegisterEntries.push({
        id: `sale_disc_${s.id}`,
        date: s.date,
        title: `Sales Discount Allowed: ${s.customerName}`,
        subtitle: `Invoice #${s.invoiceNo} (Bill Concession)`,
        partyName: s.customerName,
        type: 'DISCOUNT_GIVEN',
        channel: 'NON_CASH',
        mode: 'DISCOUNT',
        amount: saleDiscount,
        category: 'Sales Discount Allowed / दी गई छूट',
        notes: s.billDiscountType === 'PERCENTAGE' ? `${s.billDiscountPercent}% bill discount` : 'Trade discount',
      });
    }

    // Settlement discounts on sale
    if (s.settlementDiscounts && s.settlementDiscounts.length > 0) {
      s.settlementDiscounts.forEach((sd, idx) => {
        legacyRegisterEntries.push({
          id: `sale_sd_${s.id}_${idx}`,
          date: sd.date || s.date,
          title: `Settlement Discount Allowed: ${s.customerName}`,
          subtitle: `Invoice #${s.invoiceNo} (${sd.reason || 'Settlement'})`,
          partyName: s.customerName,
          type: 'DISCOUNT_GIVEN',
          channel: 'NON_CASH',
          mode: 'DISCOUNT',
          amount: sd.amount,
          category: 'Settlement Discount / खाता छूट',
          notes: sd.reason,
        });
      });
    }
  });

  // 2. Customer Payments from Khata Receipts collection (if not already duplicated)
  filteredCustomerPayments.forEach((cp: CustomerPayment) => {
    // Avoid duplicate if already captured via s.payments
    const alreadyCaptured = legacyRegisterEntries.some(
      (e) => e.referenceNo && cp.referenceNo && e.referenceNo === cp.referenceNo && e.amount === cp.amount
    );
    if (!alreadyCaptured) {
      const isCash = cp.paymentMode === 'CASH';
      legacyRegisterEntries.push({
        id: `cp_${cp.id}`,
        date: cp.date,
        title: `Customer Khata Payment: ${cp.customerName}`,
        subtitle: cp.invoiceNo ? `Invoice #${cp.invoiceNo}` : 'Account Dues Clearance',
        partyName: cp.customerName,
        type: 'IN',
        channel: isCash ? 'CASH' : 'BANK',
        mode: cp.paymentMode,
        referenceNo: cp.referenceNo,
        amount: cp.amount,
        category: 'Customer Receipt / ग्राहक जमा',
        notes: cp.notes,
      });

      if (cp.settlementDiscount && cp.settlementDiscount > 0) {
        legacyRegisterEntries.push({
          id: `cp_disc_${cp.id}`,
          date: cp.date,
          title: `Settlement Discount Allowed: ${cp.customerName}`,
          subtitle: 'Khata Settlement Round-off',
          partyName: cp.customerName,
          type: 'DISCOUNT_GIVEN',
          channel: 'NON_CASH',
          mode: 'DISCOUNT',
          amount: cp.settlementDiscount,
          category: 'Settlement Discount / खाता छूट',
          notes: cp.notes || 'Settlement concession',
        });
      }
    }
  });

  // 3. Purchase Down Payments and Bill Discounts
  filteredPurchases.forEach((p) => {
    if (p.payments && p.payments.length > 0) {
      p.payments.forEach((pay, idx) => {
        const isCash = pay.paymentMode === 'CASH';
        legacyRegisterEntries.push({
          id: `pur_p_${p.id}_${idx}`,
          date: pay.date || p.date,
          title: `Purchase Payment: ${p.vendorName}`,
          subtitle: `Bill #${p.billNo} (${p.materialName})`,
          partyName: p.vendorName,
          type: 'OUT',
          channel: isCash ? 'CASH' : 'BANK',
          mode: pay.paymentMode || 'CASH',
          referenceNo: pay.referenceNo,
          amount: pay.amount,
          category: 'Raw Material / कच्चा माल खरीद',
          notes: pay.notes,
        });
      });
    } else if (p.amountPaid && p.amountPaid > 0) {
      const isCash = p.paymentMode === 'CASH';
      legacyRegisterEntries.push({
        id: `pur_init_${p.id}`,
        date: p.date,
        title: `Purchase Payment: ${p.vendorName}`,
        subtitle: `Bill #${p.billNo} (${p.materialName})`,
        partyName: p.vendorName,
        type: 'OUT',
        channel: isCash ? 'CASH' : 'BANK',
        mode: p.paymentMode || 'CASH',
        amount: p.amountPaid,
        category: 'Raw Material / कच्चा माल खरीद',
        notes: p.notes,
      });
    }

    // Purchase bill discount received
    const purDiscount = p.totalDiscount || 0;
    if (purDiscount > 0) {
      legacyRegisterEntries.push({
        id: `pur_disc_${p.id}`,
        date: p.date,
        title: `Purchase Discount Received: ${p.vendorName}`,
        subtitle: `Bill #${p.billNo} (Supplier Concession)`,
        partyName: p.vendorName,
        type: 'DISCOUNT_RECEIVED',
        channel: 'NON_CASH',
        mode: 'DISCOUNT',
        amount: purDiscount,
        category: 'Purchase Discount / प्राप्त छूट',
        notes: p.billDiscountType === 'PERCENTAGE' ? `${p.billDiscountPercent}% supplier discount` : 'Trade discount',
      });
    }

    // Purchase settlement discounts
    if (p.settlementDiscounts && p.settlementDiscounts.length > 0) {
      p.settlementDiscounts.forEach((sd, idx) => {
        legacyRegisterEntries.push({
          id: `pur_sd_${p.id}_${idx}`,
          date: sd.date || p.date,
          title: `Settlement Discount Received: ${p.vendorName}`,
          subtitle: `Bill #${p.billNo} (${sd.reason || 'Settlement'})`,
          partyName: p.vendorName,
          type: 'DISCOUNT_RECEIVED',
          channel: 'NON_CASH',
          mode: 'DISCOUNT',
          amount: sd.amount,
          category: 'Settlement Discount / प्राप्त छूट',
          notes: sd.reason,
        });
      });
    }
  });

  // 4. Supplier Payments from Bakaya Payments collection
  filteredSupplierPayments.forEach((sp: SupplierPayment) => {
    const alreadyCaptured = legacyRegisterEntries.some(
      (e) => e.referenceNo && sp.referenceNo && e.referenceNo === sp.referenceNo && e.amount === sp.amount
    );
    if (!alreadyCaptured) {
      const isCash = sp.paymentMode === 'CASH';
      legacyRegisterEntries.push({
        id: `sp_${sp.id}`,
        date: sp.date,
        title: `Supplier Payment Out: ${sp.supplierName}`,
        subtitle: sp.billNo ? `Bill #${sp.billNo}` : 'Supplier Dues Clearance',
        partyName: sp.supplierName,
        type: 'OUT',
        channel: isCash ? 'CASH' : 'BANK',
        mode: sp.paymentMode,
        referenceNo: sp.referenceNo,
        amount: sp.amount,
        category: 'Supplier Payment / सप्लायर भुगतान',
        notes: sp.notes,
      });

      if (sp.settlementDiscount && sp.settlementDiscount > 0) {
        legacyRegisterEntries.push({
          id: `sp_disc_${sp.id}`,
          date: sp.date,
          title: `Settlement Discount Received: ${sp.supplierName}`,
          subtitle: 'Supplier Settlement Round-off',
          partyName: sp.supplierName,
          type: 'DISCOUNT_RECEIVED',
          channel: 'NON_CASH',
          mode: 'DISCOUNT',
          amount: sp.settlementDiscount,
          category: 'Settlement Discount / प्राप्त छूट',
          notes: sp.notes || 'Settlement concession',
        });
      }
    }
  });

  // 5. Karigar & Staff Wages
  filteredWages.forEach((w) => {
    const isCash = (w as any).paymentMode ? (w as any).paymentMode === 'CASH' : true;
    legacyRegisterEntries.push({
      id: `wage_${w.id}`,
      date: w.date,
      title: `Staff / Karigar Wage: ${w.workerName}`,
      subtitle: `${w.type.replace('_', ' ')} Work`,
      partyName: w.workerName,
      type: 'OUT',
      channel: isCash ? 'CASH' : 'BANK',
      mode: (w as any).paymentMode || 'CASH',
      amount: w.amount,
      category: 'Labour Wages / कारीगर मजदूरी',
      notes: (w as any).notes,
    });
  });

  // 6. Factory Operating Expenses
  filteredExpenses.forEach((e) => {
    const isCash = e.paymentMode === 'CASH';
    legacyRegisterEntries.push({
      id: `exp_${e.id}`,
      date: e.date,
      title: `Factory Expense: ${e.title}`,
      subtitle: e.paidTo ? `Paid to: ${e.paidTo}` : 'Operating Overhead',
      partyName: e.paidTo || 'Overhead',
      type: 'OUT',
      channel: isCash ? 'CASH' : 'BANK',
      mode: e.paymentMode || 'CASH',
      amount: e.amount,
      category: e.category || 'Factory Expense',
      notes: e.notes,
    });
  });

  const registerEntries: RegisterItem[] = buildFinancialTransactions({ sales, purchases, customerPayments, supplierPayments, wages, expenses })
    .filter((transaction) => filterByDate(transaction.date))
    .map((transaction) => ({
      id: transaction.id,
      date: transaction.date,
      title: transaction.category,
      subtitle: transaction.referenceNo || transaction.sourceId,
      partyName: transaction.partyName,
      type: transaction.direction,
      channel: transaction.channel,
      mode: transaction.mode,
      referenceNo: transaction.referenceNo,
      amount: transaction.amount,
      category: transaction.category,
      notes: transaction.notes,
    }));

  // Sort chronological descending
  registerEntries.sort(compareEntryDesc);

  // Filter based on book filter
  const displayedEntries = registerEntries.filter((item) => {
    if (bookFilter === 'ALL') return true;
    if (bookFilter === 'CASH') return item.channel === 'CASH';
    if (bookFilter === 'BANK') return item.channel === 'BANK';
    if (bookFilter === 'DISCOUNTS') return item.channel === 'NON_CASH';
    return true;
  });

  // Sub-metrics for display
  const cashIn = registerEntries.filter((e) => e.channel === 'CASH' && e.type === 'IN').reduce((s, e) => s + e.amount, 0);
  const cashOut = registerEntries.filter((e) => e.channel === 'CASH' && e.type === 'OUT').reduce((s, e) => s + e.amount, 0);
  const liveCashBalance = cashIn - cashOut;

  const bankIn = registerEntries.filter((e) => e.channel === 'BANK' && e.type === 'IN').reduce((s, e) => s + e.amount, 0);
  const bankOut = registerEntries.filter((e) => e.channel === 'BANK' && e.type === 'OUT').reduce((s, e) => s + e.amount, 0);
  const liveBankBalance = bankIn - bankOut;

  const totalPurDiscounts = registerEntries
    .filter((e) => e.type === 'DISCOUNT_RECEIVED')
    .reduce((s, e) => s + e.amount, 0);

  const totalSalesDiscounts = registerEntries
    .filter((e) => e.type === 'DISCOUNT_GIVEN')
    .reduce((s, e) => s + e.amount, 0);

  // CSV Export for current view
  const exportToCSV = () => {
    const headers = ['Date', 'Type', 'Channel', 'Payment Mode', 'Party Name', 'Particulars / Description', 'Reference / UTR', 'Category', 'Amount (INR)', 'Notes'];
    const rows = displayedEntries.map((e) => [
      e.date,
      e.type,
      e.channel,
      e.mode,
      `"${(e.partyName || '').replace(/"/g, '""')}"`,
      `"${(e.title || '').replace(/"/g, '""')} - ${(e.subtitle || '').replace(/"/g, '""')}"`,
      `"${e.referenceNo || ''}"`,
      `"${(e.category || '').replace(/"/g, '""')}"`,
      e.amount,
      `"${(e.notes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Karni_Roknamcha_${bookFilter}_${getTodayDate()}.csv`);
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
            <BookOpenCheck className="w-6 h-6 text-emerald-800" />
            <span>Accounting & Roknamcha / रोकड़ बही व सम्पूर्ण हिसाब</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            नकद रोकड़ (Cash), बैंक व UPI बैलेंस, छूट (Discounts) और कारखाने का दैनिक रोकड़ बही
          </p>
        </div>

        {/* Toolbar: Date Filter + Export */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-white px-3 py-2 rounded-xl border border-slate-300 shadow-xs">
            <Calendar className="w-4 h-4 text-slate-500" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">All Time / सम्पूर्ण समय</option>
              <option value={currentMonth}>This Month ({currentMonth})</option>
            </select>
          </div>

          <button
            type="button"
            onClick={exportToCSV}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-800" />
            <span>CSV / Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / प्रिंट</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Row: Strict Cash vs Bank Separation & Discounts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* 1. Cash in Hand */}
        <div className="bg-gradient-to-br from-emerald-900 to-emerald-950 text-white p-4 rounded-3xl shadow-md border border-emerald-800">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
              <Wallet className="w-4 h-4" />
              <span>Cash-in-Hand / रोकड़</span>
            </span>
            <span className="text-[10px] font-bold bg-white/10 px-2 py-0.5 rounded-full text-emerald-200">
              Live Vault
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1">
            {formatINR(liveCashBalance)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-emerald-200 mt-2 pt-2 border-t border-emerald-800/80">
            <span>In: {formatINR(cashIn)}</span>
            <span>Out: {formatINR(cashOut)}</span>
          </div>
        </div>

        {/* 2. Bank & UPI Balance */}
        <div className="bg-gradient-to-br from-indigo-900 to-indigo-950 text-white p-4 rounded-3xl shadow-md border border-indigo-800">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
              <Landmark className="w-4 h-4" />
              <span>Bank & UPI / बैंक खाता</span>
            </span>
            <span className="text-[10px] font-bold bg-white/10 px-2 py-0.5 rounded-full text-indigo-200">
              Online
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black mt-1">
            {formatINR(liveBankBalance)}
          </div>
          <div className="flex items-center justify-between text-[11px] text-indigo-200 mt-2 pt-2 border-t border-indigo-800/80">
            <span>In: {formatINR(bankIn)}</span>
            <span>Out: {formatINR(bankOut)}</span>
          </div>
        </div>

        {/* 3. Purchase Discounts Received */}
        <div className="bg-white p-4 rounded-3xl border border-teal-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-teal-600" />
              <span>Discounts Received</span>
            </span>
            <span className="text-[10px] font-bold bg-teal-50 px-2 py-0.5 rounded-full text-teal-700">
              सप्लायर छूट
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-teal-900 mt-1">
            {formatINR(totalPurDiscounts)}
          </div>
          <div className="text-[11px] text-teal-600 mt-1">
            बिल व खाता छूट (बचत / आय)
          </div>
        </div>

        {/* 4. Sales Discounts Allowed */}
        <div className="bg-white p-4 rounded-3xl border border-amber-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
              <Percent className="w-4 h-4 text-amber-600" />
              <span>Discounts Allowed</span>
            </span>
            <span className="text-[10px] font-bold bg-amber-50 px-2 py-0.5 rounded-full text-amber-700">
              ग्राहक छूट
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-amber-900 mt-1">
            {formatINR(totalSalesDiscounts)}
          </div>
          <div className="text-[11px] text-amber-600 mt-1">
            ग्राहकों को दी गई रियायत
          </div>
        </div>
      </div>

      {/* Secondary Metric Cards: Market Outstanding & Stock Asset */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Market Receivables</div>
          <div className="text-base sm:text-lg font-black text-amber-800 mt-0.5">
            {formatINR(totalReceivables)}
          </div>
          <div className="text-[10px] text-amber-700 font-semibold">ग्राहकों से लेना (उधारी)</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Supplier Payables</div>
          <div className="text-base sm:text-lg font-black text-slate-800 mt-0.5">
            {formatINR(totalPayables)}
          </div>
          <div className="text-[10px] text-slate-500">सप्लायर्स को देना बाकी</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Stock Valuation</div>
          <div className="text-base sm:text-lg font-black text-emerald-800 mt-0.5">
            {formatINR(totalAssetValuation)}
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold">कच्चा माल + तैयार डिब्बे</div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Purchases-Based Operating Summary</div>
          <div
            className={`text-base sm:text-lg font-black mt-0.5 ${
              netEarnings >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatINR(netEarnings)}
          </div>
          <div className="text-[10px] text-slate-500">Sales less purchases, paid wages and expenses; not COGS-based net profit</div>
        </div>
      </div>

      {/* Two Columns: P&L Statement & Roknamcha Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Col: Profit & Loss Statement */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-800" />
                <span>Operating Summary / परिचालन सारांश</span>
              </h3>
              <span className="text-[10px] font-bold uppercase bg-slate-100 px-2 py-0.5 rounded-full text-slate-600">
                Purchases-based · not COGS P&L
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-900 font-bold">
                <span>(+) Sales Revenue / कुल बिक्री:</span>
                <span className="text-emerald-800">{formatINR(totalSalesRevenue)}</span>
              </div>

              <div className="flex justify-between text-teal-700 font-semibold">
                <span>(+) Purchase Discounts Received:</span>
                <span>+{formatINR(totalPurDiscounts)}</span>
              </div>

              <div className="flex justify-between text-rose-600">
                <span>(-) Sales Discounts Allowed:</span>
                <span>-{formatINR(totalSalesDiscounts)}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>(-) Raw Material Purchases:</span>
                <span>-{formatINR(totalPurchasesCost)}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>(-) Karigar & Staff Wages:</span>
                <span>-{formatINR(totalWagesCost)}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>(-) Factory Expenses:</span>
                <span>-{formatINR(totalExpensesCost)}</span>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-between font-extrabold text-sm text-slate-900">
                <span>Total Expenditure (कुल खर्च):</span>
                <span className="text-rose-700">{formatINR(totalOperatingCosts)}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t-2 border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-slate-400 block">
                  Operating Surplus / Deficit (परिचालन शेष)
                </span>
                <div
                  className={`text-xl font-black ${
                    netEarnings >= 0 ? 'text-emerald-800' : 'text-rose-700'
                  }`}
                >
                  {formatINR(netEarnings)}
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  netEarnings >= 0 ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
                }`}
              >
                {netEarnings >= 0 ? 'Surplus / अधिशेष' : 'Deficit / न्यूनता'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Col: Interactive Roknamcha / Multi-Book Ledger */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Roknamcha / Daily Transaction Register (रोकड़ बही)
              </h3>
              <p className="text-xs text-slate-500">
                वास्तविक नकद, बैंक, यूपीआई और गैर-नकद छूट लेन-देन का एकीकृत ब्यौरा
              </p>
            </div>

            {/* Book Filter Selector */}
            <div className="flex rounded-xl bg-slate-100 p-1 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setBookFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  bookFilter === 'ALL'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({registerEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setBookFilter('CASH')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  bookFilter === 'CASH'
                    ? 'bg-white text-emerald-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cash Only (रोकड़)
              </button>
              <button
                type="button"
                onClick={() => setBookFilter('BANK')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  bookFilter === 'BANK'
                    ? 'bg-white text-indigo-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bank / UPI (ऑनलाइन)
              </button>
              <button
                type="button"
                onClick={() => setBookFilter('DISCOUNTS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  bookFilter === 'DISCOUNTS'
                    ? 'bg-white text-teal-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Discounts (छूट)
              </button>
            </div>
          </div>

          {displayedEntries.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400">
              No transactions found in this view.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs max-h-[500px] overflow-y-auto pr-1">
              {displayedEntries.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                        item.type === 'IN'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.type === 'OUT'
                          ? 'bg-rose-100 text-rose-800'
                          : item.type === 'DISCOUNT_RECEIVED'
                          ? 'bg-teal-100 text-teal-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.type === 'IN' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : item.type === 'OUT' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : item.type === 'DISCOUNT_RECEIVED' ? (
                        <Tag className="w-4 h-4" />
                      ) : (
                        <Percent className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate flex items-center gap-2">
                        <span>{item.title}</span>
                        {item.referenceNo && (
                          <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded">
                            Ref: {item.referenceNo}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {formatDate(item.date)} • {item.subtitle || item.category}
                        {item.notes && <span> • {item.notes}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`font-black text-sm ${
                        item.type === 'IN'
                          ? 'text-emerald-800'
                          : item.type === 'OUT'
                          ? 'text-rose-700'
                          : item.type === 'DISCOUNT_RECEIVED'
                          ? 'text-teal-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {item.type === 'IN' ? '+' : item.type === 'OUT' ? '-' : '★ '}
                      {formatINR(item.amount)}
                    </div>

                    <div className="flex items-center justify-end gap-1 mt-0.5">
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded uppercase ${
                          item.channel === 'CASH'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : item.channel === 'BANK'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-teal-50 text-teal-700 border border-teal-200'
                        }`}
                      >
                        {item.mode}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Stock Asset Valuation Banner */}
      <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-emerald-950 rounded-3xl p-5 lg:p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block mb-1">
            Factory Stock Assets / कुल स्टॉक पूंजी
          </span>
          <div className="text-2xl font-black">{formatINR(totalAssetValuation)}</div>
          <p className="text-xs text-slate-300 mt-1">
            गोदाम में कच्चा माल (कागज़, पेंदा, इनर फोल्डिंग, पट्टी) व तैयार डिब्बों का कुल लागत मूल्य
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="bg-white/10 px-4 py-2.5 rounded-2xl border border-white/15">
            <span className="text-slate-300 block text-[10px] uppercase font-bold">
              Raw Materials (कच्चा माल)
            </span>
            <span className="font-extrabold text-sm text-emerald-300">
              {formatINR(rawMaterialValuation)}
            </span>
          </div>

          <div className="bg-white/10 px-4 py-2.5 rounded-2xl border border-white/15">
            <span className="text-slate-300 block text-[10px] uppercase font-bold">
              Ready Boxes (तैयार डिब्बे)
            </span>
            <span className="font-extrabold text-sm text-emerald-300">
              {formatINR(readyBoxValuation)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
