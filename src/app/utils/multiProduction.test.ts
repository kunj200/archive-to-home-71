import { describe, it, expect } from 'vitest';
import { buildProductionLine, productionLines, summarizeProduction, planMultiProduction, validateProductionLines } from './multiProduction';
import { calculateLabourPayroll } from './labourPayroll';
import { saveProductionTransaction } from './productionTransaction';

const materials: any[] = [
  { id: 'bottom', name: 'Bottom', currentStock: 1000, unit: 'PCS', avgRate: 2 },
  { id: 'fold', name: 'Folding', currentStock: 1000, unit: 'PCS', avgRate: 3 },
  { id: 'patti-a', name: 'Patti A', currentStock: 10, unit: 'KG', isPatti: true, piecesPerKg: 100, avgRate: 100 },
  { id: 'patti-b', name: 'Patti B', currentStock: 10, unit: 'KG', isPatti: true, piecesPerKg: 200, avgRate: 100 },
];
const products: any[] = [1, 2, 3].map(i => ({ id: `p${i}`, name: `Box ${i}`, size: '1KG', currentStock: 100 }));
const recipes: any[] = [1, 2, 3].map(i => ({ id: `b${i}`, productId: `p${i}`, batchBaseQty: 100, labourCostPerUnit: [1, 0.5, 0][i - 1], items: [
  { materialId: 'bottom', role: 'BOTTOM', quantityNeeded: i * 100, unitCost: 2 },
  { materialId: 'fold', role: 'FOLDING', quantityNeeded: 100, unitCost: 3 },
  { materialId: i === 2 ? 'patti-b' : 'patti-a', role: 'PATTI', quantityNeeded: 100, unitCost: 0 },
] }));
const lines = () => products.map((p, i) => buildProductionLine(p, recipes[i], 100, materials));
const parent = (ls = lines()): any => ({ id: 'batch', batchNumber: 'TEST', date: '2026-11-15', createdAt: '2026-11-15', productId: ls[0]?.productId, productName: 'Test', quantityProduced: ls.reduce((s,l) => s+l.quantityProduced,0), materialsConsumed: ls.flatMap(l => l.materialsConsumed || []), totalLabourCost: 150, totalMaterialCost: 0, unitCost: 0, lines: ls, karigarId: 'w', karigarName: 'Worker' });

