import { useEffect, useMemo, useState } from 'react';
import { History, Loader2, ArrowLeft, ExternalLink, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useData } from '../context/DataContext';
import { collection, db, doc, getDoc, getDocs, onSnapshot } from '../lib/docstore';
import { formatDate, formatINR } from '../utils/formatters';
import { buildStockHistory, filterStockHistory, stockHistoryTotals, historySourceLine, historySourceDifferences, historyUnit, HISTORY_TYPES, type HistoryMovement, type HistoryRow, type HistorySourceLine } from '../utils/stockHistory';

const fieldLabel = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
function RecordFields({ record }: { record: Record<string, unknown> }) {
  return <dl className="divide-y divide-border">
    {Object.entries(record).map(([key, value]) => <div key={key} className="py-2 text-sm">
      <dt className="font-semibold text-muted-foreground">{fieldLabel(key)}</dt>
      <dd className="mt-1 break-words whitespace-pre-wrap">
        {Array.isArray(value) ? <div className="space-y-3">{value.map((entry: unknown, index) => <div key={index} className="border-l-2 border-border pl-3">{entry && typeof entry === 'object' ? <RecordFields record={entry as Record<string, unknown>} /> : String(entry ?? '—')}</div>)}</div>
          : value && typeof value === 'object' ? <div className="pl-3"><RecordFields record={value as Record<string, unknown>} /></div> : String(value ?? '—')}
      </dd>
    </div>)}
  </dl>;
}

