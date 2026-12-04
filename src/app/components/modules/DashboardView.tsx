import { compareEntryDesc } from '../../utils/entrySort';
import React from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate } from '../../utils/formatters';
import { ActiveTab } from '../../types';
import {
  Boxes,
  PackageCheck,
  Factory,
  Receipt,
  WalletCards,
  TrendingUp,
  ShoppingCart,
  AlertTriangle,
  ArrowRight,
  Plus,
  Coins,
  Scale,
} from 'lucide-react';

interface DashboardViewProps {
  setActiveTab: (tab: ActiveTab) => void;
  onOpenQuickActionModal: (type: 'production' | 'sale' | 'purchase') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  setActiveTab,
  onOpenQuickActionModal,
}) => {
  const {
    stats,
    materials,
    products,
    productionBatches,
    sales,
    expenses,
    suppliers,
    businessProfile,
  } = useData();

  const today = getTodayDate();

  // Gross profit & Net profit calculation
  // Gross Profit = Total Sales - Total Production/Material Cost
  // Total sales:
  const totalSalesVal = sales.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
  // Estimated cost of sold boxes:
  const totalCostOfGoodsSold = sales.reduce((sum, s) => {
    return (
      sum +
      s.items.reduce((iSum, item) => {
        const prod = products.find((p) => p.id === item.productId);
        const unitCost = prod?.estCost || item.rate * 0.6;
        return iSum + unitCost * item.quantity;
      }, 0)
    );
  }, 0);

  const grossProfit = Math.max(0, totalSalesVal - totalCostOfGoodsSold);
  const totalFactoryExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const netProfit = grossProfit - totalFactoryExpenses;

  // 7-day trend calculation
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    const dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short' });

    const prodCount = productionBatches
      .filter((b) => (b as any).status !== 'CANCELLED' && b.date === dateStr)
      .reduce((sum, b) => sum + (b.quantityProduced || 0), 0);

    const saleAmount = sales
      .filter((s) => s.date === dateStr)
      .reduce((sum, s) => sum + (s.totalAmount || 0), 0);

    return {
      dateStr,
      dayLabel,
      prodCount,
      saleAmount,
    };
  });

  const maxDailyProd = Math.max(...last7Days.map((d) => d.prodCount), 100);
  const maxDailySale = Math.max(...last7Days.map((d) => d.saleAmount), 1000);

  // Low stock items
  const lowMaterials = materials.filter((m) => m.currentStock <= (m.minStockAlert || 0));
  const lowBoxes = products
    .filter((p) => p.currentStock <= (p.minStockAlert || 0))
    .sort((a, b) => Number(b.currentStock < 0) - Number(a.currentStock < 0) || a.currentStock - b.currentStock);

  // Recent production batches
  const recentBatches = productionBatches
    .filter((batch) => (batch as any).status !== 'CANCELLED')
    .sort(compareEntryDesc)
    .slice(0, 4);

  // Recent sales
  const recentSales = [...sales]
    .sort(compareEntryDesc)
    .slice(0, 4);

  const hasNoData = materials.length === 0 && products.length === 0 && sales.length === 0;

  const logoSrc =
    businessProfile?.logoUrl ||
    '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png';

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Welcome & Quick Action Bar */}
      <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950 rounded-3xl p-5 lg:p-7 text-white shadow-xl relative overflow-hidden border border-emerald-800/60">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-emerald-600/30 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-14 px-3 py-1 bg-white rounded-2xl flex items-center justify-center border border-emerald-400/40 shadow-md shrink-0">
              <img
                src={logoSrc}
                alt="Karni Productions"
                className="h-11 max-w-[140px] object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="inline-flex max-w-full flex-wrap items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-800/80 text-emerald-200 text-xs font-semibold mb-1">
                <span>🏭 करणी प्रोडक्शंस • तालछापर (मो: 8955969219)</span>
              </div>
              <h2 className="text-xl lg:text-2xl font-extrabold tracking-tight">
                {businessProfile?.businessName || 'Karni Productions'} Dashboard
              </h2>
              <p className="text-emerald-100/80 text-xs mt-0.5 max-w-xl">
                {businessProfile?.address ||
                  'शाम मंदिर के अगले वाली गली, नियर कुच्चीपला विष्णुजी मंदिर, वार्ड नंबर 17, छेताखेरी, तालछापर'}
              </p>
            </div>
          </div>

          {/* Large Mobile-Friendly Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenQuickActionModal('production')}
              className="flex-1 sm:flex-none px-4 py-3 rounded-2xl bg-white hover:bg-emerald-50 active:scale-95 text-emerald-900 font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Factory className="w-4 h-4 text-emerald-700" />
              <span>+ New Batch / उत्पादन</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenQuickActionModal('sale')}
              className="flex-1 sm:flex-none px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer border border-emerald-400/40"
            >
              <Receipt className="w-4 h-4" />
              <span>+ New Bill / बिक्री</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenQuickActionModal('purchase')}
              className="flex-1 sm:flex-none px-3.5 py-3 rounded-2xl bg-emerald-950/80 hover:bg-emerald-950 text-emerald-200 font-bold text-xs lg:text-sm transition-all flex items-center justify-center gap-2 cursor-pointer border border-emerald-700"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>+ Purchase / खरीद</span>
            </button>
          </div>
        </div>
      </div>

      {/* Zero State Onboarding Helper */}
      {hasNoData && (
        <div className="p-6 rounded-3xl bg-amber-50 border-2 border-dashed border-amber-300 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto font-bold text-xl">
            📦
          </div>
          <h3 className="text-lg font-extrabold text-amber-950">
            Welcome to SweetBox Manager! / आपका स्वागत है
          </h3>
          <p className="text-xs text-amber-800 max-w-lg mx-auto">
            Your database is ready. You can start creating your materials and box recipes, starting with your purchase bills.
          </p>
        </div>
      )}

      {/* Main KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {/* Total Raw Material Stock */}
        <div
          onClick={() => setActiveTab('material_stock')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Raw Material Stock
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg lg:text-xl font-extrabold text-slate-900">
              {formatINR(stats.totalMaterialStockValue)}
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
              कच्चा माल मूल्य ({materials.length} आइटम)
            </div>
          </div>
        </div>

        {/* Total Ready Box Stock */}
        <div
          onClick={() => setActiveTab('box_stock')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Ready Box Stock
            </span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg lg:text-xl font-extrabold text-slate-900">
              {formatIndianNumber(stats.totalReadyBoxCount)}{' '}
              <span className="text-xs font-bold text-slate-500">Pcs</span>
            </div>
            <div className="text-[11px] text-blue-700 font-semibold mt-0.5">
              तैयार डिब्बे ({formatINR(stats.totalReadyBoxValue)})
            </div>
          </div>
        </div>

        {/* Today's Production */}
        <div
          onClick={() => setActiveTab('production')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Today's Production
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Factory className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg lg:text-xl font-extrabold text-slate-900">
              {formatIndianNumber(stats.todayProductionCount)}{' '}
              <span className="text-xs font-bold text-slate-500">Boxes</span>
            </div>
            <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
              आज का उत्पादन
            </div>
          </div>
        </div>

        {/* Today's Sales */}
        <div
          onClick={() => setActiveTab('sales')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Today's Sales
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg lg:text-xl font-extrabold text-emerald-800">
              {formatINR(stats.todaySalesAmount)}
            </div>
            <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
              आज की कुल बिक्री
            </div>
          </div>
        </div>

        {/* Today's Expenses */}
        <div
          onClick={() => setActiveTab('expenses')}
          className="bg-white p-4 rounded-2xl border border-slate-200/80 hover:border-emerald-300 transition-all shadow-xs cursor-pointer group sm:col-span-1"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Today's Expenses
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <WalletCards className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg lg:text-xl font-extrabold text-rose-700">
              {formatINR(stats.todayExpensesAmount)}
            </div>
            <div className="text-[11px] text-slate-500 font-semibold mt-0.5">
              आज के कारखाने के खर्चे
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Financial Indicators Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex min-w-0 items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div className="min-w-0 break-words">
            <div className="text-[11px] text-slate-500 font-bold uppercase">Monthly Revenue</div>
            <div className="text-base font-extrabold text-slate-900">
              {formatINR(stats.monthlyRevenue)}
            </div>
            <div className="text-[10px] text-indigo-700 font-semibold">चालू माह की आय</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex min-w-0 items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="min-w-0 break-words">
            <div className="text-[11px] text-slate-500 font-bold uppercase">Total Purchases</div>
            <div className="text-base font-extrabold text-slate-900">
              {formatINR(stats.totalPurchasesAmount)}
            </div>
            <div className="text-[10px] text-cyan-700 font-semibold">कुल कच्चा माल क्रय</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex min-w-0 items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0 break-words">
            <div className="text-[11px] text-slate-500 font-bold uppercase">Gross Profit</div>
            <div className="text-base font-extrabold text-emerald-700">
              {formatINR(grossProfit)}
            </div>
            <div className="text-[10px] text-emerald-800 font-semibold">सकल लाभ (बिक्री - लागत)</div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex min-w-0 items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div className="min-w-0 break-words">
            <div className="text-[11px] text-slate-500 font-bold uppercase">Net Profit</div>
            <div className={`text-base font-extrabold ${netProfit >= 0 ? 'text-emerald-900' : 'text-red-600'}`}>
              {formatINR(netProfit)}
            </div>
            <div className="text-[10px] text-slate-500 font-semibold">शुद्ध मुनाफा (खर्च काटकर)</div>
          </div>
        </div>
      </div>

      {/* Production & Sales Activity Visualizer (Last 7 Days) */}
      <div className="bg-white rounded-3xl p-5 lg:p-6 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
          <div>
            <h3 className="font-extrabold text-base lg:text-lg text-slate-900">
              Production & Sales Trend (Last 7 Days)
            </h3>
            <p className="text-xs text-slate-500">
              पिछले 7 दिनों का उत्पादन एवं बिक्री का तुलनात्मक ग्राफ
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="w-3 h-3 rounded-md bg-emerald-600 inline-block" />
              Production (Boxes)
            </span>
            <span className="flex items-center gap-1.5 text-blue-700">
              <span className="w-3 h-3 rounded-md bg-blue-500 inline-block" />
              Sales (₹)
            </span>
          </div>
        </div>

        {/* Bar chart representation */}
        <div className="grid min-w-0 grid-cols-7 gap-2 lg:gap-4 items-end h-44 pt-4 border-b border-slate-100">
          {last7Days.map((d, idx) => {
            const prodHeight = Math.max(8, Math.min(100, (d.prodCount / maxDailyProd) * 100));
            const saleHeight = Math.max(8, Math.min(100, (d.saleAmount / maxDailySale) * 100));

            return (
              <div key={idx} className="flex flex-col items-center h-full justify-end group">
                <div className="w-full flex items-end justify-center gap-1.5 h-32">
                  {/* Production Bar */}
                  <div
                    style={{ height: `${prodHeight}%` }}
                    className="w-1/2 max-w-[20px] bg-emerald-600 rounded-t-lg transition-all group-hover:bg-emerald-700 relative"
                    title={`Production: ${d.prodCount} boxes`}
                    tabIndex={0}
                    aria-label={`${d.dayLabel} production: ${d.prodCount} boxes`}
                  >
                    <span className="hidden sm:block opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[9px] px-1.5 py-0.5 rounded font-bold whitespace-nowrap transition-opacity pointer-events-none z-10">
                      {d.prodCount} pcs
                    </span>
                  </div>

                  {/* Sales Bar */}
                  <div
                    style={{ height: `${saleHeight}%` }}
                    className="w-1/2 max-w-[20px] bg-blue-500 rounded-t-lg transition-all group-hover:bg-blue-600 relative"
                    title={`Sales: ₹${d.saleAmount}`}
                    tabIndex={0}
                    aria-label={`${d.dayLabel} sales: ₹${d.saleAmount}`}
                  >
                    <span className="hidden sm:block opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 absolute -top-6 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[9px] px-1.5 py-0.5 rounded font-bold whitespace-nowrap transition-opacity pointer-events-none z-10">
                      ₹{d.saleAmount}
                    </span>
                  </div>
                </div>

                <div className="text-[11px] font-bold text-slate-600 mt-2 truncate">
                  {d.dayLabel}
                </div>
                <div className="text-[9px] text-slate-400">
                  {d.dateStr.slice(8)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Low Stock Alerts Section */}
      {(lowMaterials.length > 0 || lowBoxes.length > 0) && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-3xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm lg:text-base">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <span>Low Stock Alerts / न्यूनतम स्टॉक चेतावनी</span>
            </div>
            <span className="text-xs font-semibold text-amber-800">
              Immediate Reorder Needed
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {lowMaterials.slice(0, 3).map((m) => (
              <div
                key={m.id}
                onClick={() => setActiveTab('material_stock')}
                className="bg-white p-3 rounded-2xl border border-amber-200 flex items-center justify-between cursor-pointer hover:bg-amber-50/40"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{m.name}</div>
                  <div className="text-[11px] text-slate-500">
                    Current: <strong className="text-red-600">{m.currentStock} {m.unit}</strong> (Min: {m.minStockAlert})
                  </div>
                </div>
                <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-xl">
                  Order Raw Material
                </span>
              </div>
            ))}

            {lowBoxes.slice(0, 3).map((p) => (
              <div
                key={p.id}
                onClick={() => setActiveTab('box_stock')}
                className="bg-white p-3 rounded-2xl border border-rose-200 flex items-center justify-between cursor-pointer hover:bg-rose-50/40"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{p.name} ({p.size})</div>
                  <div className="text-[11px] text-slate-500">
                    Current: <strong className="text-red-600">{p.currentStock} Pcs</strong> (Min: {p.minStockAlert})
                    {p.currentStock < 0 && <span className="ml-2 inline-block rounded bg-rose-100 px-1.5 py-0.5 font-bold text-rose-800">Negative Stock</span>}
                  </div>
                </div>
                <span className="text-xs font-bold text-rose-800 bg-rose-100 px-2.5 py-1 rounded-xl">
                  Start Production
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two Column Section: Recent Production & Recent Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Production Batches */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">Recent Production Batches</h3>
              <p className="text-xs text-slate-500">हाल ही में निर्मित डिब्बे के बैच</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('production')}
              className="text-xs font-bold text-emerald-800 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
            >
              <span>View All / सभी देखें</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentBatches.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No production batches recorded yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentBatches.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-emerald-50/50 transition-colors border border-slate-100 flex items-center justify-between"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-xs text-slate-900 truncate">
                      {b.productName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Batch #{b.batchNumber} • Date: {formatDate(b.date)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-extrabold">
                      +{formatIndianNumber(b.quantityProduced)} Pcs
                    </span>
                    <div className="text-[10px] text-slate-500 font-medium mt-1">
                      Cost: {formatINR(b.unitCost)}/pc
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Sales Invoices */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-base text-slate-900">Recent Sales & Invoices</h3>
              <p className="text-xs text-slate-500">हाल के ग्राहक बिल व चालान</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('sales')}
              className="text-xs font-bold text-emerald-800 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
            >
              <span>View All / सभी देखें</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentSales.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No sales invoices generated yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {recentSales.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-2xl bg-slate-50 hover:bg-blue-50/40 transition-colors border border-slate-100 flex items-center justify-between"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-xs text-slate-900 truncate">
                      {s.customerName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Invoice #{s.invoiceNo} • {formatDate(s.date)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-slate-900">
                      {formatINR(s.totalAmount)}
                    </div>
                    <span
                      className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        s.paymentStatus === 'PAID'
                          ? 'bg-emerald-100 text-emerald-800'
                          : s.paymentStatus === 'PARTIAL'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {s.paymentStatus}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
