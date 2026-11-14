import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { ActiveTab } from './types';

// Modules
import { DashboardView } from './components/modules/DashboardView';
import { RawMaterialPurchaseView } from './components/modules/RawMaterialPurchaseView';
import { RawMaterialStockView } from './components/modules/RawMaterialStockView';
import { ProductionManagementView } from './components/modules/ProductionManagementView';
import { ProductionBOMView } from './components/modules/ProductionBOMView';
import { ReadyBoxStockView } from './components/modules/ReadyBoxStockView';
import { SalesManagementView } from './components/modules/SalesManagementView';
import { CustomerManagementView } from './components/modules/CustomerManagementView';
import { LabourWagesView } from './components/modules/LabourWagesView';
import { DailyExpensesView } from './components/modules/DailyExpensesView';
import { AccountingView } from './components/modules/AccountingView';
import { ReportsView } from './components/modules/ReportsView';
import { SettingsView } from './components/modules/SettingsView';
import { PattiMasterView } from './components/modules/PattiMasterView';
import { SupplierMasterView } from './components/modules/SupplierMasterView';
import { OpeningStockView } from './components/modules/OpeningStockView';
import { ProductMasterView } from './components/modules/ProductMasterView';
import { Package } from 'lucide-react';

const MainLayout: React.FC = () => {
  const { user } = useAuth();
  const { loading: dataLoading } = useData();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Quick Action triggers
  const handleQuickAction = (type: 'production' | 'sale' | 'purchase') => {
    if (type === 'production') setActiveTab('production');
    if (type === 'sale') setActiveTab('sales');
    if (type === 'purchase') setActiveTab('purchases');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900 font-sans antialiased">
      {/* Top Header */}
      <Header
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        setActiveTab={setActiveTab}
        onOpenQuickActionModal={handleQuickAction}
      />

      <div className="flex-1 flex min-w-0 overflow-hidden">
        {/* Desktop Sidebar */}
        <div className="hidden lg:block h-[calc(100vh-61px)] sticky top-[61px]">
          <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
        </div>

        {/* Mobile Slide-in Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative w-72 max-w-[calc(100vw-2rem)] bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
              <Sidebar
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                onCloseMobileMenu={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Main Module Content View */}
        <main className="app-main flex-1 min-w-0 max-w-full overflow-y-auto overflow-x-hidden px-4 pt-5 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-6 max-w-7xl mx-auto w-full">
          {dataLoading ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-3">
              <div className="w-10 h-10 border-3 border-emerald-700 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-semibold text-slate-500">
                Syncing with Cloud Database... / डेटा सिंक हो रहा है
              </p>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  setActiveTab={setActiveTab}
                  onOpenQuickActionModal={handleQuickAction}
                />
              )}

              {activeTab === 'product_master' && <ProductMasterView />}

              {activeTab === 'purchases' && <RawMaterialPurchaseView />}

              {activeTab === 'suppliers' && <SupplierMasterView />}

              {activeTab === 'opening_stock' && <OpeningStockView />}

              {activeTab === 'material_stock' && <RawMaterialStockView />}

              {activeTab === 'patti_master' && (
                <PattiMasterView
                  onNavigateToPurchase={() => setActiveTab('purchases')}
                />
              )}

              {activeTab === 'production' && <ProductionManagementView />}

              {activeTab === 'bom' && <ProductionBOMView />}

              {activeTab === 'box_stock' && <ReadyBoxStockView />}

              {activeTab === 'sales' && <SalesManagementView />}

              {activeTab === 'customers' && <CustomerManagementView />}

              {activeTab === 'wages' && <LabourWagesView />}

              {activeTab === 'expenses' && <DailyExpensesView />}

              {activeTab === 'accounting' && <AccountingView />}

              {activeTab === 'reports' && <ReportsView />}

              {activeTab === 'settings' && <SettingsView />}
            </>
          )}
        </main>
      </div>

      {/* Mobile-First Bottom Navigation Bar */}
      <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
    </div>
  );
};

const RootApp: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-white space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-emerald-800 flex items-center justify-center text-white shadow-xl animate-pulse">
          <Package className="w-9 h-9 text-emerald-300" />
        </div>
        <div className="text-center">
          <h2 className="text-xl font-bold tracking-tight">SweetBox Manager</h2>
          <p className="text-xs text-emerald-300 font-medium mt-1">
            Loading Manufacturing ERP System...
          </p>
        </div>
        <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <DataProvider>
      <MainLayout />
    </DataProvider>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <RootApp />
    </AuthProvider>
  );
}
