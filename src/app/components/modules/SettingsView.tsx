import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import {
  Settings,
  Building2,
  Download,
  Save,
  CheckCircle2,
  ShieldCheck,
  CreditCard,
  FileSpreadsheet,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  deliverFile,
  generateAllDataExcelFile,
  type GeneratedExcelFile,
} from '../../utils/excelExport';

export const SettingsView: React.FC = () => {
  const {
    businessProfile,
    updateBusinessProfile,
    materials,
    products,
    boms,
    productionBatches,
    sales,
    customers,
    workers,
    wages,
    expenses,
    stockLedger,
  } = useData();

  const { user } = useAuth();

  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [exportError, setExportError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');
  const [generatedExcel, setGeneratedExcel] = useState<GeneratedExcelFile | null>(null);

  // Form State
  const [businessName, setBusinessName] = useState(
    businessProfile?.businessName || 'Karni Productions'
  );
  const [tagline, setTagline] = useState(
    businessProfile?.tagline || 'The Art of Perfect Packaging'
  );
  const [ownerName, setOwnerName] = useState(
    businessProfile?.ownerName || 'Karni Productions'
  );
  const [phone, setPhone] = useState(businessProfile?.phone || '8955969219');
  const [email, setEmail] = useState(businessProfile?.email || user?.email || 'karniproductions@gmail.com');
  const [address, setAddress] = useState(
    businessProfile?.address || 'शाम मंदिर के अगले वाली गली, नियर कुच्चीपला विष्णुजी मंदिर, वार्ड नंबर 17, छेताखेरी, तालछापर'
  );
  const [city, setCity] = useState(businessProfile?.city || 'तालछापर');
  const [state, setState] = useState(businessProfile?.state || 'राजस्थान');
  const [gstin, setGstin] = useState(businessProfile?.gstin || '');
  const [bankName, setBankName] = useState(businessProfile?.bankName || 'State Bank of India');
  const [accountNo, setAccountNo] = useState(businessProfile?.accountNo || '');
  const [ifsc, setIfsc] = useState(businessProfile?.ifsc || '');
  const [upiId, setUpiId] = useState(businessProfile?.upiId || '8955969219@upi');
  const [logoUrl, setLogoUrl] = useState(
    businessProfile?.logoUrl || '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png'
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);
    try {
      await updateBusinessProfile({
        businessName: businessName.trim(),
        tagline: tagline.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        gstin: gstin.trim(),
        bankName: bankName.trim(),
        accountNo: accountNo.trim(),
        ifsc: ifsc.trim(),
        upiId: upiId.trim(),
        logoUrl: logoUrl.trim(),
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleExportAllData = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    setExportSuccess('');
    setExportProgress('Export शुरू हो रहा है…');
    try {
      const result = await generateAllDataExcelFile(({ completed, total, collection }) => {
        setExportProgress(`पढ़ा जा रहा है: ${collection} (${Math.min(completed + 1, total)}/${total})`);
      });
      setGeneratedExcel(result);
      setExportSuccess(
        `Excel तैयार है: ${result.sourceRecordCount} source records, ${result.sheetCount} sheets. Download शुरू किया गया है।`
      );
      await deliverFile(result.blob, result.fileName);
    } catch (error) {
      console.error('Excel export failed:', error);
      setExportError(error instanceof Error ? error.message : 'Excel export नहीं हो सका। कृपया फिर कोशिश करें।');
    } finally {
      setExporting(false);
      setExportProgress('');
    }
  };

  const handleDownloadGeneratedExcel = () => {
    if (!generatedExcel) return;
    setExportError('');
    void deliverFile(generatedExcel.blob, generatedExcel.fileName).catch((error: unknown) => {
      setExportError(error instanceof Error ? error.message : 'Excel download नहीं हो सका।');
    });
  };

  const handleExportBackup = () => {
    const backupData = {
      exportedAt: new Date().toISOString(),
      businessProfile,
      materials,
      products,
      boms,
      productionBatches,
      sales,
      customers,
      workers,
      wages,
      expenses,
      stockLedger,
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sweetbox_manager_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Settings className="w-6 h-6 text-emerald-800" />
            <span>Factory Settings & Profile / सेटिंग्स व डेटा</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            फ़ैक्टरी का नाम, जीएसटी नंबर, बैंक विवरण और डेटा बैकअप प्रबंधित करें
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportAllData}
            disabled={exporting}
            className="px-3.5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:cursor-wait"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            <span>{exporting ? 'Exporting…' : 'Export All Data / पूरा डेटा Excel'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>Export JSON Backup / बैकअप</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Complete Read-only Excel Export</h3>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                सभी पुराने और नए records, line items, stock ledger, payments और masters अलग sheets में। Export से database में कोई बदलाव नहीं होता।
              </p>
            </div>
          </div>
          {generatedExcel && !exporting && (
            <button
              type="button"
              onClick={handleDownloadGeneratedExcel}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Excel Again</span>
            </button>
          )}
        </div>
        {exportProgress && (
          <p role="status" className="text-xs font-semibold text-slate-600 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" /> {exportProgress}
          </p>
        )}
        {exportSuccess && (
          <p role="status" className="text-xs font-semibold text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" /> {exportSuccess}
          </p>
        )}
        {exportError && (
          <p role="alert" className="text-xs font-semibold text-red-700 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" /> Export पूरा नहीं हुआ: {exportError}
          </p>
        )}
      </div>

      {/* Main Settings Form */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        {/* Factory / Business Profile Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-emerald-800" />
                <span>Business & Factory Information</span>
              </h3>
              <p className="text-xs text-slate-500">
                This appears on your printable GST invoices and delivery challans
              </p>
            </div>
            {savedSuccess && (
              <span className="flex items-center gap-1 text-xs font-bold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Saved Successfully!</span>
              </span>
            )}
          </div>

          {/* Official Logo Banner */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
            <div className="bg-white p-2.5 rounded-2xl border border-slate-200/80 shadow-xs shrink-0 flex items-center justify-center">
              <img
                src={logoUrl || '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png'}
                alt="Karni Productions Logo"
                className="h-16 w-auto object-contain"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div className="flex-1 w-full text-center sm:text-left">
              <div className="text-xs font-extrabold text-slate-800">
                Official Branding Asset (Karni Productions)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Printed on all tax invoices, challans, delivery notes, and displayed in the app header & navigation.
              </div>
              <input
                type="text"
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png"
                className="mt-2 w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-600 focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Manufacturing Unit / Business Name *
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Shree Ganesh Sweet Box Packaging"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Tagline / व्यापार विवरण
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="e.g. Premium Mithai, Kaju Katli & Rigid Box Makers"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Owner Name / प्रोपराइटर
              </label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Kunj Tiwari"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Phone Number / मोबाइल नंबर
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="factory@business.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Factory Address / कारखाना का पता
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Plot No. 42, Packaging Industrial Zone, GIDC"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                City, State / शहर व राज्य
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Jaipur"
                  className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Rajasthan"
                  className="w-full px-2.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              GSTIN / GST Number
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              placeholder="08AAFCG1234M1ZV"
              className="w-full max-w-sm px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-bold uppercase focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Bank & Payment Information Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-7 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-800" />
                <span>Bank Details & UPI for Invoices</span>
              </h3>
              <p className="text-xs text-slate-500">
                Printed on bills for customer NEFT / RTGS and UPI QR scan payments
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Bank Name
              </label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. HDFC Bank Ltd / State Bank of India"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Account Number
              </label>
              <input
                type="text"
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                placeholder="50200034982103"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                IFSC Code
              </label>
              <input
                type="text"
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value)}
                placeholder="HDFC0001234"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-mono uppercase font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                UPI ID / VPA
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="shreeganeshboxes@okaxis"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none text-emerald-800"
              />
            </div>
          </div>

          <div className="pt-3">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving Profile...' : 'Save Settings / सेटिंग्स सुरक्षित करें'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* System & Architecture Info */}
      <div className="bg-slate-100/70 rounded-3xl p-5 border border-slate-200 text-xs space-y-2 text-slate-600">
        <div className="flex items-center gap-2 text-slate-900 font-bold">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <span>System Information & Real-time Cloud Architecture</span>
        </div>
        <p className="text-[11px] leading-relaxed">
          • <strong>Cloud Database</strong> is configured as the active single source of truth. All stock deductions, purchase bills, and production batches are committed in atomic batches.
        </p>
        <p className="text-[11px] leading-relaxed">
          • <strong>Single Account Sync:</strong> Use the exact same email and password ({user?.email}) on your Android/iOS mobile phone browser or installed PWA and desktop PC for 100% unified real-time synchronization.
        </p>
        <p className="text-[11px] leading-relaxed">
          • <strong>Currency & Localization:</strong> Indian Rupee (INR ₹) and Indian date standard format (DD-MM-YYYY) are enforced throughout all modules.
        </p>
      </div>
    </div>
  );
};