describe('multi-product calculations', () => {
  it('computes three separate recipes and each Patti conversion independently', () => {
    const ls = lines();
    expect(ls.map(l => l.materialsConsumed?.map(m => m.quantity))).toEqual([[100,100,100],[200,100,100],[300,100,100]]);
    expect(ls.map(l => l.totalMaterialCost)).toEqual([600,750,1000]);
    expect(ls.map(l => l.totalLabourCost)).toEqual([100,50,0]);
    const p = planMultiProduction(undefined,ls,[],materials,products);
    expect(Object.fromEntries(p.consumed)).toEqual({ bottom:600, fold:300, 'patti-a':2, 'patti-b':0.5 });
    expect(Object.fromEntries(p.finishedDeltas)).toEqual({p1:100,p2:100,p3:100});
  });
  it('totals quantities, materials and labour without counting the parent twice', () => {
    expect(summarizeProduction(lines())).toEqual({products:3,boxes:300,bottom:600,folding:300,patti:300,materialCost:2350,labourCost:150,batchCost:2500});
    const report = calculateLabourPayroll([{id:'w',name:'Worker'} as any],[parent()],[]);
    expect(report.totalLabourEarned).toBe(150);
    expect(report.workers[0]?.boxesProduced).toBe(300);
    expect(report.workers[0]?.productionBatchCount).toBe(1);
  });
  it('rejects duplicate products and invalid quantities', () => {
    const ls = lines();
    const first = ls[0];
    if (!first) throw new Error('Missing fixture');
    expect(() => validateProductionLines([first,first])).toThrow('different product');
    expect(() => validateProductionLines([{...first,quantityProduced:0}])).toThrow('greater than zero');
  });
  it('detects shared material shortage even when individual rows fit', () => {
    const p = planMultiProduction(undefined, lines(), [], materials.map(m => m.id === 'bottom' ? {...m,currentStock:500} : m), products);
    expect(p.materialPlan.shortages[0]?.shortBy).toBe(100);
  });
  it('reverses original deductions before applying revised three-product consumption', () => {
    const old = parent();
    const revised = lines(); revised[0] = buildProductionLine(products[0],recipes[0],50,materials,old.lines[0]);
    const p = planMultiProduction(old,revised,[],materials,products);
    expect(p.materialPlan.deltas.get('bottom')).toBe(50);
    expect(p.materialPlan.deltas.get('patti-a')).toBe(0.5);
    expect(p.finishedDeltas.get('p1')).toBe(-50);
    expect(p.finishedShortages).toEqual([]);
  });
  it('reports but does not remove a sold product reduction that becomes negative', () => {
    const revised = lines();
    const first = revised[0];
    if (!first) throw new Error('Missing fixture');
    revised[0] = {...first,quantityProduced:50};
    const p = planMultiProduction(parent(),revised,[],materials,products.map(p => p.id === 'p1' ? {...p,currentStock:20} : p));
    expect(p.finishedDeltas.get('p1')).toBe(-50);
    expect(20 + (p.finishedDeltas.get('p1') || 0)).toBe(-30);
    expect(p.finishedShortages).toEqual([{id:'p1',name:'Box 1',shortBy:30}]);
  });
  it('blocks new ready-made production while retaining an existing historical ready-made batch', () => {
    const ready = { id: 'ready', name: '4 Laddu Box', size: '4 Laddu', currentStock: 400, sourcingType: 'READY_MADE' } as any;
    const line = buildProductionLine(ready, undefined, 100, materials);
    expect(line.materialsConsumed).toEqual([]);
    expect(line.totalLabourCost).toBe(0);
    expect(() => planMultiProduction(undefined, [line], [], materials, [...products, ready])).toThrow('Record its purchase instead');
    const old = { ...parent([line]), id: 'historical-ready', productId: ready.id, lines: [line] };
    expect(() => planMultiProduction(old, [line], [], materials, [...products, ready])).not.toThrow();
  });
  it('keeps legacy single-product snapshots and saved historical labour intact for non-standard products', () => {
    const legacy = {...parent(), lines:undefined, quantityProduced:100, totalLabourCost:50};
    const snapshot = JSON.stringify(legacy);
    expect(productionLines(legacy)).toHaveLength(1);
    const rebuilt = buildProductionLine(products[0], {...recipes[0],labourCostPerUnit:9},200,materials,productionLines(legacy)[0]);
    expect(rebuilt.totalLabourCost).toBe(100);
    expect(JSON.stringify(legacy)).toBe(snapshot);
  });
  it('replaces an obsolete saved ₹2.50 rate with ₹1.00 when a 1 KG batch is edited', () => {
    const standard = { ...products[0], name: '1 KG Sweet Box' };
    const saved = { ...buildProductionLine(standard, recipes[0], 100, materials), labourRatePerUnit: 2.5, totalLabourCost: 250 };
    const rebuilt = buildProductionLine(standard, { ...recipes[0], labourCostPerUnit: 2.5 }, 100, materials, saved);
    expect(rebuilt.quantityProduced).toBe(100);
    expect(rebuilt.labourRatePerUnit).toBe(1);
    expect(rebuilt.totalLabourCost).toBe(100);
  });
  it('keeps historical ready-made production at zero labour when edited', () => {
    const ready = { id: 'ready', name: '4 Laddu Box', size: '4 Laddu', currentStock: 400, sourcingType: 'READY_MADE' } as any;
    const saved = { ...buildProductionLine(ready, undefined, 600, materials), labourRatePerUnit: 2.5, totalLabourCost: 1500 };
    const rebuilt = buildProductionLine(ready, undefined, 600, materials, saved);
    expect(rebuilt.quantityProduced).toBe(600);
    expect(rebuilt.labourRatePerUnit).toBe(0);
    expect(rebuilt.totalLabourCost).toBe(0);
  });
});

