import React, { useState } from 'react';
import { ActiveTab } from '../types';
import { useData } from '../context/DataContext';
import {
  LayoutDashboard,
  Factory,
  Receipt,
  Boxes,
  Grid,
  X,
  ShoppingCart,
  ScrollText,
  Users,
  HardHat,
  WalletCards,
  BookOpenCheck,
  BarChart3,
  Settings,
  PackageCheck,
  Layers,
  Truck,
  Warehouse,
} from 'lucide-react';

interface BottomNavProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, setActiveTab }) => {
  const { stats } = useData();
  const [showMoreDrawer, setShowMoreDrawer] = useState(false);

  const mainTabs = [
    {
      id: 'dashboard' as ActiveTab,
      labelEn: 'Home',
      labelHi: 'होम',
      icon: LayoutDashboard,
    },
    {
      id: 'production' as ActiveTab,
      labelEn: 'Produce',
      labelHi: 'उत्पादन',
      icon: Factory,
    },
    {
      id: 'sales' as ActiveTab,
      labelEn: 'Sales',
      labelHi: 'बिक्री',
      icon: Receipt,
    },
    {
      id: 'box_stock' as ActiveTab,
      labelEn: 'Stock',
      labelHi: 'स्टॉक',
      icon: Boxes,
      badge: stats.lowStockBoxesCount > 0 ? stats.lowStockBoxesCount : undefined,
    },
  ];

  const moreItems: {
    id: ActiveTab;
    labelEn: string;
    labelHi: string;
    icon: React.ComponentType<{ className?: string }>;
    desc: string;
  }[] = [
    {
      id: 'purchases',
      labelEn: 'Raw Material Purchase',
      labelHi: 'कच्चा माल खरीद',
      icon: ShoppingCart,
      desc: 'Paper, board, glue bills & vendors',
    },
    {
      id: 'suppliers',
      labelEn: 'Suppliers & Bakaya',
      labelHi: 'सप्लायर व हिसाब',
      icon: Truck,
      desc: 'Mayank Bakoliya, bills & payments',
    },
    {
      id: 'opening_stock',
      labelEn: 'Opening Stock',
      labelHi: 'शुरुआती स्टॉक',
      icon: Warehouse,
      desc: 'Initial raw materials and box balance',
    },
    {
      id: 'material_stock',
      labelEn: 'Raw Material Inventory',
      labelHi: 'कच्चा माल स्टॉक',
      icon: Boxes,
      desc: 'Check live raw sheets & glue level',
    },
    {
      id: 'patti_master',
      labelEn: 'Patti Master & Calculator',
      labelHi: 'पट्टी मास्टर',
      icon: Layers,
      desc: '5KG, 2KG, 1KG, 1/2KG conversion & stock',
    },
    {
      id: 'bom',
      labelEn: 'Production Recipe (BOM)',
      labelHi: 'लागत फॉर्मूला',
      icon: ScrollText,
      desc: 'Materials required per 100/1000 boxes',
    },
    {
      id: 'customers',
      labelEn: 'Customers & Khatta',
      labelHi: 'ग्राहक व उधारी',
      icon: Users,
      desc: 'Sweet shops, balances & payments',
    },
    {
      id: 'wages',
      labelEn: 'Labour & Karigar Wages',
      labelHi: 'कारीगर व मजदूरी',
      icon: HardHat,
      desc: 'Attendance, piece-rate & advances',
    },
    {
      id: 'expenses',
      labelEn: 'Daily Factory Expenses',
      labelHi: 'दैनिक खर्चे',
      icon: WalletCards,
      desc: 'Rent, electricity, transport, tea',
    },
    {
      id: 'accounting',
      labelEn: 'Daily Cashbook & Accounts',
      labelHi: 'रोकड़ बही व हिसाब',
      icon: BookOpenCheck,
      desc: 'Cash/Bank balance, receivables & P&L',
    },
    {
      id: 'reports',
      labelEn: 'Reports & Analytics',
      labelHi: 'रिपोर्ट्स व ब्यौरा',
      icon: BarChart3,
      desc: 'Stock valuation, sales register, PDF print',
    },
    {
      id: 'settings',
      labelEn: 'Factory Settings',
      labelHi: 'सेटिंग्स व बैकअप',
      icon: Settings,
      desc: 'GSTIN, profile, data backup & demo seed',
    },
  ];

  const handleSelectTab = (id: ActiveTab) => {
    setActiveTab(id);
    setShowMoreDrawer(false);
  };

  return (
    <>
      {/* Fixed Bottom Navigation Bar for Mobile */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-[env(safe-area-inset-bottom)] px-2 shadow-lg">
        <div className="flex items-center justify-around h-16">
          {mainTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`relative flex-1 py-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                  isActive ? 'text-emerald-700 font-bold scale-105' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
                  {tab.badge !== undefined && (
                    <span className="absolute -top-1 -right-2 bg-red-600 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center border border-white">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] tracking-tight mt-0.5 font-bold">{tab.labelEn}</span>
                <span className="text-[8px] -mt-0.5 text-slate-400 font-medium">{tab.labelHi}</span>

                {isActive && (
                  <span className="absolute bottom-0 w-8 h-1 rounded-t-full bg-emerald-600" />
                )}
              </button>
            );
          })}

          {/* More button */}
          <button
            type="button"
            onClick={() => setShowMoreDrawer(true)}
            className={`flex-1 py-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
              showMoreDrawer ? 'text-emerald-700 font-bold' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Grid className="w-5 h-5 stroke-2" />
            <span className="text-[10px] tracking-tight mt-0.5 font-bold">More</span>
            <span className="text-[8px] -mt-0.5 text-slate-400 font-medium">अन्य मेनू</span>
          </button>
        </div>
      </nav>

      {/* Slide-Up Drawer for "More" Modules */}
      {showMoreDrawer && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => setShowMoreDrawer(false)}
          />

          {/* Drawer Sheet */}
          <div className="relative bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] animate-in slide-in-from-bottom duration-200">
            {/* Grab handle */}
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mt-3 mb-1" />

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">All Factory Modules</h3>
                <p className="text-xs text-slate-500">सभी व्यावसायिक मॉड्यूल चुनें</p>
              </div>
              <button
                type="button"
                onClick={() => setShowMoreDrawer(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grid of All Other Modules */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const isCurrent = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full p-3 rounded-2xl flex items-center gap-3.5 transition-all text-left cursor-pointer border ${
                      isCurrent
                        ? 'bg-emerald-50 border-emerald-300 shadow-xs'
                        : 'bg-white hover:bg-slate-50 border-slate-200/70'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {item.labelEn}
                        </span>
                        <span className="text-xs text-emerald-800 font-semibold">
                          {item.labelHi}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{item.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