export function StockHistory({ initialItemId, itemKind, onClose }: { initialItemId?: string; itemKind: 'MATERIAL' | 'BOX'; onClose: () => void }) {
  const { materials, products, purchases, sales, productionBatches } = useData();
  const [itemId, setItemId] = useState(initialItemId ?? '');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [category, setCategory] = useState('ALL');
  const [movements, setMovements] = useState<HistoryMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ title: string; record: Record<string, unknown>; movement: HistoryMovement; sourceId?: string; line?: HistorySourceLine; differences: string[]; linked: boolean } | null>(null);
  const [openingRecord, setOpeningRecord] = useState(false);
  const [detailError, setDetailError] = useState('');
  const sources = useMemo(() => ({ purchases, sales, productionBatches }), [purchases, sales, productionBatches]);
  const items = useMemo(() => {
    const masters = (itemKind === 'MATERIAL' ? materials : products).map(item => ({ id: item.id, name: item.name, unit: 'unit' in item ? (item.isPatti ? 'KG' : item.unit) : 'PCS', currentStock: item.currentStock }));
    // Keep history accessible even if an old master was removed or converted.
    const known = new Set(masters.map(item => item.id));
    for (const movement of movements) {
      if (movement.itemType === itemKind && !known.has(movement.itemId)) {
        masters.push({ id: movement.itemId, name: `${movement.itemName} (historical)`, unit: movement.unit, currentStock: NaN });
        known.add(movement.itemId);
      }
    }
    return masters;
  }, [itemKind, materials, products, movements]);
  const selected = items.find(item => item.id === itemId);
  const rows = useMemo(() => buildStockHistory(movements, itemId, sources), [movements, itemId, sources]);
  const filter = { start, end, category };
  const invalidRange = !!(start && end && start > end);
  const visible = invalidRange ? [] : filterStockHistory(rows, filter).slice().reverse();
  const totals = stockHistoryTotals(rows, filter);

  useEffect(() => onSnapshot(collection(db, 'stock_ledger'), snapshot => {
    setMovements(snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id }) as HistoryMovement));
    setLoading(false);
    setError('');
  }, () => { setError('Stock history could not be loaded. Close and reopen to retry.'); setLoading(false); }), []);

  async function openRecord(row: HistoryRow) {
    if (openingRecord) return;
    setOpeningRecord(true);
    setDetailError('');
    try {
      let record: Record<string, unknown> = { ...row.movement };
      let title: string = `${row.category} record`;
      let line: HistorySourceLine | undefined;
      let linked = false;
      let differences: string[] = [];
      if (row.link) {
        const snapshot = await getDoc(doc(db, row.link.collection, row.link.id));
        if (snapshot.exists()) { record = { ...snapshot.data(), id: snapshot.id }; linked = true; }
        else if (row.link.collection === 'production_batches') {
          const archives = await getDocs(collection(db, 'production_reset_archive'));
          const archive = archives.docs.map(entry => entry.data() as Record<string, unknown>).find(entry => entry['originalId'] === row.link?.id);
          if (archive) { record = archive; title = 'Archived Production Batch'; linked = true; }
          else { title = 'Production movement — source unavailable'; }
        } else title = `${row.category} movement — source unavailable`;
        if (linked) {
          line = historySourceLine(row.movement, record, row.link.collection);
          if (line) differences = historySourceDifferences(row.movement, line, row.link.collection);
        }
      }
      setDetail({ title, record, movement: row.movement, linked, differences,
        ...(row.link ? { sourceId: row.link.id } : {}), ...(line ? { line } : {}) });
    } catch { setDetailError('The linked record could not be loaded. Please try again.'); }
    finally { setOpeningRecord(false); }
  }

  const number = (value: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 9 }).format(value);
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="w-[calc(100%-1rem)] max-w-6xl max-h-[92dvh] flex flex-col gap-3 p-4 sm:p-6 rounded-lg text-foreground">
      <DialogTitle className="flex items-center gap-2 pr-7 leading-snug tracking-normal"><History className="size-5 shrink-0" />{detail ? detail.title : 'Stock Ledger / Transaction History'}</DialogTitle>
      <DialogDescription className="sr-only">{detail ? 'Saved transaction details' : 'Recorded inventory movements and balances'}</DialogDescription>
      {detail ? <>
        <Button variant="outline" size="sm" className="self-start" onClick={() => setDetail(null)}><ArrowLeft />Back to stock history</Button>
        <div className="overflow-y-auto min-h-0 space-y-4">
          {detail.linked && <>
            <div className="text-xs break-all text-muted-foreground">Source Document ID: {detail.sourceId}</div>
            {detail.line ? <section aria-label="Exact source line" className="border-y border-border py-3">
              <h3 className="font-semibold">Selected source line{detail.line.index === undefined ? '' : ` · Item ${detail.line.index + 1}`}</h3>
              <p className="text-xs text-muted-foreground">{detail.line.id ? `Line Item ID: ${detail.line.id}` : 'Legacy record: no separate line item ID is stored.'}</p>
              <RecordFields record={detail.line.record} />
            </section> : <p role="alert" className="text-sm text-destructive">The exact source line is missing or ambiguous. No other item has been selected.</p>}
            {detail.differences.length > 0 && <p role="alert" className="text-sm text-destructive">The saved source line and original ledger movement differ in {detail.differences.join(', ')}. Both are shown unchanged.</p>}
          </>}
          <section aria-label="Original ledger movement"><h3 className="font-semibold">Original ledger movement</h3><RecordFields record={{ ...detail.movement }} /></section>
          {detail.linked ? <details><summary className="cursor-pointer font-semibold">Complete source record</summary><RecordFields record={detail.record} /></details> : <p className="text-sm text-muted-foreground">No exact source record could be resolved from the saved identifiers.</p>}
        </div>
      </> : <>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <label className="col-span-2 sm:col-span-1 space-y-1">Product
            <select aria-label="History product" className="w-full rounded-md border border-input bg-background p-2 text-sm" value={itemId} onChange={e => setItemId(e.target.value)}>
              <option value="">Select product</option>{items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">From Date<input aria-label="History from date" type="date" value={start} onChange={e => setStart(e.target.value)} className="block w-full border border-input bg-background rounded-md p-2 text-sm" /></label>
          <label className="space-y-1">To Date<input aria-label="History to date" type="date" value={end} onChange={e => setEnd(e.target.value)} className="block w-full border border-input bg-background rounded-md p-2 text-sm" /></label>
          <label className="col-span-2 sm:col-span-1 space-y-1">Transaction Type<select aria-label="History transaction type" value={category} onChange={e => setCategory(e.target.value)} className="w-full border border-input bg-background rounded-md p-2 text-sm"><option value="ALL">All Transactions</option>{HISTORY_TYPES.map(type => <option key={type}>{type}</option>)}</select></label>
        </div>
        {invalidRange && <p role="alert" className="text-sm text-destructive">From Date must be on or before To Date.</p>}
        {selected && <div className="border-y border-border py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><div className="text-muted-foreground">Opening Balance</div>{totals.length ? totals.map(t => <div key={t.unit} className="font-semibold text-base">{number(t.opening)} {t.unit}</div>) : <div>Not recorded</div>}</div>
          <div><div className="text-muted-foreground">Total IN</div>{totals.map(t => <div key={t.unit} className="font-semibold text-base">{number(t.totalIn)} {t.unit}</div>)}</div>
          <div><div className="text-muted-foreground">Total OUT</div>{totals.map(t => <div key={t.unit} className="font-semibold text-base">{number(t.totalOut)} {t.unit}</div>)}</div>
          <div><div className="text-muted-foreground">Current Stock</div><div className="font-semibold text-base">{Number.isFinite(selected.currentStock) ? `${number(selected.currentStock)} ${historyUnit(selected.unit)}` : 'Master unavailable'}</div></div>
        </div>}
        {selected && rows.length > 0 && <div className="text-xs text-muted-foreground space-y-1">
          {!rows.some(row => row.category === 'Opening Stock') && <p>No opening-stock entry recorded. Running balances show net recorded movements from zero.</p>}
          {totals.filter(t => t.unit === historyUnit(selected.unit) && Number.isFinite(selected.currentStock) && Math.abs(t.recordedCurrent - selected.currentStock) > 0.000001).map(t => <p key={t.unit} role="status">Recorded movement balance: {number(t.recordedCurrent)} {t.unit}; current stock: {number(selected.currentStock)} {t.unit}. Unrecorded differences are not added as transactions.</p>)}
          {totals.length > 1 && <p>Balances are separate for each recorded unit; no KG/PCS conversion is applied.</p>}
        </div>}
        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
        {detailError && <p role="alert" className="text-destructive text-sm">{detailError}</p>}
        <div className="min-h-0 overflow-auto flex-1">
          {loading ? <div className="py-10 flex justify-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading stock history…</div> : !itemId ? <p className="py-10 text-center text-muted-foreground">Select a product.</p> : visible.length === 0 ? <p className="py-10 text-center text-muted-foreground">No recorded transactions for this selection.</p> :
            <table className="w-full min-w-[1050px] text-xs text-left">
              <thead className="sticky top-0 bg-muted text-muted-foreground"><tr>{['Date / Entry Time', 'Transaction Type', 'Reference', 'Quantity IN', 'Quantity OUT', 'Unit', 'Running Balance', 'Rate', 'Stock Value', 'Movement Value¹', 'Remarks / Notes'].map(label => <th key={label} className="p-2 whitespace-nowrap font-semibold">{label}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">{visible.map(row => <tr key={row.movement.id} className="hover:bg-muted/60 cursor-pointer" onClick={() => void openRecord(row)}>
                <td className="p-2 whitespace-nowrap">{formatDate(row.movement.date)}<div className="text-muted-foreground text-[10px]">{row.movement.createdAt && Number.isFinite(Date.parse(row.movement.createdAt)) ? new Date(row.movement.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: true }) : 'Entry time unavailable'}</div></td>
                <td className="p-2 whitespace-nowrap">{row.category}</td>
                <td className="p-2"><Button variant="link" size="sm" className="h-auto p-0 text-xs whitespace-normal text-left justify-start" disabled={openingRecord} onClick={e => { e.stopPropagation(); void openRecord(row); }} aria-label={`Open ${row.category} ${row.movement.referenceNo ?? row.movement.id}`}>{row.movement.referenceNo ?? row.movement.id}<ExternalLink className="size-3 shrink-0" /></Button></td>
                <td className="p-2 tabular-nums">{number(row.quantityIn)}</td><td className="p-2 tabular-nums">{number(row.quantityOut)}</td><td className="p-2">{row.unit}</td>
                <td className="p-2 tabular-nums font-semibold">{number(row.runningBalance)}<div className="font-normal text-muted-foreground" title="Original saved balance">Saved: {number(row.movement.balanceAfter)}</div></td>
                <td className="p-2 whitespace-nowrap">{row.rate === undefined ? '—' : `₹${number(row.rate)}/${row.unit}`}</td><td className="p-2 whitespace-nowrap">{row.movement.stockValue === undefined ? '—' : formatINR(row.movement.stockValue)}</td><td className="p-2 whitespace-nowrap">{row.value === undefined ? '—' : formatINR(row.value)}</td>
                <td className="p-2 min-w-52 max-w-80 break-words">{row.movement.notes || '—'}{row.movement.enteredUnit && <div className="text-muted-foreground">Entered: {number(row.movement.enteredQuantity ?? row.movement.quantity)} {row.movement.enteredUnit}{row.movement.piecesPerKgUsed ? ` @ ${row.movement.piecesPerKgUsed} PCS/KG` : ''}</div>}</td>
              </tr>)}</tbody>
            </table>}
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{visible.length} transactions · Entry times: IST<br />¹ Saved amount or quantity × recorded rate. Missing values: —</span><Button variant="ghost" size="sm" onClick={() => { setStart(''); setEnd(''); setCategory('ALL'); }}><RotateCcw />Reset filters</Button></div>
      </>}
    </DialogContent>
  </Dialog>;
}