function environment(initial: Map<string, any>, failAt = -1) {
  let store = new Map([...initial].map(([k,v])=>[k,structuredClone(v)]));
  const ops: any[] = []; let seq = 0; let commits = 0;
  const batch: any = {};
  for (const kind of ['set','update','delete','check']) batch[kind] = (ref: string,data: any) => {ops.push({kind,ref,data});return batch;};
  batch.commit = async () => {
    commits++;
    const next = new Map([...store].map(([k,v])=>[k,structuredClone(v)]));
    for (const [i,op] of ops.entries()) {
      if (i === failAt) throw new Error('Injected failure');
      const cur = next.get(op.ref);
      if (op.kind==='check') {
        if (op.data.absent && cur) throw new Error('Exists');
        if (op.data.equals && (!cur || Object.entries(op.data.equals).some(([k,v]) => JSON.stringify(cur[k] ?? null)!==JSON.stringify(v)))) throw new Error('Stale stock');
      }
      if (op.kind==='set') next.set(op.ref,structuredClone(op.data));
      if (op.kind==='delete') next.delete(op.ref);
      if (op.kind==='update') {
        if (!cur) throw new Error('Missing');
        for (const [key,value] of Object.entries(op.data)) cur[key] = value && typeof value==='object' && '__inc' in value ? (cur[key] || 0) + Number(value.__inc) : structuredClone(value);
      }
    }
    store = next;
  };
  return { get store(){return store;}, get commits(){return commits;}, ops, env:{ inventoryItems:materials,products,stockLedger:[],productionBatches:[],userId:'owner',batch,ref:(c:string,id:string)=>`${c}/${id}`,increment:(v:number)=>({__inc:v}),createId:()=>`test-${++seq}`,getInventoryCollection:(id:string)=>id.startsWith('p')&&!id.startsWith('patti')?'products':'materials' } };
}
const initial = () => new Map([...materials.map(m=>[`materials/${m.id}`,m] as [string,any]),...products.map(p=>[`products/${p.id}`,p] as [string,any]), ['purchases/protected',{amount:123.45}]]);
describe('atomic production persistence', () => {
  it('saves one parent and three linked lines, individual stocks and shared worker snapshots', async () => {
    const e = environment(initial());
    await saveProductionTransaction(e.env,{...parent(),lines:lines()});
    expect(e.commits).toBe(1);
    expect([...e.store.keys()].filter(k=>k.startsWith('production_batches/'))).toHaveLength(1);
    const saved = [...e.store.entries()].filter(([k])=>k.startsWith('production_lines/')).map(([,v])=>v);
    expect(saved).toHaveLength(3);
    expect(saved.every(l=>l.karigarId==='w' && l.karigarName==='Worker' && l.productionBatchId==='test-1')).toBe(true);
    expect(e.store.get('products/p1').currentStock).toBe(200);
    expect(e.store.get('products/p2').currentStock).toBe(200);
    expect(e.store.get('materials/bottom').currentStock).toBe(400);
    expect(e.store.get('materials/patti-b').currentStock).toBe(9.5);
    expect(e.store.get('purchases/protected')).toEqual({amount:123.45});
  });
  it('rolls back every line, stock and ledger when any operation fails', async () => {
    const original = initial(); const e = environment(original, 15);
    await expect(saveProductionTransaction(e.env,{...parent(),lines:lines()})).rejects.toThrow('Injected failure');
    expect(e.store).toEqual(original);
  });
  it('rejects stale stock inside the transaction and leaves all documents unchanged', async () => {
    const original = initial(); original.set('products/p2',{...products[1],currentStock:1});
    const e = environment(original);
    await expect(saveProductionTransaction(e.env,{...parent(),lines:lines()})).rejects.toThrow('Stale stock');
    expect(e.store).toEqual(original);
  });
  it('atomically saves an edited output reduction into negative finished stock with an accurate ledger', async () => {
    const old = parent();
    const revised = lines();
    revised[0] = { ...revised[0]!, quantityProduced: 50 };
    const e = environment(initial());
    e.env.products = products.map(p => p.id === 'p1' ? { ...p, currentStock: 20 } : p);
    const store = e.store as Map<string, any>;
    store.set('products/p1', { ...products[0], currentStock: 20 });
    store.set('production_batches/batch', old);
    store.set('stock_ledger/box-batch', { id: 'box-batch', userId: 'u', itemType: 'BOX', itemId: 'p1', itemName: 'P1', date: old.date, type: 'IN', quantity: 100, unit: 'PCS', balanceAfter: 100, referenceNo: old.batchNumber, productionBatchId: old.id, notes: 'Production Batch completed', createdAt: old.createdAt });
    (e.env as any).stockLedger = [store.get('stock_ledger/box-batch')];
    e.env.productionBatches = [old] as any;
    await saveProductionTransaction(e.env, { ...parent(revised), lines: revised }, old);
    expect(e.store.get('products/p1').currentStock).toBe(-30);
    const boxEntries = [...e.store.values()].filter(value => value.itemType === 'BOX' && value.itemId === 'p1');
    expect(boxEntries).toHaveLength(3);
    expect(boxEntries.find((entry) => entry.type === 'OUT')).toMatchObject({ quantity: 100, reversalOf: 'box-batch' });
    expect(boxEntries.find((entry) => entry.productionRevision === 1)).toMatchObject({ type: 'IN', quantity: 50, balanceAfter: -30, productionBatchId: 'batch' });
    expect(e.store.get('production_batches/batch').quantityProduced).toBe(250);
  });
  it('enforces the fixed standard-box labour rate inside the atomic save', async () => {
    const standard = { ...products[0], name: '1 KG Sweet Box' };
    const e = environment(initial());
    e.env.products = [standard, ...products.slice(1)];
    e.store.set('products/p1', standard);
    const line = { ...buildProductionLine(standard, recipes[0], 100, materials), labourRatePerUnit: 9, totalLabourCost: 900 };
    await saveProductionTransaction(e.env, { ...parent([line]), lines: [line] });
    expect(e.store.get('production_batches/test-1').labourRatePerUnit).toBe(1);
    expect(e.store.get('production_batches/test-1').totalLabourCost).toBe(100);
  });
  it('enforces ₹1.00 on an edited historical 1 KG batch without changing its quantity', async () => {
    const standard = { ...products[0], name: '1 KG Sweet Box' };
    const oldLine = { ...buildProductionLine(standard, recipes[0], 100, materials), labourRatePerUnit: 2.5, totalLabourCost: 250, unitCost: 4.5 };
    const old = { ...parent([oldLine]), productName: standard.name, quantityProduced: 100, totalLabourCost: 250, lines: [oldLine] };
    const e = environment(initial());
    e.env.products = [standard, ...products.slice(1)];
    e.env.productionBatches = [old] as any;
    e.store.set('products/p1', standard);
    e.store.set('production_batches/batch', old);
    await saveProductionTransaction(e.env, { ...old, lines: [{ ...oldLine, labourRatePerUnit: 2.5, totalLabourCost: 250 }] }, old);
    expect(e.store.get('production_batches/batch').quantityProduced).toBe(100);
    expect(e.store.get('production_batches/batch').totalLabourCost).toBe(100);
    expect(e.store.get('production_batches/batch').lines[0]).toMatchObject({ labourRatePerUnit: 1, totalLabourCost: 100, unitCost: 7 });
  });
  it('rejects an existing batch number before attempting a commit', async () => {
    const e = environment(initial()); e.env.productionBatches = [parent()] as any;
    await expect(saveProductionTransaction(e.env,{...parent(),lines:lines()})).rejects.toThrow('Batch number already exists');
    expect(e.commits).toBe(0);
  });
});