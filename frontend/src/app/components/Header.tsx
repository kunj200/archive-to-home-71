import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatDate, getTodayDate } from '../utils/formatters';
import {
  Package,
  Calendar,
  LogOut,
  User,
  CheckCircle2,
  PlusCircle,
  Menu,
} from 'lucide-react';
import { ActiveTab } from '../types';

interface HeaderProps {
  onOpenMobileMenu?: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenQuickActionModal: (type: 'production' | 'sale' | 'purchase') => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileMenu,
  setActiveTab,
  onOpenQuickActionModal,
}) => {
  const { user, logout } = useAuth();
  const { businessProfile } = useData();
  const [showQuickDropdown, setShowQuickDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const logoSrc =
    businessProfile?.logoUrl ||
    '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-6 py-3 transition-shadow">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:justify-between sm:gap-3">
        {/* Left: Mobile hamburger & Logo / Title */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden shrink-0 p-2 rounded-xl text-slate-600 hover:text-emerald-800 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-6 h-6" />
            </button>
          )}

          <div
            onClick={() => setActiveTab('dashboard')}
            className="flex min-w-0 items-center gap-2.5 cursor-pointer select-none group"
          >
            <div className="h-10 shrink-0 px-1.5 sm:px-2 py-0.5 rounded-xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center overflow-hidden group-hover:scale-105 transition-transform">
              <img
                src={logoSrc}
                alt="Karni Productions"
                className="h-8 max-w-[72px] sm:max-w-[130px] object-contain"
              />
            </div>
            <div className="hidden min-w-0 sm:block">
              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate text-base lg:text-lg font-black text-slate-900 tracking-tight leading-tight">
                  {businessProfile?.businessName || 'Karni Productions'}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  Cloud Synced
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium truncate max-w-[260px] sm:max-w-none">
                {businessProfile?.tagline || 'Sweet Box Manufacturing • मिठाई डिब्बा निर्माण'}
              </p>
            </div>
          </div>
        </div>

        {/* Right side: Date, Quick Action, Profile/Logout */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          {/* Indian Date Badge */}
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-emerald-700" />
            <span>{formatDate(getTodayDate())}</span>
          </div>

          {/* Quick Action Button with Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowQuickDropdown(!showQuickDropdown)}
              className="inline-flex shrink-0 items-center gap-1.5 p-2.5 sm:px-3.5 sm:py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs lg:text-sm font-bold shadow-xs hover:shadow transition-all cursor-pointer active:scale-95"
              aria-label="Create new transaction / नया जोड़ें"
            >
              <PlusCircle className="w-4 h-4" />
              <span className="hidden sm:inline">+ New / नया जोड़ें</span>
            </button>

            {showQuickDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowQuickDropdown(false)}
                />
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickDropdown(false);
                      onOpenQuickActionModal('production');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    <div>
                      <div className="font-bold">Production Batch</div>
                      <div className="text-[10px] text-slate-500">दैनिक उत्पादन बैच दर्ज करें</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickDropdown(false);
                      onOpenQuickActionModal('sale');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer border-t border-slate-100"
                  >
                    <span className="w-2 h-2 rounded-full bg-blue-600" />
                    <div>
                      <div className="font-bold">Sales Invoice / Bill</div>
                      <div className="text-[10px] text-slate-500">ग्राहक के लिए नया बिल बनाएं</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickDropdown(false);
                      onOpenQuickActionModal('purchase');
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer border-t border-slate-100"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-600" />
                    <div>
                      <div className="font-bold">Purchase Raw Material</div>
                      <div className="text-[10px] text-slate-500">कागज़, बोर्ड, गम की खरीद दर्ज करें</div>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* User Profile / Logout Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="w-9 h-9 shrink-0 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-xs border border-slate-200 transition-colors cursor-pointer"
              title={user?.email || 'User Account'}
            >
              <User className="w-4 h-4 text-emerald-800" />
            </button>

            {showUserDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowUserDropdown(false)}
                />
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {user?.displayName || businessProfile?.ownerName || 'Sweet Box Factory Owner'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      setActiveTab('settings');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <span>Business Profile / फ़ैक्टरी सेटिंग्स</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowUserDropdown(false);
                      logout();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2 cursor-pointer mt-1"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout / लॉगआउट</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
