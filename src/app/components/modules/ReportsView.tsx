import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate, UNIT_LABELS, EXPENSE_CATEGORIES } from '../../utils/formatters';
import { calculateMaterialStockValue } from '../../utils/inventoryCalculations';
import { buildFinancialTransactions, cashBankBalances } from '../../utils/financialTransactions';
import { buildStockReconciliation } from '../../utils/stockReconciliation';
import { StockHistory } from '../StockHistory';
import { SupplierPayment, CustomerPayment } from '../../types';
import {
  BarChart3,
  Printer,
  FileSpreadsheet,
  Layers,
  Boxes,
  PackageCheck,
  Receipt,
  ShoppingCart,
  Calendar,
  Wallet,
  Landmark,
  Tag,
  Percent,
} from 'lucide-react';

export const ReportsView: React.FC = () => {
  const {
    materials,
    products,
    productionBatches,
    sales,
    purchases,
    expenses,
    wages,
    stockLedger,
    supplierPayments,
    customerPayments,
    businessProfile,
    cashInHand,
    bankBalance,
    totalPurchaseDiscountsReceived,
    totalSalesDiscountsAllowed,
  } = useData();

  const [activeReport, setActiveReport] = useState<
    | 'stock_valuation'
    | 'production_summary'
    | 'sales_register'
    | 'purchase_register'
    | 'discounts_register'
    | 'cash_bank_report'
    | 'expense_breakdown'
    | 'stock_reconciliation'
  >('stock_valuation');
  const [historyItem, setHistoryItem] = useState<{ id: string; kind: 'MATERIAL' | 'BOX' } | null>(null);

  // Calculations
  const rawMaterialValue = calculateMaterialStockValue(materials);
  const readyBoxValue = products.reduce(
    (sum, p) => sum + (p.currentStock || 0) * (p.estCost ?? 0),
    0
  );
  const totalStockAsset = rawMaterialValue + readyBoxValue;
  const reconciliationRows = buildStockReconciliation(materials, products, stockLedger);
  const reconciliationDifferences = reconciliationRows.filter((row) => Math.abs(row.difference) > 0.0001 || !row.hasMaster);

  const activeProductionBatches = productionBatches.filter((batch) => (batch as any).status !== 'CANCELLED');
  const totalBoxesProduced = activeProductionBatches.reduce(
    (sum, b) => sum + (b.quantityProduced || 0),
    0
  );

  const totalSalesRevenue = sales.reduce((sum, s) => sum + (s.finalPayable ?? s.totalAmount ?? 0), 0);
  const totalPurchasesCost = purchases.reduce((sum, p) => sum + (p.finalPayable ?? p.totalAmount ?? 0), 0);
  const totalExpensesCost = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);

  // The same deduplicated movements power Dashboard, Accounting and Reports.
  const financialTransactions = buildFinancialTransactions({ sales, purchases, customerPayments, supplierPayments, wages, expenses });
  const { cashIn, cashOut, bankIn, bankOut } = cashBankBalances(financialTransactions);

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-emerald-800" />
            <span>Reports & Registers / रिपोर्ट्स व सम्पूर्ण ब्यौरा</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            स्टॉक, उत्पादन, बिक्री, खरीद, छूट (Discounts) व रोकड़-बैंक खाता ब्यौरा
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="w-full sm:w-auto px-4 py-2.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          <span>Print / Export PDF (प्रिंट निकालें)</span>
        </button>
      </div>

      {/* Report Tabs Selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-print">
        {[
          { id: 'stock_valuation', label: 'Stock Valuation / स्टॉक मूल्यांकन', icon: Boxes },
          { id: 'stock_reconciliation', label: 'Stock Reconciliation / स्टॉक मिलान', icon: PackageCheck },
          { id: 'production_summary', label: 'Production / उत्पादन सारांश', icon: Layers },
          { id: 'sales_register', label: 'Sales Register / बिक्री बही', icon: Receipt },
          { id: 'purchase_register', label: 'Purchase Register / खरीद खाता', icon: ShoppingCart },
          { id: 'discounts_register', label: 'Discounts / छूट ब्यौरा', icon: Tag },
          { id: 'cash_bank_report', label: 'Cash & Bank / रोकड़-बैंक', icon: Landmark },
          { id: 'expense_breakdown', label: 'Expenses / खर्च ब्यौरा', icon: BarChart3 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeReport === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveReport(tab.id as typeof activeReport)}
              className={`px-3.5 py-2.5 rounded-2xl font-bold text-xs transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Printable Sheet Container */}
      <div className="bg-white rounded-3xl p-4 sm:p-8 border border-slate-200/80 shadow-xs space-y-6 min-w-0">
        {/* Printable Business Letterhead */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-3">
            <img
              src={businessProfile?.logoUrl || '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png'}
              alt="Karni Productions"
              className="h-12 w-auto object-contain"
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
            <div>
              <h1 className="text-xl font-black text-slate-900 uppercase">
                {businessProfile?.businessName || 'Karni Productions'}
              </h1>
              <p className="text-xs text-slate-500">
                {businessProfile?.address || 'छेताखेरी, तालछापर'} • Mobile: {businessProfile?.phone || '8955969219'}
              </p>
              {businessProfile?.gstin && (
                <p className="text-[11px] font-mono text-slate-600">
                  GSTIN: {businessProfile.gstin}
                </p>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="inline-block px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-extrabold text-xs uppercase">
              OFFICIAL BUSINESS REGISTER
            </span>
            <div className="text-xs text-slate-500 mt-1">
              Generated: {formatDate(getTodayDate())}
            </div>
          </div>
        </div>

        {/* 1. STOCK VALUATION REPORT */}
        {activeReport === 'stock_valuation' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                1. Inventory Valuation Report / स्टॉक मूल्य आंकलन
              </h3>
              <div className="text-base font-black text-emerald-800">
                Total Stock Assets: {formatINR(totalStockAsset)}
              </div>
            </div>

            {/* Raw Materials Table */}
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-500 mb-2">
                A. Raw Materials Inventory (कच्चा माल)
              </h4>
              <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                    <th className="p-2 border border-slate-200">Material Name</th>
                    <th className="p-2 border border-slate-200">Category</th>
                    <th className="p-2 border border-slate-200 text-right">In Stock</th>
                    <th className="p-2 border border-slate-200 text-right">Avg Rate</th>
                    <th className="p-2 border border-slate-200 text-right">Valuation (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {materials.map((m) => (
                    <tr key={m.id} className="border-b border-slate-200">
                      <td className="p-2 font-semibold text-slate-900 border border-slate-200">
                        {m.name}
                      </td>
                      <td className="p-2 text-slate-500 border border-slate-200">{m.category}</td>
                      <td className="p-2 text-right font-bold border border-slate-200">
                        {formatIndianNumber(m.currentStock)} {m.isPatti ? 'KG' : (UNIT_LABELS[m.unit]?.en || m.unit)}
                      </td>
                      <td className="p-2 text-right border border-slate-200">₹{m.avgRate}</td>
                      <td className="p-2 text-right font-extrabold text-emerald-800 border border-slate-200">
                        {formatINR(m.currentStock * m.avgRate)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/50 font-black text-slate-900">
                    <td colSpan={4} className="p-2 text-right border border-slate-200">
                      Subtotal Raw Materials:
                    </td>
                    <td className="p-2 text-right text-emerald-800 border border-slate-200">
                      {formatINR(rawMaterialValue)}
                    </td>
                  </tr>
                </tbody>
              </table></div>
            </div>

            {/* Ready Boxes Table */}
            <div>
              <h4 className="font-bold text-xs uppercase text-slate-500 mb-2">
                B. Ready Finished Sweet Boxes (तैयार डिब्बे)
              </h4>
              <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                    <th className="p-2 border border-slate-200">Box Model</th>
                    <th className="p-2 border border-slate-200">Size</th>
                    <th className="p-2 border border-slate-200 text-right">Qty (Pcs)</th>
                    <th className="p-2 border border-slate-200 text-right">Cost Price</th>
                    <th className="p-2 border border-slate-200 text-right">Sale Price</th>
                    <th className="p-2 border border-slate-200 text-right">Cost Valuation (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((p) => {
                    const cVal = p.currentStock * (p.estCost || p.salePrice * 0.6);
                    return (
                      <tr key={p.id} className="border-b border-slate-200">
                        <td className="p-2 font-semibold text-slate-900 border border-slate-200">
                          {p.name}
                        </td>
                        <td className="p-2 text-slate-500 border border-slate-200">{p.size}</td>
                        <td className={`p-2 text-right font-bold border border-slate-200 ${p.currentStock < 0 ? 'text-rose-700' : ''}`}>
                          {formatIndianNumber(p.currentStock)} Pcs
                          {p.currentStock < 0 && <span className="ml-1 inline-block rounded bg-rose-100 px-1 py-0.5 text-[9px] text-rose-800">Negative Stock</span>}
                        </td>
                        <td className="p-2 text-right border border-slate-200">₹{p.estCost}</td>
                        <td className="p-2 text-right border border-slate-200">₹{p.salePrice}</td>
                        <td className={`p-2 text-right font-extrabold border border-slate-200 ${cVal < 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
                          {formatINR(cVal)}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-emerald-50/50 font-black text-slate-900">
                    <td colSpan={5} className="p-2 text-right border border-slate-200">
                      Subtotal Finished Boxes:
                    </td>
                    <td className="p-2 text-right text-emerald-800 border border-slate-200">
                      {formatINR(readyBoxValue)}
                    </td>
                  </tr>
                </tbody>
              </table></div>
            </div>
          </div>
        )}

        {/* READ-ONLY STOCK RECONCILIATION */}
        {activeReport === 'stock_reconciliation' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-base text-slate-900">Stock Reconciliation / स्टॉक मिलान</h3>
                <p className="text-xs text-slate-500">Actual master stock versus signed ledger movements. No automatic correction is applied.</p>
              </div>
              <div className={`text-sm font-black ${reconciliationDifferences.length ? 'text-amber-700' : 'text-emerald-800'}`}>
                {reconciliationDifferences.length} discrepancies
              </div>
            </div>
            <div className="responsive-table max-w-full overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead><tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                  {['Item', 'Opening', 'Purchased', 'Consumed', 'Produced', 'Sold', 'Adjustments', 'Current', 'Ledger', 'Difference', 'History'].map((label) => <th key={label} className="p-2 border border-slate-200 text-right first:text-left">{label}</th>)}
                </tr></thead>
                <tbody>
                  {reconciliationRows.map((row) => (
                    <tr key={`${row.itemId}:${row.unit}`} className={Math.abs(row.difference) > 0.0001 || !row.hasMaster ? 'bg-amber-50' : ''}>
                      <td className="p-2 border border-slate-200 font-semibold text-slate-900">{row.itemName}<span className="block text-[10px] text-slate-500">{row.itemType} · {row.unit}{!row.hasMaster ? ' · Missing master' : ''}</span></td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.openingStock)}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.purchased)}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.consumed)}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.produced)}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.sold)}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.adjustments)}</td>
                      <td className="p-2 border border-slate-200 text-right font-bold">{formatIndianNumber(row.currentStock)} {row.unit}</td>
                      <td className="p-2 border border-slate-200 text-right">{formatIndianNumber(row.ledgerStock)} {row.unit}</td>
                      <td className={`p-2 border border-slate-200 text-right font-black ${Math.abs(row.difference) > 0.0001 ? 'text-amber-800' : 'text-emerald-800'}`}>{formatIndianNumber(row.difference)}</td>
                      <td className="p-2 border border-slate-200 text-right"><button type="button" onClick={() => setHistoryItem({ id: row.itemId, kind: row.itemType })} className="rounded-lg border border-slate-300 px-2 py-1 font-bold text-slate-700">View</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. PRODUCTION SUMMARY REPORT */}
        {activeReport === 'production_summary' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                2. Manufacturing Batch Summary / उत्पादन सारांश
              </h3>
              <div className="text-base font-black text-emerald-800">
                Total Output: {formatIndianNumber(totalBoxesProduced)} Pcs
              </div>
            </div>

            <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                  <th className="p-2 border border-slate-200">Date</th>
                  <th className="p-2 border border-slate-200">Batch No.</th>
                  <th className="p-2 border border-slate-200">Product</th>
                  <th className="p-2 border border-slate-200 text-right">Quantity Produced</th>
                  <th className="p-2 border border-slate-200">Karigar</th>
                  <th className="p-2 border border-slate-200 text-right">Unit Cost</th>
                </tr>
              </thead>
              <tbody>
                {activeProductionBatches.map((b) => (
                  <tr key={b.id} className="border-b border-slate-200">
                    <td className="p-2 border border-slate-200">{formatDate(b.date)}</td>
                    <td className="p-2 font-mono font-bold border border-slate-200">{b.batchNumber}</td>
                    <td className="p-2 font-semibold text-slate-900 border border-slate-200">{b.productName}</td>
                    <td className="p-2 text-right font-black text-emerald-800 border border-slate-200">
                      +{formatIndianNumber(b.quantityProduced)} Pcs
                    </td>
                    <td className="p-2 border border-slate-200">{b.karigarName || '-'}</td>
                    <td className="p-2 text-right font-semibold border border-slate-200">₹{b.unitCost}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}

        {/* 3. SALES REGISTER */}
        {activeReport === 'sales_register' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                3. Sales Register / बिक्री बही
              </h3>
              <div className="text-base font-black text-emerald-800">
                Total Billed: {formatINR(totalSalesRevenue)}
              </div>
            </div>

            <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                  <th className="p-2 border border-slate-200">Date</th>
                  <th className="p-2 border border-slate-200">Inv No.</th>
                  <th className="p-2 border border-slate-200">Customer Name</th>
                  <th className="p-2 border border-slate-200 text-right">Gross (₹)</th>
                  <th className="p-2 border border-slate-200 text-right">Discount</th>
                  <th className="p-2 border border-slate-200 text-right">Freight</th>
                  <th className="p-2 border border-slate-200 text-right">Net Payable</th>
                  <th className="p-2 border border-slate-200 text-right">Received</th>
                  <th className="p-2 border border-slate-200 text-right">Due (उधारी)</th>
                  <th className="p-2 border border-slate-200 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id} className="border-b border-slate-200">
                    <td className="p-2 border border-slate-200">{formatDate(s.date)}</td>
                    <td className="p-2 font-mono font-bold border border-slate-200">{s.invoiceNo}</td>
                    <td className="p-2 font-semibold text-slate-900 border border-slate-200">{s.customerName}</td>
                    <td className="p-2 text-right border border-slate-200">{formatINR(s.grossAmount ?? s.subtotal)}</td>
                    <td className="p-2 text-right text-rose-600 border border-slate-200">
                      {(s.totalDiscount || s.discount || 0) > 0 ? `-${formatINR(s.totalDiscount || s.discount || 0)}` : '-'}
                    </td>
                    <td className="p-2 text-right border border-slate-200">
                      {(s.additionalCharges || 0) > 0 ? `+${formatINR(s.additionalCharges || 0)}` : '-'}
                    </td>
                    <td className="p-2 text-right font-black text-slate-900 border border-slate-200">
                      {formatINR(s.finalPayable ?? s.totalAmount)}
                    </td>
                    <td className="p-2 text-right font-bold text-emerald-800 border border-slate-200">{formatINR(s.amountPaid)}</td>
                    <td className="p-2 text-right font-bold text-amber-700 border border-slate-200">{formatINR(s.balanceDue)}</td>
                    <td className="p-2 text-center border border-slate-200 font-bold text-[10px]">{s.paymentStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}

        {/* 4. PURCHASE REGISTER */}
        {activeReport === 'purchase_register' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                4. Raw Material Purchase Register / खरीद खाता
              </h3>
              <div className="text-base font-black text-slate-900">
                Total Invoiced: {formatINR(totalPurchasesCost)}
              </div>
            </div>

            <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                  <th className="p-2 border border-slate-200">Date</th>
                  <th className="p-2 border border-slate-200">Bill No.</th>
                  <th className="p-2 border border-slate-200">Supplier Name</th>
                  <th className="p-2 border border-slate-200">Material Items</th>
                  <th className="p-2 border border-slate-200 text-right">Gross (₹)</th>
                  <th className="p-2 border border-slate-200 text-right">Discount</th>
                  <th className="p-2 border border-slate-200 text-right">Freight</th>
                  <th className="p-2 border border-slate-200 text-right">Final Payable</th>
                  <th className="p-2 border border-slate-200 text-right">Paid</th>
                  <th className="p-2 border border-slate-200 text-right">Balance Due</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id} className="border-b border-slate-200">
                    <td className="p-2 border border-slate-200">{formatDate(p.date)}</td>
                    <td className="p-2 font-mono border border-slate-200">{p.billNo || '-'}</td>
                    <td className="p-2 font-semibold text-slate-900 border border-slate-200">{p.vendorName}</td>
                    <td className="p-2 border border-slate-200">
                      {p.items && p.items.length > 0 ? (
                        <div>
                          <span className="font-bold text-emerald-800">{p.items.length} Items </span>
                          <span className="text-slate-500">({p.items.map((i) => i.materialName).slice(0, 2).join(', ')}{p.items.length > 2 ? '...' : ''})</span>
                        </div>
                      ) : (
                        p.materialName || 'Raw Material'
                      )}
                    </td>
                    <td className="p-2 text-right border border-slate-200">{formatINR(p.grossAmount ?? p.subtotal ?? p.totalAmount)}</td>
                    <td className="p-2 text-right text-teal-700 font-semibold border border-slate-200">
                      {(p.totalDiscount || 0) > 0 ? `-${formatINR(p.totalDiscount || 0)}` : '-'}
                    </td>
                    <td className="p-2 text-right border border-slate-200">
                      {(p.additionalCharges || 0) > 0 ? `+${formatINR(p.additionalCharges || 0)}` : '-'}
                    </td>
                    <td className="p-2 text-right font-black text-slate-900 border border-slate-200">
                      {formatINR(p.finalPayable ?? p.totalAmount)}
                    </td>
                    <td className="p-2 text-right font-bold text-emerald-800 border border-slate-200">{formatINR(p.amountPaid)}</td>
                    <td className="p-2 text-right font-bold text-amber-700 border border-slate-200">{formatINR(p.balanceDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}

        {/* 5. DISCOUNTS REGISTER */}
        {activeReport === 'discounts_register' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                5. Complete Discounts & Settlement Register / प्राप्त व दी गई छूट ब्यौरा
              </h3>
            </div>

            {/* A. Purchase Discounts Received */}
            <div className="space-y-2">
              <div className="flex justify-between items-center bg-teal-50 p-3 rounded-xl border border-teal-200">
                <span className="font-bold text-xs uppercase text-teal-900 flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-teal-700" />
                  <span>A. Purchase Discounts Received (सप्लायर्स से प्राप्त छूट - आय/बचत)</span>
                </span>
                <span className="font-black text-teal-900 text-sm">{formatINR(totalPurchaseDiscountsReceived)}</span>
              </div>

              <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                    <th className="p-2 border border-slate-200">Date</th>
                    <th className="p-2 border border-slate-200">Supplier Name</th>
                    <th className="p-2 border border-slate-200">Type / Bill #</th>
                    <th className="p-2 border border-slate-200">Reason / Notes</th>
                    <th className="p-2 border border-slate-200 text-right">Discount Received (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases
                    .filter((p) => (p.totalDiscount || 0) > 0)
                    .map((p) => (
                      <tr key={`bill_disc_${p.id}`} className="border-b border-slate-200">
                        <td className="p-2 border border-slate-200">{formatDate(p.date)}</td>
                        <td className="p-2 font-semibold text-slate-900 border border-slate-200">{p.vendorName}</td>
                        <td className="p-2 font-mono border border-slate-200">Bill: {p.billNo}</td>
                        <td className="p-2 text-slate-500 border border-slate-200">Purchase Bill Discount</td>
                        <td className="p-2 text-right font-black text-teal-800 border border-slate-200">
                          {formatINR(p.totalDiscount || 0)}
                        </td>
                      </tr>
                    ))}
                  {(supplierPayments || [])
                    .filter((sp: SupplierPayment) => (sp.settlementDiscount || 0) > 0)
                    .map((sp: SupplierPayment) => (
                      <tr key={`settle_disc_${sp.id}`} className="border-b border-slate-200">
                        <td className="p-2 border border-slate-200">{formatDate(sp.date)}</td>
                        <td className="p-2 font-semibold text-slate-900 border border-slate-200">{sp.supplierName}</td>
                        <td className="p-2 font-mono border border-slate-200">{sp.billNo ? `Bill: ${sp.billNo}` : 'Account Settle'}</td>
                        <td className="p-2 text-slate-500 border border-slate-200">{sp.notes || 'Settlement Round-off'}</td>
                        <td className="p-2 text-right font-black text-teal-800 border border-slate-200">
                          {formatINR(sp.settlementDiscount || 0)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table></div>
            </div>

            {/* B. Sales Discounts Allowed */}
            <div className="space-y-2 pt-4">
              <div className="flex justify-between items-center bg-amber-50 p-3 rounded-xl border border-amber-200">
                <span className="font-bold text-xs uppercase text-amber-900 flex items-center gap-1.5">
                  <Percent className="w-4 h-4 text-amber-700" />
                  <span>B. Sales Discounts Allowed (ग्राहकों को दी गई छूट - रियायत)</span>
                </span>
                <span className="font-black text-amber-900 text-sm">{formatINR(totalSalesDiscountsAllowed)}</span>
              </div>

              <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                    <th className="p-2 border border-slate-200">Date</th>
                    <th className="p-2 border border-slate-200">Customer Name</th>
                    <th className="p-2 border border-slate-200">Invoice #</th>
                    <th className="p-2 border border-slate-200">Reason / Notes</th>
                    <th className="p-2 border border-slate-200 text-right">Discount Allowed (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {sales
                    .filter((s) => (s.totalDiscount || s.discount || 0) > 0)
                    .map((s) => (
                      <tr key={`sale_disc_${s.id}`} className="border-b border-slate-200">
                        <td className="p-2 border border-slate-200">{formatDate(s.date)}</td>
                        <td className="p-2 font-semibold text-slate-900 border border-slate-200">{s.customerName}</td>
                        <td className="p-2 font-mono border border-slate-200">{s.invoiceNo}</td>
                        <td className="p-2 text-slate-500 border border-slate-200">Sales Invoice Discount</td>
                        <td className="p-2 text-right font-black text-rose-700 border border-slate-200">
                          {formatINR(s.totalDiscount || s.discount || 0)}
                        </td>
                      </tr>
                    ))}
                  {(customerPayments || [])
                    .filter((cp: CustomerPayment) => cp.status !== 'REVERSED' && (cp.settlementDiscount || 0) > 0)
                    .map((cp: CustomerPayment) => (
                      <tr key={`cp_settle_${cp.id}`} className="border-b border-slate-200">
                        <td className="p-2 border border-slate-200">{formatDate(cp.date)}</td>
                        <td className="p-2 font-semibold text-slate-900 border border-slate-200">{cp.customerName}</td>
                        <td className="p-2 font-mono border border-slate-200">{cp.invoiceNo || 'Account Settle'}</td>
                        <td className="p-2 text-slate-500 border border-slate-200">{cp.notes || 'Settlement Round-off'}</td>
                        <td className="p-2 text-right font-black text-rose-700 border border-slate-200">
                          {formatINR(cp.settlementDiscount || 0)}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table></div>
            </div>
          </div>
        )}

        {/* 6. CASH & BANK REPORT */}
        {activeReport === 'cash_bank_report' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                6. Cash & Bank Register / रोकड़ व बैंक खाता स्थिति
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-xs font-bold text-emerald-800 uppercase flex items-center gap-1.5">
                  <Wallet className="w-4 h-4" />
                  <span>Cash-in-Hand Balance (रोकड़ शेष)</span>
                </span>
                <div className="text-2xl font-black text-emerald-950 mt-1">{formatINR(cashInHand)}</div>
                <div className="flex justify-between text-xs text-emerald-700 mt-2 pt-2 border-t border-emerald-200">
                  <span>Cash Inflow: {formatINR(cashIn)}</span>
                  <span>Cash Outflow: {formatINR(cashOut)}</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200">
                <span className="text-xs font-bold text-indigo-800 uppercase flex items-center gap-1.5">
                  <Landmark className="w-4 h-4" />
                  <span>Bank & UPI Balance (बैंक व ऑनलाइन)</span>
                </span>
                <div className="text-2xl font-black text-indigo-950 mt-1">{formatINR(bankBalance)}</div>
                <div className="flex justify-between text-xs text-indigo-700 mt-2 pt-2 border-t border-indigo-200">
                  <span>Bank Inflow: {formatINR(bankIn)}</span>
                  <span>Bank Outflow: {formatINR(bankOut)}</span>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs text-slate-500 italic">
                * Note: All Discounts (प्राप्त व दी गई छूट) and Credit transactions (उधारी) are strictly excluded from Cash and Bank balances.
              </p>
            </div>
          </div>
        )}

        {/* 7. EXPENSE BREAKDOWN */}
        {activeReport === 'expense_breakdown' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-extrabold text-base text-slate-900">
                7. Factory Overhead & Expense Breakdown / खर्च ब्यौरा
              </h3>
              <div className="text-base font-black text-rose-700">
                Total Expenses: {formatINR(totalExpensesCost)}
              </div>
            </div>

            <div className="responsive-table max-w-full overflow-x-auto"><table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 font-bold uppercase text-[10px] text-slate-600">
                  <th className="p-2 border border-slate-200">Date</th>
                  <th className="p-2 border border-slate-200">Category</th>
                  <th className="p-2 border border-slate-200">Title / Description</th>
                  <th className="p-2 border border-slate-200">Paid To</th>
                  <th className="p-2 border border-slate-200">Payment Mode</th>
                  <th className="p-2 border border-slate-200 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className="border-b border-slate-200">
                    <td className="p-2 border border-slate-200">{formatDate(e.date)}</td>
                    <td className="p-2 font-semibold border border-slate-200">
                      {EXPENSE_CATEGORIES[e.category]?.en || e.category}
                    </td>
                    <td className="p-2 border border-slate-200">{e.title}</td>
                    <td className="p-2 border border-slate-200">{e.paidTo || '-'}</td>
                    <td className="p-2 border border-slate-200 font-bold">{e.paymentMode || 'CASH'}</td>
                    <td className="p-2 text-right font-black text-rose-700 border border-slate-200">{formatINR(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>
        )}
      </div>
      {historyItem && <StockHistory initialItemId={historyItem.id} itemKind={historyItem.kind} onClose={() => setHistoryItem(null)} />}
    </div>
  );
};
