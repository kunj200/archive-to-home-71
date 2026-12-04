import { compareEntryDesc } from '../../utils/entrySort';
import React, { useMemo, useRef, useState } from 'react';
import { useData } from '../../context/DataContext';
import { formatINR, formatIndianNumber, formatDate, getTodayDate, WORKER_ROLES } from '../../utils/formatters';
import { PaymentMethod, Worker, WageRecord } from '../../types';
import { calculateLabourPayroll } from '../../utils/labourPayroll';
import { isDemoWorker } from '../../utils/productionWorkers';
import {
  HardHat,
  Plus,
  Search,
  Phone,
  Coins,
  Calendar,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  UserCheck,
} from 'lucide-react';

export const LabourWagesView: React.FC = () => {
  const { workers, wages, productionBatches, addWorker, updateWorker, recordWage } = useData();
  const labourReport = useMemo(
    () => calculateLabourPayroll(workers, productionBatches, wages),
    [workers, productionBatches, wages],
  );
  const eligibleWageWorkers = useMemo(() => workers.filter((worker) => !isDemoWorker(worker)), [workers]);

  const [search, setSearch] = useState('');
  const [showAddWorkerModal, setShowAddWorkerModal] = useState(false);
  const [showWageModal, setShowWageModal] = useState(false);
  const [selectedWorkerForWage, setSelectedWorkerForWage] = useState<Worker | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [payLabourOnly, setPayLabourOnly] = useState(false);
  const wageSubmissionInFlight = useRef(false);
  const wageRequestId = useRef('');

  // New Worker Form
  const [name, setName] = useState('');
  const [role, setRole] = useState<Worker['role']>('DIE_CUTTER');
  const [phone, setPhone] = useState('');
  const [wageType, setWageType] = useState<Worker['wageType']>('DAILY');
  const [rate, setRate] = useState<number | ''>(650);
  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [workerActive, setWorkerActive] = useState(true);
  const [confirmEdit, setConfirmEdit] = useState(false);
  const [workerError, setWorkerError] = useState('');

  // Wage / Advance Form
  const [wageDate, setWageDate] = useState(getTodayDate());
  const [recordType, setRecordType] = useState<WageRecord['type']>('WAGE_PAYMENT');
  const [wageAmount, setWageAmount] = useState<number | ''>(650);
  const [wageStatus, setWageStatus] = useState<WageRecord['status']>('PAID');
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>('CASH');
  const [remarks, setRemarks] = useState('');

  const resetWorkerForm = () => {
    setName('');
    setRole('DIE_CUTTER');
    setPhone('');
    setWageType('DAILY');
    setRate(650);
    setEditingWorker(null);
    setWorkerActive(true);
    setConfirmEdit(false);
    setWorkerError('');
  };

  const handleOpenEditWorker = (w: Worker) => {
    resetWorkerForm();
    setEditingWorker(w);
    setName(w.name);
    setRole(w.role);
    setPhone(w.phone || '');
    setWageType(w.wageType);
    setRate(Number(w.rate) || 0);
    setWorkerActive(w.active !== false);
    setShowAddWorkerModal(true);
  };

  const handleOpenAddWorker = () => {
    resetWorkerForm();
    setShowAddWorkerModal(true);
  };

  const handleOpenRecordWage = (w?: Worker) => {
    if (isDemoWorker(w)) return;
    const worker = w || eligibleWageWorkers[0];
    setSelectedWorkerForWage(worker || null);
    setPayLabourOnly(false);
    setWageDate(getTodayDate());
    setRecordType('WAGE_PAYMENT');
    setWageAmount(worker ? worker.rate : 650);
    setWageStatus('PAID');
    setPaymentMode('CASH');
    setRemarks('');
    wageRequestId.current = crypto.randomUUID();
    setShowWageModal(true);
  };

  const handleOpenPayLabour = (workerId: string) => {
    const worker = workers.find((item) => item.id === workerId);
    if (!worker || isDemoWorker(worker)) return;
    const balance = labourReport.workers.find((row) => row.workerId === workerId);
    setSelectedWorkerForWage(worker);
    setPayLabourOnly(true);
    setWageDate(getTodayDate());
    setRecordType('WAGE_PAYMENT');
    setWageAmount(balance && balance.remainingPayable > 0 ? balance.remainingPayable : worker.rate);
    setWageStatus('PAID');
    setPaymentMode('CASH');
    setRemarks('');
    wageRequestId.current = crypto.randomUUID();
    setShowWageModal(true);
  };

  const handleCreateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!name.trim() || rate === '' || Number(rate) < 0) return;
    if (editingWorker) {
      const duplicate = workers.some((w) => w.id !== editingWorker.id && w.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (duplicate) { setWorkerError('Another worker already has this name.'); return; }
      if (!confirmEdit) { setConfirmEdit(true); return; }
      setSubmitting(true);
      try {
        await updateWorker(editingWorker.id, {
          name: name.trim(),
          role,
          phone: phone.trim(),
          wageType,
          rate: Number(rate),
          active: workerActive,
        });
        setShowAddWorkerModal(false);
        resetWorkerForm();
      } catch (err) {
        console.error(err);
        setWorkerError('Could not save changes. Please try again.');
        setConfirmEdit(false);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await addWorker({
        name: name.trim(),
        role,
        phone: phone.trim(),
        wageType,
        rate: Number(rate),
        active: true,
      });
      setShowAddWorkerModal(false);
      resetWorkerForm();
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateWageRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (wageSubmissionInFlight.current || submitting) return;
    if (!selectedWorkerForWage || !wageAmount || Number(wageAmount) <= 0) return;
    if (isDemoWorker(selectedWorkerForWage)) {
      alert('Demo workers cannot receive new labour entries. Their historical records are preserved.');
      return;
    }

    wageSubmissionInFlight.current = true;
    setSubmitting(true);
    try {
      await recordWage({
        workerId: selectedWorkerForWage.id,
        workerName: selectedWorkerForWage.name,
        date: wageDate,
        type: payLabourOnly ? 'WAGE_PAYMENT' : recordType,
        amount: Number(wageAmount),
        status: payLabourOnly ? 'PAID' : wageStatus,
        paymentMode,
        remarks: remarks.trim(),
      }, wageRequestId.current);
      wageRequestId.current = '';
      setShowWageModal(false);
    } catch (err) {
      console.error(err);
    } finally {
      wageSubmissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  const selectedWorkerPayable = labourReport.workers.find(
    (row) => row.workerId === selectedWorkerForWage?.id,
  )?.remainingPayable || 0;

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <HardHat className="w-6 h-6 text-emerald-800" />
            <span>Labour & Wages / कारीगर व मजदूरी</span>
          </h2>
          <p className="text-xs lg:text-sm text-slate-500 mt-0.5">
            डाई कटिंग मास्टर, पेस्टिंग कारीगर, दैनिक हाजिरी, उजरत (Piece-Rate) व अग्रिम (Advance) खाता
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleOpenRecordWage()}
            disabled={eligibleWageWorkers.length === 0}
            className="px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs lg:text-sm shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Coins className="w-4 h-4 text-emerald-700" />
            <span>+ Record Wage / मजदूरी भुगतान</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddWorker}
            className="px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-bold text-xs lg:text-sm shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add Worker / नया कारीगर</span>
          </button>
        </div>
      </div>

      {/* Live labour payable summary */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Labour Earned</div>
          <div className="text-lg font-black text-slate-900 mt-0.5">{formatINR(labourReport.totalLabourEarned)}</div>
          <div className="text-[10px] text-slate-400">कुल अर्जित मजदूरी • Production batches</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Labour Paid</div>
          <div className="text-lg font-black text-emerald-800 mt-0.5">{formatINR(labourReport.totalLabourPaid)}</div>
          <div className="text-[10px] text-emerald-700">कुल भुगतान • PAID wages only</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase">Total Advances</div>
          <div className="text-lg font-black text-amber-700 mt-0.5">{formatINR(labourReport.totalAdvances)}</div>
          <div className="text-[10px] text-amber-700">कुल अग्रिम • PAID advances only</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-xs">
          <div className="text-[11px] font-bold text-rose-600 uppercase">Pending Labour Payable</div>
          <div className="text-lg font-black text-rose-700 mt-0.5">{formatINR(labourReport.totalPendingPayable)}</div>
          <div className="text-[10px] text-slate-500">अभी देय मजदूरी • Credit: {formatINR(labourReport.totalCreditBalance)}</div>
        </div>
      </div>

      {/* Worker-wise payable register */}
      <section className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-extrabold text-base text-slate-900">Worker-wise Labour Payable / कारीगर देय मजदूरी</h3>
            <p className="text-xs text-slate-500 mt-0.5">Earned from production − paid wages − paid advances; pending records are excluded.</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search worker..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {labourReport.workers.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-400">No worker labour records yet.</div>
        ) : (
          <>
            <div className="hidden 2xl:block overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full min-w-[960px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="p-3">Worker</th>
                    <th className="p-3 text-right">Batches</th>
                    <th className="p-3 text-right">Boxes</th>
                    <th className="p-3 text-right">Earned</th>
                    <th className="p-3 text-right">Wages Paid</th>
                    <th className="p-3 text-right">Advances</th>
                    <th className="p-3 text-right">Payable / Credit</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {labourReport.workers
                    .filter((row) => row.workerName.toLowerCase().includes(search.trim().toLowerCase()))
                    .map((row) => (
                      <tr key={row.key} className={row.isUnassigned ? 'bg-amber-50/60' : ''}>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{row.workerName}</div>
                          {!row.isKnownWorker && (
                            <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                              {row.isUnassigned ? 'Historical labour without a unique worker match' : 'Worker ID not found in Worker Master'}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right font-semibold">{formatIndianNumber(row.productionBatchCount)}</td>
                        <td className="p-3 text-right font-semibold">{formatIndianNumber(row.boxesProduced)}</td>
                        <td className="p-3 text-right font-bold">{formatINR(row.labourEarned)}</td>
                        <td className="p-3 text-right text-emerald-800 font-semibold">{formatINR(row.wagePaymentsPaid)}</td>
                        <td className="p-3 text-right text-amber-700 font-semibold">{formatINR(row.advancesPaid)}</td>
                        <td className="p-3 text-right">
                          <div className="font-black text-rose-700">{formatINR(row.remainingPayable)}</div>
                          {row.creditBalance > 0 && <div className="text-[10px] font-bold text-blue-700 mt-0.5">Credit: {formatINR(row.creditBalance)}</div>}
                        </td>
                        <td className="p-3 text-right">
                          {row.isKnownWorker && row.workerId ? (
                            <button
                              type="button"
                              onClick={() => handleOpenPayLabour(row.workerId!)}
                              disabled={isDemoWorker({ name: row.workerName })}
                              title={isDemoWorker({ name: row.workerName }) ? 'Demo worker: historical records only' : undefined}
                              className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {isDemoWorker({ name: row.workerName }) ? 'History only' : 'Pay Labour'}
                            </button>
                          ) : <span className="text-[10px] text-slate-400">Assign worker to pay</span>}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 2xl:hidden gap-3">
              {labourReport.workers
                .filter((row) => row.workerName.toLowerCase().includes(search.trim().toLowerCase()))
                .map((row) => (
                  <article key={row.key} className={`p-4 rounded-2xl border ${row.isUnassigned ? 'bg-amber-50/60 border-amber-200' : 'bg-slate-50 border-slate-200'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-sm text-slate-900 break-words">{row.workerName}</h4>
                        {!row.isKnownWorker && <p className="text-[10px] font-semibold text-amber-700 mt-1">{row.isUnassigned ? 'No unique Worker Master match' : 'Worker ID not found in Worker Master'}</p>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Payable</div>
                        <div className="text-lg font-black text-rose-700">{formatINR(row.remainingPayable)}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2 mt-3 pt-3 border-t border-slate-200 text-[11px]">
                      <div><span className="block text-slate-500">Batches</span><strong>{formatIndianNumber(row.productionBatchCount)}</strong></div>
                      <div><span className="block text-slate-500">Boxes</span><strong>{formatIndianNumber(row.boxesProduced)}</strong></div>
                      <div><span className="block text-slate-500">Earned</span><strong>{formatINR(row.labourEarned)}</strong></div>
                      <div><span className="block text-slate-500">Wages Paid</span><strong className="text-emerald-800">{formatINR(row.wagePaymentsPaid)}</strong></div>
                      <div><span className="block text-slate-500">Advances</span><strong className="text-amber-700">{formatINR(row.advancesPaid)}</strong></div>
                      {row.creditBalance > 0 && <div><span className="block text-slate-500">Advance / Credit</span><strong className="text-blue-700">{formatINR(row.creditBalance)}</strong></div>}
                    </div>
                    {row.isKnownWorker && row.workerId ? (
                      <button
                        type="button"
                        onClick={() => handleOpenPayLabour(row.workerId!)}
                        disabled={isDemoWorker({ name: row.workerName })}
                        title={isDemoWorker({ name: row.workerName }) ? 'Demo worker: historical records only' : undefined}
                        className="mt-3 w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isDemoWorker({ name: row.workerName }) ? 'History only / केवल इतिहास' : 'Pay Labour / मजदूरी भुगतान'}
                      </button>
                    ) : <p className="mt-3 text-[11px] font-semibold text-slate-500">Assign the production batch to a Worker Master record to make a labour payment.</p>}
                  </article>
                ))}
            </div>
          </>
        )}
        <p className="text-[11px] text-slate-500 leading-relaxed">Production labour is calculated here only and is not posted again as a wage expense. Overpayment remains a separate Advance / Credit Balance.</p>
      </section>

      {/* Two Column Layout: Workers Roster & Wage Transaction Log */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Workers Roster (1 Col) */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-extrabold text-base text-slate-900">
              Factory Workers / कारीगर सूची
            </h3>
            <span className="text-xs font-bold text-emerald-800">{workers.length} Members</span>
          </div>

          {workers.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No workers added. Click "+ Add Worker".
            </div>
          ) : (
            <div className="space-y-2.5">
              {workers.map((w) => (
                <div
                  key={w.id}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between space-y-2 hover:bg-emerald-50/40 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-xs text-slate-900">{w.name}{w.active === false && <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-200 text-slate-600">Inactive</span>}</div>
                      {w.phone && <div className="text-[10px] text-slate-500">{w.phone}</div>}
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {WORKER_ROLES[w.role]?.en || w.role} ({WORKER_ROLES[w.role]?.hi})
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {w.wageType === 'DAILY' ? 'Daily' : w.wageType === 'MONTHLY' ? 'Monthly' : 'Piece-rate'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60">
                    <span className="font-bold text-slate-700">
                      Rate: ₹{w.rate} {w.wageType === 'DAILY' ? '/day' : w.wageType === 'MONTHLY' ? '/month' : '/1000 pcs'}
                    </span>
                    <div className="flex gap-1.5">
                    <button
                      type="button"
                      aria-label={`Edit ${w.name}`}
                      onClick={() => handleOpenEditWorker(w)}
                      className="px-2.5 py-1 rounded-lg border border-emerald-700 text-emerald-800 hover:bg-emerald-50 font-bold text-[11px] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenRecordWage(w)}
                      disabled={isDemoWorker(w)}
                      title={isDemoWorker(w) ? 'Demo worker: historical records only' : undefined}
                      className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isDemoWorker(w) ? 'History' : '+ Pay'}
                    </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Wage Transaction History (2 Cols) */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Wage & Advance Payment Register
              </h3>
              <p className="text-xs text-slate-500">कारीगरों को किए गए दैनिक भुगतान व अग्रिम का ब्यौरा</p>
            </div>
          </div>

          {wages.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400">
              No wage payments recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {wages
                .slice()
                .sort(compareEntryDesc)
                .map((wg) => (
                  <div key={wg.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold ${
                          wg.type === 'ADVANCE'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        <Coins className="w-4 h-4" />
                      </div>

                      <div>
                        <div className="font-bold text-slate-900 text-xs">{wg.workerName}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatDate(wg.date)} • {wg.type.replace('_', ' ')} • {wg.paymentMode || 'CASH'}
                          {wg.remarks && ` • ${wg.remarks}`}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {formatINR(wg.amount)}
                      </div>
                      <span className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${wg.status === 'PAID' ? 'text-emerald-800 bg-emerald-50' : 'text-amber-800 bg-amber-50'}`}>
                        {wg.status}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Worker Modal */}
      {showAddWorkerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowAddWorkerModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl p-5 sm:p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <h3 className="font-extrabold text-lg text-slate-900 mb-1">
              {editingWorker ? 'Edit Karigar / कारीगर संपादित करें' : 'Add New Karigar / कारीगर जोड़ें'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">कारीगर का नाम, काम और मजदूरी दर भरें</p>

            <form onSubmit={handleCreateWorker} onChange={() => { if (confirmEdit) setConfirmEdit(false); }} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Worker Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rameshwar Lal"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs lg:text-sm font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Factory Role / काम का प्रकार
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Worker['role'])}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                >
                  {Object.entries(WORKER_ROLES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.en} ({v.hi})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Wage Type
                  </label>
                  <select
                    value={wageType}
                    onChange={(e) => setWageType(e.target.value as Worker['wageType'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="DAILY">Daily Wage / दिहाड़ी</option>
                    <option value="PIECE_RATE">Piece Rate / उजरत</option>
                    <option value="MONTHLY">Monthly / मासिक वेतन</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Wage Rate (₹) *
                  </label>
                  <input
                    type="number"
                    min={editingWorker ? '0' : '1'}
                    step="any"
                    required
                    value={rate}
                    onChange={(e) => setRate(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="₹ 650"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {editingWorker && (
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input type="checkbox" checked={workerActive} onChange={(e) => { setWorkerActive(e.target.checked); setConfirmEdit(false); }} />
                  Active worker / सक्रिय (inactive workers are hidden from new production entries; history is kept)
                </label>
              )}
              {workerError && <p className="text-xs font-bold text-red-600">{workerError}</p>}
              {editingWorker && confirmEdit && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800">
                  Confirm: save changes to {editingWorker.name}? Past production batches, wages and advances keep their recorded details; new entries will use the updated details.
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowAddWorkerModal(false); resetWorkerForm(); }}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingWorker ? (confirmEdit ? 'Confirm & Save / पुष्टि करें' : 'Save Changes / सुरक्षित करें') : 'Add Worker / सुरक्षित करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Wage Modal */}
      {showWageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
            onClick={() => !submitting && setShowWageModal(false)}
          />

          <div className="relative bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto shadow-2xl p-4 sm:p-6 border border-slate-100 z-10 animate-in zoom-in-95 duration-150">
            <h3 className="font-extrabold text-base text-slate-900 mb-1">
              {payLabourOnly ? 'Pay Labour / मजदूरी भुगतान' : 'Record Wage or Advance / मजदूरी या अग्रिम'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {payLabourOnly ? `Current pending payable: ${formatINR(selectedWorkerPayable)}` : 'दैनिक मजदूरी, अग्रिम या बोनस दर्ज करें'}
            </p>

            <form onSubmit={handleCreateWageRecord} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Worker / कारीगर *
                </label>
                <select
                  id="wage-worker"
                  aria-label="Worker / कारीगर"
                  required
                  disabled={payLabourOnly}
                  value={selectedWorkerForWage?.id || ''}
                  onChange={(e) => {
                    const w = workers.find((w) => w.id === e.target.value);
                    setSelectedWorkerForWage(w || null);
                    if (w) setWageAmount(w.rate);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white disabled:bg-slate-100 disabled:text-slate-600"
                >
                  {eligibleWageWorkers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({WORKER_ROLES[w.role]?.en || w.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Entry Type / प्रकार
                  </label>
                  <select
                    aria-label="Entry Type / प्रकार"
                    disabled={payLabourOnly}
                    value={recordType}
                    onChange={(e) => setRecordType(e.target.value as WageRecord['type'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="WAGE_PAYMENT">Daily Wage / मजदूरी</option>
                    <option value="ADVANCE">Advance / अग्रिम पेशगी</option>
                    <option value="BONUS">Bonus / इनाम</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Date / तारीख
                  </label>
                  <input
                    aria-label="Date / तारीख"
                    type="date"
                    required
                    value={wageDate}
                    onChange={(e) => setWageDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Mode / भुगतान का तरीका *
                  </label>
                  <select
                    aria-label="Payment Mode / भुगतान का तरीका"
                    required
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMethod)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
                  >
                    <option value="CASH">Cash / नकद</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer / बैंक</option>
                    <option value="CHEQUE">Cheque / चेक</option>
                    <option value="OTHER">Other / अन्य</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Payment Status / स्थिति
                  </label>
                  <select
                    aria-label="Payment Status / स्थिति"
                    disabled={payLabourOnly}
                    value={payLabourOnly ? 'PAID' : wageStatus}
                    onChange={(e) => setWageStatus(e.target.value as WageRecord['status'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="PAID">Paid / भुगतान हुआ</option>
                    <option value="PENDING">Pending / बाकी</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  {payLabourOnly ? 'Labour Payment Amount / मजदूरी राशि (₹) *' : 'Amount / राशि (₹) *'}
                </label>
                <input
                  aria-label={payLabourOnly ? 'Labour Payment Amount / मजदूरी राशि' : 'Amount / राशि'}
                  type="number"
                  min="0.001"
                  step="any"
                  required
                  value={wageAmount}
                  onChange={(e) =>
                    setWageAmount(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base font-extrabold focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Remarks / टिप्पणी
                </label>
                <input
                  aria-label="Remarks / टिप्पणी"
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="e.g. Die cutting for 3000 boxes batch completed"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWageModal(false)}
                  className="flex-1 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !selectedWorkerForWage || !wageAmount}
                  className="flex-1 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : payLabourOnly ? 'Pay Labour / भुगतान करें' : 'Record Payout / भुगतान दर्ज करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
