import React, { useRef, useState } from 'react';
import { X, Save, Trash2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import type { CustomerPayment, Sale } from '../types';
import type { CustomerLedgerRow, LedgerEditValues, LedgerTarget } from '../utils/customerLedgerTransactions';

export function CustomerLedgerTransactionForm({ row, sales, receipts, customerId, action, onClose, onSave }: {
  row: CustomerLedgerRow; sales: Sale[]; receipts: CustomerPayment[]; customerId: string;
  action: 'EDIT' | 'DELETE'; onClose: () => void;
  onSave: (target: LedgerTarget, values: LedgerEditValues, action: 'EDIT' | 'DELETE', reason: string, requestId: string) => Promise<void>;
}) {
  const sale = sales.find((s) => s.id === (row.target.saleId || row.target.id));
  const receipt = receipts.find((p) => p.id === row.target.id);
  const entry = row.target.type === 'PAYMENT' ? sale?.payments?.find((p) => p.id === row.target.id)
    : row.target.type === 'DISCOUNT' ? sale?.settlementDiscounts?.find((d) => d.id === row.target.id) : undefined;
  const [values, setValues] = useState<LedgerEditValues>({ date: row.date, saleId: receipt?.saleId || row.target.saleId || '',
    amount: row.credit, settlementDiscount: row.discount, paymentMode: receipt?.paymentMode || (entry && 'paymentMode' in entry ? entry.paymentMode : 'CASH'),
    referenceNo: receipt?.referenceNo || (entry && 'referenceNo' in entry ? entry.referenceNo || '' : ''),
    description: row.particulars, notes: row.notes || '' });
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const request = useRef({ id: crypto.randomUUID(), payload: '' });
  const history = receipt?.auditHistory || entry?.auditHistory || sale?.ledgerTransactionHistory || [];
  const isInvoice = row.target.type === 'INVOICE';
  const isDiscount = row.target.type === 'DISCOUNT';
  const deleting = action === 'DELETE';
  const change = <K extends keyof LedgerEditValues>(field: K, value: LedgerEditValues[K]) => setValues((v) => ({ ...v, [field]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (savingRef.current) return;
    if (!reason.trim()) { setError('Enter a reason for this correction.'); return; }
    const payload = JSON.stringify({ values, reason, action });
    if (request.current.payload && request.current.payload !== payload) request.current.id = crypto.randomUUID();
    request.current.payload = payload;
    savingRef.current = true; setSaving(true); setError('');
    try { await onSave(row.target, values, action, reason, request.current.id); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not confirm the transaction correction.'); }
    finally { savingRef.current = false; setSaving(false); }
  };
  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/50 p-3" role="dialog" aria-modal="true" aria-labelledby="ledger-edit-title">
    <form onSubmit={submit} className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-lg border border-border bg-background p-5 text-foreground shadow-xl">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 id="ledger-edit-title" className="text-lg font-bold">{deleting ? 'Delete Transaction' : 'Edit Transaction'}</h3>
        <Button type="button" variant="ghost" size="icon" aria-label="Close transaction form" disabled={saving} onClick={onClose}><X /></Button>
      </div>
      {deleting && <p className="mb-4 text-sm text-destructive">Delete this payment or discount from the active ledger? Its original ID and audit history will be retained.</p>}
      <fieldset disabled={saving || deleting} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div><Label htmlFor="ledger-date">Transaction Date</Label><Input id="ledger-date" type="date" required value={values.date} onChange={(e) => change('date', e.target.value)} /></div>
        <div><Label htmlFor="ledger-invoice">Invoice Reference</Label>
          {isInvoice ? <Input id="ledger-invoice" value={sale?.invoiceNo || row.refNo} readOnly /> :
            <select id="ledger-invoice" className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={values.saleId} onChange={(e) => change('saleId', e.target.value)}>
              {row.target.type === 'RECEIPT' && <option value="">Customer account / oldest due first</option>}
              {sales.filter((s) => s.customerId === customerId).map((s) => <option key={s.id} value={s.id}>{s.invoiceNo} — {s.date}</option>)}
            </select>}
        </div>
        <div className="sm:col-span-2"><Label htmlFor="ledger-description">Particulars / Description</Label><Input id="ledger-description" value={values.description} onChange={(e) => change('description', e.target.value)} /></div>
        {!isInvoice && !isDiscount && <>
          <div><Label htmlFor="ledger-amount">Payment Amount</Label><Input id="ledger-amount" type="number" step="0.01" required value={values.amount} onChange={(e) => change('amount', Number(e.target.value))} /></div>
          <div><Label htmlFor="ledger-mode">Payment Mode</Label><select id="ledger-mode" className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={values.paymentMode} onChange={(e) => change('paymentMode', e.target.value as LedgerEditValues['paymentMode'])}>
            <option value="CASH">Cash</option><option value="UPI">UPI</option><option value="BANK_TRANSFER">Bank</option><option value="OTHER">Other</option>
            {values.paymentMode === 'CHEQUE' && <option value="CHEQUE">Cheque</option>}
          </select></div>
          <div><Label htmlFor="ledger-reference">Payment Reference</Label><Input id="ledger-reference" value={values.referenceNo} onChange={(e) => change('referenceNo', e.target.value)} /></div>
        </>}
        {!isInvoice && row.target.type !== 'PAYMENT' && <div><Label htmlFor="ledger-discount">Discount</Label><Input id="ledger-discount" type="number" min="0" step="0.01" required value={values.settlementDiscount} onChange={(e) => change('settlementDiscount', Number(e.target.value))} /></div>}
        <div className="sm:col-span-2"><Label htmlFor="ledger-remarks">Remarks</Label><Textarea id="ledger-remarks" value={values.notes} onChange={(e) => change('notes', e.target.value)} /></div>
      </fieldset>
      <div className="mt-4"><Label htmlFor="ledger-reason">{deleting ? 'Deletion Reason' : 'Correction Reason'} *</Label><Textarea id="ledger-reason" required disabled={saving} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {history.length > 0 && <details className="mt-4 border-t border-border pt-3 text-sm"><summary className="cursor-pointer font-medium">Transaction Audit History ({history.length})</summary>
        <ul className="space-y-2 mt-2">{history.map((h, i) => <li key={`${h.at}_${i}`} className="text-muted-foreground">{h.action} · {h.at} · {h.reason}</li>)}</ul>
      </details>}
      <div className="flex flex-wrap justify-end gap-2 mt-5">
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" variant={deleting ? 'destructive' : 'default'} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : deleting ? <Trash2 /> : <Save />}{saving ? 'Saving…' : deleting ? 'Confirm Delete' : 'Save Changes'}</Button>
      </div>
    </form>
  </div>;
}