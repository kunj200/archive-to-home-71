// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React from 'react';
import { ActiveTab } from '../types';
import { useData } from '../context/DataContext';
import {
  LayoutDashboard,
  ShoppingCart,
  Boxes,
  Layers,
  Factory,
  ScrollText,
  PackageCheck,
  Receipt,
  Users,
  HardHat,
  WalletCards,
  BookOpenCheck,
  BarChart3,
  Settings,
  AlertTriangle,
  Truck,
  Warehouse,
  Package,
} from 'lucide-react';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onCloseMobileMenu?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onCloseMobileMenu,
}) => {
  const { stats, businessProfile } = useData();

  const navItems: {
    id: ActiveTab;
    labelEn: string;
    labelHi: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
    badgeColor?: string;
  }[] = [
    {
      id: 'dashboard',
      labelEn: 'Dashboard',
      labelHi: 'डैशबोर्ड',
      icon: LayoutDashboard,
    },
    {
      id: 'product_master',
      labelEn: 'Product & Material Master',
      labelHi: 'उत्पाद व सामग्री मास्टर',
      icon: Package,
    },
    {
      id: 'purchases',
      labelEn: 'Raw Material Purchase',
      labelHi: 'कच्चा माल खरीद',
      icon: ShoppingCart,
    },
    {
      id: 'suppliers',
      labelEn: 'Suppliers & Bakaya',
      labelHi: 'सप्लायर व हिसाब',
      icon: Truck,
      badge: stats.totalPayables > 0 ? `₹${Math.round(stats.totalPayables / 1000)}k` : undefined,
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    },
    {
      id: 'material_stock',
      labelEn: 'Raw Material Stock',
      labelHi: 'कच्चा माल स्टॉक',
      icon: Boxes,
      badge: stats.lowStockMaterialsCount > 0 ? stats.lowStockMaterialsCount : undefined,
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
    },
    {
      id: 'opening_stock',
      labelEn: 'Opening Stock',
      labelHi: 'शुरुआती स्टॉक',
      icon: Warehouse,
    },
    {
      id: 'patti_master',
      labelEn: 'Patti Master',
      labelHi: 'पट्टी मास्टर',
      icon: Layers,
    },
    {
      id: 'production',
      labelEn: 'Production Batches',
      labelHi: 'दैनिक उत्पादन',
      icon: Factory,
    },
    {
      id: 'bom',
      labelEn: 'Recipe / BOM',
      labelHi: 'लागत फॉर्मूला',
      icon: ScrollText,
    },
    {
      id: 'box_stock',
      labelEn: 'Ready Box Stock',
      labelHi: 'तैयार डिब्बा स्टॉक',
      icon: PackageCheck,
      badge: stats.lowStockBoxesCount > 0 ? stats.lowStockBoxesCount : undefined,
      badgeColor: 'bg-red-100 text-red-800 border-red-300',
    },
    {
      id: 'sales',
      labelEn: 'Sales & Invoices',
      labelHi: 'बिक्री व चालान',
      icon: Receipt,
    },
    {
      id: 'customers',
      labelEn: 'Customers & Khatta',
      labelHi: 'ग्राहक व उधारी',
      icon: Users,
    },
    {
      id: 'wages',
      labelEn: 'Labour & Wages',
      labelHi: 'कारीगर व मजदूरी',
      icon: HardHat,
    },
    {
      id: 'expenses',
      labelEn: 'Daily Expenses',
      labelHi: 'दैनिक खर्चे',
      icon: WalletCards,
    },
    {
      id: 'accounting',
      labelEn: 'Accounting & Cashbook',
      labelHi: 'रोकड़ बही व हिसाब',
      icon: BookOpenCheck,
    },
    {
      id: 'reports',
      labelEn: 'Reports & Analytics',
      labelHi: 'रिपोर्ट्स व ब्यौरा',
      icon: BarChart3,
    },
    {
      id: 'settings',
      labelEn: 'Settings & Profile',
      labelHi: 'सेटिंग्स व डेटा',
      icon: Settings,
    },
  ];

  const handleSelect = (id: ActiveTab) => {
    setActiveTab(id);
    if (onCloseMobileMenu) {
      onCloseMobileMenu();
    }
  };

  const logoSrc =
    businessProfile?.logoUrl ||
    '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png';

  return (
    <aside className="w-full lg:w-68 bg-white border-r border-slate-200 flex flex-col h-full shrink-0 select-none">
      {/* Brand Header inside Sidebar */}
      <div className="p-4 border-b border-slate-100 hidden lg:block">
        <div className="flex items-center gap-2.5">
          <div className="h-10 px-2 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center overflow-hidden">
            <img
              src={logoSrc}
              alt="Karni Productions"
              className="h-8 max-w-[120px] object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="font-black text-sm tracking-tight text-slate-900 truncate">
              {businessProfile?.businessName || 'Karni Productions'}
            </div>
            <div className="text-[10px] text-emerald-800 font-bold uppercase tracking-wider truncate">
              Sweet Box ERP
            </div>
          </div>
        </div>
      </div>

      {/* Nav List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium text-xs lg:text-sm transition-all cursor-pointer group ${
                isActive
                  ? 'bg-emerald-800 text-white font-bold shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform group-hover:scale-110 ${
                    isActive ? 'text-emerald-300' : 'text-slate-500'
                  }`}
                />
                <div className="text-left truncate">
                  <div className="truncate">{item.labelEn}</div>
                  <div
                    className={`text-[10px] truncate ${
                      isActive ? 'text-emerald-200 font-normal' : 'text-slate-600'
                    }`}
                  >
                    {item.labelHi}
                  </div>
                </div>
              </div>

              {item.badge !== undefined && (
                <span
                  className={`shrink-0 ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-0.5 ${
                    isActive
                      ? 'bg-emerald-700 text-white border-emerald-600'
                      : item.badgeColor || 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  <AlertTriangle className="w-2.5 h-2.5" />
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer Info */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70 text-[11px] text-slate-500">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-700">SweetBox v2.0 PWA</span>
          <span className="text-emerald-700 font-bold">INR ₹ Active</span>
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5">
          Mobile & Desktop Unified Database
        </div>
      </div>
    </aside>
  );
};
