// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  increment,
} from '../lib/docstore';
import { db, handleFirestoreError, OperationType } from '../lib/docstore';
import { useAuth } from './AuthContext';
import {
  Material,
  Purchase,
  PurchaseItem,
  Supplier,
  SupplierPayment,
  SupplierPaymentAudit,
  Product,
  BOM,
  BOMItem,
  ProductionBatch,
  Sale,
  Customer,
  CustomerPayment,
  Worker,
  WageRecord,
  Expense,
  StockLedger,
  BusinessProfile,
  PaymentEntry,
  DiscountEntry,
  PaymentMethod,
} from '../types';
import { getTodayDate } from '../utils/formatters';

interface DataContextType {
  materials: Material[];
  purchases: Purchase[];
  products: Product[];
  boms: BOM[];
  productionBatches: ProductionBatch[];
  sales: Sale[];
  customers: Customer[];
  suppliers: Supplier[];
  supplierPayments: SupplierPayment[];
  customerPayments: CustomerPayment[];
  workers: Worker[];
  wages: WageRecord[];
  expenses: Expense[];
  stockLedger: StockLedger[];
  businessProfile: BusinessProfile | null;
  loading: boolean;
  cashInHand: number;
  bankBalance: number;
  totalPurchaseDiscountsReceived: number;
  totalSalesDiscountsAllowed: number;

  // Material Actions
  addMaterial: (data: Omit<Material, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateMaterial: (id: string, data: Partial<Material>) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;

  // Purchase Actions
  addPurchase: (data: Omit<Purchase, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updatePurchase: (id: string, data: Partial<Purchase>) => Promise<void>;
  deletePurchase: (id: string) => Promise<void>;
  recordMultiItemPurchase: (data: {
    vendorName: string;
    supplierId?: string;
    billNo: string;
    date: string;
    items: PurchaseItem[];
    taxPercent: number;
    subtotal: number;
    grossAmount?: number;
    itemDiscountTotal?: number;
    billDiscount?: number;
    billDiscountType?: 'FIXED' | 'PERCENTAGE';
    billDiscountPercent?: number;
    totalDiscount?: number;
    additionalCharges?: number;
    additionalChargesNotes?: string;
    finalPayable?: number;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: 'PAID' | 'PARTIAL' | 'CREDIT';
    paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER' | 'CREDIT' | 'SPLIT';
    paymentReference?: string;
    notes?: string;
    payments?: PaymentEntry[];
  }) => Promise<string>;

  // Supplier Actions
  addSupplier: (data: Omit<Supplier, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateSupplier: (id: string, data: Partial<Supplier>) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  recordSupplierPayment: (
    supplierId: string,
    amount: number,
    paymentMode: string,
    optionsOrNotes?: string | {
      purchaseId?: string;
      settlementDiscount?: number;
      settlementReason?: string;
      referenceNo?: string;
      notes?: string;
      date?: string;
      isAdvance?: boolean;
      allocatedBills?: Array<{
        purchaseId: string;
        billNo?: string;
        allocatedAmount: number;
        settlementDiscount?: number;
      }>;
    }
  ) => Promise<void>;
  editSupplierPayment: (
    paymentId: string,
    updatedData: {
      amount: number;
      paymentMode: PaymentMethod;
      date: string;
      referenceNo?: string;
      notes?: string;
      settlementDiscount?: number;
      settlementReason?: string;
    },
    correctionReason: string
  ) => Promise<void>;
  reverseSupplierPayment: (paymentId: string, reason: string) => Promise<void>;
  deleteSupplierPayment: (paymentId: string, reason?: string) => Promise<void>;
  cleanupSupplierPaymentsAndReconcile: () => Promise<{ deletedCount: number; reconciledSuppliers: number; updatedBills: number }>;

  // Opening Stock & Adjustment Actions
  recordOpeningStock: (
    itemType: 'MATERIAL' | 'BOX',
    itemId: string,
    quantity: number,
    unitRate?: number,
    notes?: string
  ) => Promise<void>;

  // Product Actions
  addProduct: (data: Omit<Product, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateProduct: (id: string, data: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  adjustProductStock: (id: string, newStock: number, reason: string) => Promise<void>;

  // BOM Actions
  addBOM: (data: Omit<BOM, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateBOM: (id: string, data: Partial<BOM>) => Promise<void>;
  deleteBOM: (id: string) => Promise<void>;

  // Production Actions
  recordProductionBatch: (
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & {
      allowNegativeStock?: boolean;
    }
  ) => Promise<string>;

  // Sales Actions
  recordSale: (data: Omit<Sale, 'id' | 'userId' | 'createdAt'>) => Promise<string>;

  // Customer Actions
  addCustomer: (data: Omit<Customer, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateCustomer: (id: string, data: Partial<Customer>) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  recordCustomerPayment: (
    customerId: string,
    amount: number,
    paymentMode: string,
    optionsOrNotes?: string | {
      saleId?: string;
      settlementDiscount?: number;
      settlementReason?: string;
      referenceNo?: string;
      notes?: string;
      date?: string;
    }
  ) => Promise<void>;

  // Worker & Wages
  addWorker: (data: Omit<Worker, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateWorker: (id: string, data: Partial<Worker>) => Promise<void>;
  recordWage: (data: Omit<WageRecord, 'id' | 'userId' | 'createdAt'>) => Promise<string>;

  // Expenses
  addExpense: (data: Omit<Expense, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  deleteExpense: (id: string) => Promise<void>;

  // Settings
  updateBusinessProfile: (data: Partial<BusinessProfile>) => Promise<void>;
  seedInitialData: () => Promise<void>;

  // Patti & Component Inventory Actions
  updatePattiConversion: (materialId: string, piecesPerKg?: number, ratePerKg?: number) => Promise<void>;
  updateDefaultPattiRate: (ratePerKg: number) => Promise<void>;
  ensureStandardPattiAndBoxComponents: () => Promise<void>;
  ensureKarniProductionSetup: () => Promise<void>;
  allocateGeneralPatti: (targetMaterialId: string, kgToAllocate: number) => Promise<void>;

  // Quick stats
  stats: {
    totalMaterialStockValue: number;
    totalReadyBoxCount: number;
    totalReadyBoxValue: number;
    todayProductionCount: number;
    todaySalesAmount: number;
    todayExpensesAmount: number;
    monthlyRevenue: number;
    totalPurchasesAmount: number;
    totalOutstandingDues: number;
    totalPayables: number;
    lowStockMaterialsCount: number;
    lowStockBoxesCount: number;
    totalPurchaseDiscountsReceived: number;
    totalSalesDiscountsAllowed: number;
    cashInHand: number;
    bankBalance: number;
  };
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  const [materials, setMaterials] = useState<Material[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [boms, setBoms] = useState<BOM[]>([]);
  const [productionBatches, setProductionBatches] = useState<ProductionBatch[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPayment[]>([]);
  const [customerPayments, setCustomerPayments] = useState<CustomerPayment[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [wages, setWages] = useState<WageRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [stockLedger, setStockLedger] = useState<StockLedger[]>([]);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Subscribe to all collections for current logged in user
  useEffect(() => {
    if (!user) {
      setMaterials([]);
      setPurchases([]);
      setProducts([]);
      setBoms([]);
      setProductionBatches([]);
      setSales([]);
      setCustomers([]);
      setSuppliers([]);
      setSupplierPayments([]);
      setCustomerPayments([]);
      setWorkers([]);
      setWages([]);
      setExpenses([]);
      setStockLedger([]);
      setBusinessProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);

    const uid = user.uid;
    const unsubscribes: (() => void)[] = [];

    // Helper to bind collection
    const subscribeCollection = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = query(collection(db, colName), where('userId', '==', uid));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const items: T[] = [];
          snapshot.forEach((d) => items.push(d.data() as T));
          setter(items);

          // Auto-repair PUR-HIST-20261011 if items were previously saved as empty
          if (colName === 'purchases') {
            const hist = (items as unknown as Purchase[]).find(
              (p) => p.billNo === 'PUR-HIST-20261011' || p.id === 'pur_hist_20261011'
            );
            if (hist && (!hist.items || hist.items.length === 0 || !hist.quantity)) {
              const defaultHistItems: PurchaseItem[] = [
                { materialId: 'mat_bottom_1kg', materialName: '1 KG Bottom', quantity: 1500, unit: 'PCS', rate: 2.50, amount: 3750 },
                { materialId: 'mat_bottom_half_kg', materialName: '1/2 KG Bottom', quantity: 1500, unit: 'PCS', rate: 1.50, amount: 2250 },
                { materialId: 'mat_bottom_2kg', materialName: '2 KG Bottom', quantity: 200, unit: 'PCS', rate: 3.75, amount: 750 },
                { materialId: 'mat_bottom_qtr_kg', materialName: '1/4 KG Bottom', quantity: 600, unit: 'PCS', rate: 1.15, amount: 690 },
                { materialId: 'mat_folding_1kg', materialName: '1 KG Folding (Common)', quantity: 1800, unit: 'PCS', rate: 2.00, amount: 3600 },
                { materialId: 'mat_folding_half_kg', materialName: '1/2 KG Folding', quantity: 1600, unit: 'PCS', rate: 1.60, amount: 2560 },
                { materialId: 'mat_folding_qtr_kg', materialName: '1/4 KG Pin Folding', quantity: 500, unit: 'PCS', rate: 0.90, amount: 450 },
                { materialId: 'mat_patti_unallocated', materialName: 'General / Unallocated Patti', quantity: 32.400, unit: 'KG', rate: 75.00, amount: 2430, isPatti: true, isUnallocatedPatti: true },
              ];

              updateDoc(doc(db, 'purchases', hist.id), {
                items: defaultHistItems,
                materialName: '8 Items (Bottoms, Foldings, Patti)',
                quantity: 7700,
                subtotal: 16480,
                totalAmount: 16480,
                balanceDue: hist.balanceDue !== undefined ? hist.balanceDue : 16480,
                vendorName: hist.vendorName || 'मयंक बाकोलिया, सुजानगढ़',
                billNo: 'PUR-HIST-20261011',
                paymentStatus: hist.paymentStatus || 'CREDIT',
                paymentMode: hist.paymentMode || 'CREDIT',
                updatedAt: new Date().toISOString(),
              }).catch(console.warn);
            }
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubscribes.push(unsub);
    };

    subscribeCollection<Material>('materials', setMaterials);
    subscribeCollection<Purchase>('purchases', setPurchases);
    subscribeCollection<Product>('products', setProducts);
    subscribeCollection<BOM>('boms', setBoms);
    subscribeCollection<ProductionBatch>('production_batches', setProductionBatches);
    subscribeCollection<Sale>('sales', setSales);
    subscribeCollection<Customer>('customers', setCustomers);
    subscribeCollection<CustomerPayment>('customer_payments', setCustomerPayments);
    subscribeCollection<Supplier>('suppliers', setSuppliers);
    subscribeCollection<SupplierPayment>('supplier_payments', setSupplierPayments);
    subscribeCollection<Worker>('workers', setWorkers);
    subscribeCollection<WageRecord>('wages', setWages);
    subscribeCollection<Expense>('expenses', setExpenses);
    subscribeCollection<StockLedger>('stock_ledger', setStockLedger);

    // Business Profile
    const profileQ = query(collection(db, 'business_profile'), where('userId', '==', uid));
    const unsubProfile = onSnapshot(
      profileQ,
      (snapshot) => {
        if (!snapshot.empty) {
          setBusinessProfile(snapshot.docs[0].data() as BusinessProfile);
        } else {
          setBusinessProfile(null);
        }
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'business_profile');
        setLoading(false);
      }
    );
    unsubscribes.push(unsubProfile);

    return () => {
      unsubscribes.forEach((unsub) => unsub());
    };
  }, [user]);

  // ID generator
  const createId = () => `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  // ===================== MATERIAL ACTIONS =====================
  const addMaterial = async (data: Omit<Material, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newMaterial: Material = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'materials', id), newMaterial);

      // Add to stock ledger if stock > 0
      if (newMaterial.currentStock > 0) {
        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'MATERIAL',
          itemId: id,
          itemName: newMaterial.name,
          date: getTodayDate(),
          type: 'IN',
          quantity: newMaterial.currentStock,
          unit: newMaterial.unit,
          balanceAfter: newMaterial.currentStock,
          notes: 'Opening Stock / शुरुआती स्टॉक',
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `materials/${id}`);
      throw err;
    }
  };

  const updateMaterial = async (id: string, data: Partial<Material>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'materials', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `materials/${id}`);
      throw err;
    }
  };

  const deleteMaterial = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'materials', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `materials/${id}`);
      throw err;
    }
  };

  // ===================== PATTI CONFIGURATION ACTIONS =====================
  const updatePattiConversion = async (materialId: string, piecesPerKg?: number, ratePerKg?: number) => {
    if (!user) throw new Error('User not authenticated');
    const mat = materials.find((m) => m.id === materialId);
    if (!mat) return;
    const currentRatePerKg = ratePerKg !== undefined && ratePerKg > 0 ? ratePerKg : (mat.ratePerKg || mat.avgRate || 180);

    const updatePayload: Record<string, any> = {
      ratePerKg: currentRatePerKg,
      avgRate: currentRatePerKg,
      unit: 'KG',
      updatedAt: new Date().toISOString(),
    };

    if (piecesPerKg && piecesPerKg > 0) {
      const newRatePerPiece = Math.round((currentRatePerKg / piecesPerKg) * 1000) / 1000;
      updatePayload.piecesPerKg = piecesPerKg;
      updatePayload.ratePerPiece = newRatePerPiece;
    } else {
      updatePayload.piecesPerKg = null;
      updatePayload.ratePerPiece = null;
    }

    try {
      await updateDoc(doc(db, 'materials', materialId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `materials/${materialId}`);
      throw err;
    }
  };

  const updateDefaultPattiRate = async (ratePerKg: number) => {
    if (!user) throw new Error('User not authenticated');
    try {
      const batch = writeBatch(db);
      if (businessProfile?.id) {
        batch.update(doc(db, 'business_profile', businessProfile.id), {
          defaultPattiRatePerKg: ratePerKg,
          updatedAt: new Date().toISOString(),
        });
      }

      // Update all Patti materials with suggested base rate per KG; recalculate ratePerPiece only if piecesPerKg is configured
      const pattiMats = materials.filter((m) => m.isPatti || m.category === 'PATTI');
      for (const m of pattiMats) {
        const hasConv = typeof m.piecesPerKg === 'number' && m.piecesPerKg > 0;
        const ratePerPiece = hasConv ? Math.round((ratePerKg / m.piecesPerKg!) * 1000) / 1000 : null;
        batch.update(doc(db, 'materials', m.id), {
          ratePerKg,
          avgRate: ratePerKg,
          unit: 'KG',
          ...(hasConv ? { ratePerPiece } : { ratePerPiece: null }),
          updatedAt: new Date().toISOString(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'business_profile');
      throw err;
    }
  };

  // ===================== PURCHASE ACTIONS =====================
  const addPurchase = async (data: Omit<Purchase, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const purchaseId = createId();
    const newPurchase: Purchase = {
      ...data,
      id: purchaseId,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    try {
      const batch = writeBatch(db);

      // 1. Add purchase bill
      batch.set(doc(db, 'purchases', purchaseId), newPurchase);

      // 2. Increment material stock if single item specified
      const materialId = data.materialId;
      const mat = materialId ? materials.find((m) => m.id === materialId) : undefined;
      const isPattiOrConvertible = mat?.isPatti || mat?.category === 'PATTI' || data.isPattiPurchase;

      const stockIncrement = data.quantity ?? 0;
      const currentStock = mat ? (mat.currentStock || 0) : 0;
      const newStock = currentStock + stockIncrement;
      const purchaseRate = data.rate ?? 0;

      // Rate calculation (rate per KG for Patti, or direct unit rate for others)
      const currentVal = currentStock * (mat?.avgRate ?? purchaseRate);
      const purchaseVal = stockIncrement * purchaseRate;
      const updatedAvgRate = newStock > 0 ? (currentVal + purchaseVal) / newStock : purchaseRate;

      if (materialId) {
        const matUpdate: Record<string, any> = {
          currentStock: increment(stockIncrement),
          avgRate: Math.round(updatedAvgRate * 100) / 100,
          updatedAt: new Date().toISOString(),
        };

        if (isPattiOrConvertible) {
          matUpdate.unit = 'KG';
          matUpdate.ratePerKg = purchaseRate;
          if (data.piecesPerKgUsed && data.piecesPerKgUsed > 0) {
            matUpdate.piecesPerKg = data.piecesPerKgUsed;
            matUpdate.ratePerPiece = Math.round((updatedAvgRate / data.piecesPerKgUsed) * 1000) / 1000;
          } else if (mat?.piecesPerKg && mat.piecesPerKg > 0) {
            matUpdate.ratePerPiece = Math.round((updatedAvgRate / mat.piecesPerKg) * 1000) / 1000;
          }
        }

        batch.update(doc(db, 'materials', materialId), matUpdate);

        // 3. Add to stock ledger
        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'MATERIAL',
          itemId: materialId,
          itemName: data.materialName || mat?.name || 'Raw Material',
          date: data.date,
          type: 'IN',
          quantity: stockIncrement,
          unit: isPattiOrConvertible ? 'KG' : (mat?.unit || data.unit || 'PCS'),
          balanceAfter: newStock,
          referenceNo: data.billNo || purchaseId,
          notes: isPattiOrConvertible
            ? `Patti purchase: ${stockIncrement} KG @ ₹${purchaseRate}/KG from ${data.vendorName || ''}${data.piecesPerKgUsed ? ` (${data.piecesPerKgUsed} pcs/kg yield)` : ''}`
            : `Purchase from ${data.vendorName || ''} @ ₹${purchaseRate}/${data.unit || 'PCS'}`,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }

      await batch.commit();
      return purchaseId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'purchases');
      throw err;
    }
  };

  const updatePurchase = async (id: string, data: Partial<Purchase>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'purchases', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `purchases/${id}`);
      throw err;
    }
  };

  const deletePurchase = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'purchases', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `purchases/${id}`);
      throw err;
    }
  };

  const recordMultiItemPurchase = async (data: {
    vendorName: string;
    supplierId?: string;
    billNo: string;
    date: string;
    items: PurchaseItem[];
    taxPercent: number;
    subtotal: number;
    grossAmount?: number;
    itemDiscountTotal?: number;
    billDiscount?: number;
    billDiscountType?: 'FIXED' | 'PERCENTAGE';
    billDiscountPercent?: number;
    totalDiscount?: number;
    additionalCharges?: number;
    additionalChargesNotes?: string;
    finalPayable?: number;
    totalAmount: number;
    amountPaid: number;
    balanceDue: number;
    paymentStatus: 'PAID' | 'PARTIAL' | 'CREDIT';
    paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER' | 'CREDIT' | 'SPLIT';
    paymentReference?: string;
    notes?: string;
    payments?: PaymentEntry[];
  }) => {
    if (!user) throw new Error('User not authenticated');
    const purchaseId = createId();

    const totalQty = data.items.reduce((s, it) => s + (it.quantity || 0), 0);
    const itemSummary =
      data.items.length === 1
        ? data.items[0].materialName
        : `${data.items.length} Items (${data.items.map((it) => it.materialName).slice(0, 2).join(', ')}${data.items.length > 2 ? '...' : ''})`;

    const gross = data.grossAmount !== undefined ? data.grossAmount : data.items.reduce((s, it) => s + (it.amount || 0), 0);
    const totalDisc = data.totalDiscount || 0;
    const addCharges = data.additionalCharges || 0;
    const finalAmount = data.finalPayable !== undefined ? data.finalPayable : data.totalAmount;
    const paid = Number(data.amountPaid) || 0;
    const balance = Math.max(0, finalAmount - paid);

    const initialPayments: PaymentEntry[] = data.payments && data.payments.length > 0
      ? data.payments
      : (paid > 0
          ? [
              {
                id: createId(),
                date: data.date,
                amount: paid,
                paymentMode: (data.paymentMode === 'CREDIT' ? 'UPI' : (data.paymentMode as any)) || 'UPI',
                referenceNo: data.paymentReference,
                notes: data.notes || 'Initial payment at bill creation',
                createdAt: new Date().toISOString(),
              },
            ]
          : []);

    const newPurchase: Purchase = {
      id: purchaseId,
      userId: user.uid,
      billNo: data.billNo,
      date: data.date,
      vendorName: data.vendorName,
      supplierId: data.supplierId,
      materialName: itemSummary,
      quantity: totalQty,
      taxPercent: data.taxPercent,
      subtotal: data.subtotal,
      
      grossAmount: gross,
      itemDiscountTotal: data.itemDiscountTotal || 0,
      billDiscount: data.billDiscount || 0,
      billDiscountType: data.billDiscountType || 'FIXED',
      billDiscountPercent: data.billDiscountPercent,
      totalDiscount: totalDisc,
      additionalCharges: addCharges,
      additionalChargesNotes: data.additionalChargesNotes,
      finalPayable: finalAmount,

      totalAmount: finalAmount,
      amountPaid: paid,
      balanceDue: balance,
      paymentStatus: balance <= 0 ? 'PAID' : (paid > 0 ? 'PARTIAL' : 'CREDIT'),
      paymentMode: data.paymentMode,
      paymentReference: data.paymentReference,
      notes: data.notes,
      items: data.items,
      payments: initialPayments,
      settlementDiscounts: [],
      createdAt: new Date().toISOString(),
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'purchases', purchaseId), newPurchase);

      // Process each line item
      for (const item of data.items) {
        const mat = materials.find((m) => m.id === item.materialId);
        const isPattiOrConvertible =
          mat?.isPatti ||
          mat?.category === 'PATTI' ||
          item.isPatti ||
          item.isUnallocatedPatti ||
          item.materialName.toLowerCase().includes('patti');

        const currentStock = mat ? (mat.currentStock || 0) : 0;
        const newStock = isPattiOrConvertible
          ? Math.round((currentStock + item.quantity) * 1000) / 1000
          : currentStock + item.quantity;

        const currentVal = currentStock * (mat?.avgRate || item.rate);
        const purchaseVal = item.quantity * item.rate;
        const updatedAvgRate = newStock > 0 ? Math.round(((currentVal + purchaseVal) / newStock) * 100) / 100 : item.rate;

        const matUpdate: Record<string, any> = {
          currentStock: increment(item.quantity),
          avgRate: updatedAvgRate,
          updatedAt: new Date().toISOString(),
        };

        if (isPattiOrConvertible) {
          matUpdate.unit = 'KG';
          matUpdate.ratePerKg = item.rate;
          if (mat?.piecesPerKg && mat.piecesPerKg > 0) {
            matUpdate.ratePerPiece = Math.round((updatedAvgRate / mat.piecesPerKg) * 1000) / 1000;
          }
        }

        batch.update(doc(db, 'materials', item.materialId), matUpdate);

        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'MATERIAL',
          itemId: item.materialId,
          itemName: item.materialName,
          date: data.date,
          type: 'IN',
          quantity: item.quantity,
          unit: item.unit,
          balanceAfter: newStock,
          referenceNo: data.billNo,
          notes: `Purchase Bill #${data.billNo} from ${data.vendorName} @ ₹${item.rate}/${item.unit}`,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }

      // Update Supplier Khatta
      if (data.supplierId) {
        batch.update(doc(db, 'suppliers', data.supplierId), {
          totalPurchased: increment(finalAmount),
          totalPaid: increment(paid),
          balanceDue: increment(balance),
          totalDiscountsReceived: increment(totalDisc),
          updatedAt: new Date().toISOString(),
        });
      }

      await batch.commit();
      return purchaseId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'purchases');
      throw err;
    }
  };

  // ===================== SUPPLIER ACTIONS =====================
  const addSupplier = async (data: Omit<Supplier, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newSupplier: Supplier = {
      ...data,
      id,
      userId: user.uid,
      totalDiscountsReceived: data.totalDiscountsReceived || 0,
      advanceBalance: data.advanceBalance || 0,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'suppliers', id), newSupplier);
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `suppliers/${id}`);
      throw err;
    }
  };

  const updateSupplier = async (id: string, data: Partial<Supplier>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'suppliers', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `suppliers/${id}`);
      throw err;
    }
  };

  const deleteSupplier = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'suppliers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
      throw err;
    }
  };

  const recordSupplierPayment = async (
    supplierId: string,
    amount: number,
    paymentMode: string,
    optionsOrNotes?: string | {
      purchaseId?: string;
      settlementDiscount?: number;
      settlementReason?: string;
      referenceNo?: string;
      notes?: string;
      date?: string;
      isAdvance?: boolean;
      allocatedBills?: Array<{
        purchaseId: string;
        billNo?: string;
        allocatedAmount: number;
        settlementDiscount?: number;
      }>;
    }
  ) => {
    if (!user) throw new Error('User not authenticated');
    const supp = suppliers.find((s) => s.id === supplierId);
    if (!supp) return;

    const isObj = typeof optionsOrNotes === 'object' && optionsOrNotes !== null;
    const notesStr = isObj ? (optionsOrNotes.notes || '') : (optionsOrNotes || '');
    const purchaseId = isObj ? optionsOrNotes.purchaseId : undefined;
    const settlementDiscount = isObj ? (Number(optionsOrNotes.settlementDiscount) || 0) : 0;
    const settlementReason = isObj ? (optionsOrNotes.settlementReason || 'Settlement discount / खाता छूट') : 'Settlement discount';
    const referenceNo = isObj ? optionsOrNotes.referenceNo : undefined;
    const payDate = isObj && optionsOrNotes.date ? optionsOrNotes.date : getTodayDate();
    const payAmount = Number(amount) || 0;
    const allocatedBills = isObj ? optionsOrNotes.allocatedBills : undefined;
    const isAdvance = Boolean(isObj && optionsOrNotes.isAdvance);

    const totalDeduction = payAmount + settlementDiscount;
    if (totalDeduction <= 0) return;

    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      const paymentDocId = createId();

      let primaryBillNo: string | undefined = undefined;

      // 1. Process Purchase Bill Updates (only if not an advance payment)
      if (!isAdvance && allocatedBills && allocatedBills.length > 0) {
        // Multi-bill custom allocation
        for (const alloc of allocatedBills) {
          const pur = purchases.find((p) => p.id === alloc.purchaseId);
          if (pur) {
            if (!primaryBillNo) primaryBillNo = pur.billNo;
            const curPays: PaymentEntry[] = pur.payments ? [...pur.payments] : [];
            if (alloc.allocatedAmount > 0) {
              curPays.push({
                id: createId(),
                date: payDate,
                amount: alloc.allocatedAmount,
                paymentMode: (paymentMode as PaymentMethod) || 'UPI',
                referenceNo,
                notes: notesStr || `Allocated payment to ${supp.name}`,
                createdAt: now,
              });
            }

            const curDiscs: DiscountEntry[] = pur.settlementDiscounts ? [...pur.settlementDiscounts] : [];
            const allocDisc = alloc.settlementDiscount || 0;
            if (allocDisc > 0) {
              curDiscs.push({
                id: createId(),
                date: payDate,
                amount: allocDisc,
                discountType: 'FIXED',
                reason: settlementReason,
                stage: 'SETTLEMENT',
                createdAt: now,
              });
            }

            const billPayable = pur.finalPayable || pur.totalAmount;
            const newAmountPaid = (pur.amountPaid || 0) + alloc.allocatedAmount;
            const newSettlementDiscounts = (pur.settlementDiscountTotal || 0) + allocDisc;
            const newBillBalance = Math.max(0, billPayable - newAmountPaid - newSettlementDiscounts);

            batch.update(doc(db, 'purchases', alloc.purchaseId), {
              amountPaid: newAmountPaid,
              settlementDiscountTotal: newSettlementDiscounts,
              balanceDue: newBillBalance,
              paymentStatus: newBillBalance <= 0 ? 'PAID' : 'PARTIAL',
              payments: curPays,
              settlementDiscounts: curDiscs,
              updatedAt: now,
            });
          }
        }
      } else if (!isAdvance && purchaseId) {
        // Single specific bill
        const pur = purchases.find((p) => p.id === purchaseId);
        if (pur) {
          primaryBillNo = pur.billNo;
          const currentPayments: PaymentEntry[] = pur.payments ? [...pur.payments] : [];
          if (payAmount > 0) {
            currentPayments.push({
              id: createId(),
              date: payDate,
              amount: payAmount,
              paymentMode: (paymentMode as PaymentMethod) || 'UPI',
              referenceNo,
              notes: notesStr || `Payment to ${supp.name}`,
              createdAt: now,
            });
          }

          const currentDiscounts: DiscountEntry[] = pur.settlementDiscounts ? [...pur.settlementDiscounts] : [];
          if (settlementDiscount > 0) {
            currentDiscounts.push({
              id: createId(),
              date: payDate,
              amount: settlementDiscount,
              discountType: 'FIXED',
              reason: settlementReason,
              stage: 'SETTLEMENT',
              createdAt: now,
            });
          }

          const billPayable = pur.finalPayable || pur.totalAmount;
          const newAmountPaid = (pur.amountPaid || 0) + payAmount;
          const newSettlementDiscounts = (pur.settlementDiscountTotal || 0) + settlementDiscount;
          const newBillBalance = Math.max(0, billPayable - newAmountPaid - newSettlementDiscounts);

          batch.update(doc(db, 'purchases', purchaseId), {
            amountPaid: newAmountPaid,
            settlementDiscountTotal: newSettlementDiscounts,
            balanceDue: newBillBalance,
            paymentStatus: newBillBalance <= 0 ? 'PAID' : 'PARTIAL',
            payments: currentPayments,
            settlementDiscounts: currentDiscounts,
            updatedAt: now,
          });
        }
      } else if (!isAdvance) {
        // Auto FIFO distribution across supplier's unpaid bills
        const unpaidBills = purchases
          .filter(
            (p) =>
              (p.supplierId === supplierId ||
                (p.vendorName && p.vendorName.toLowerCase().includes(supp.name.toLowerCase()))) &&
              (p.balanceDue === undefined || p.balanceDue > 0) &&
              p.paymentStatus !== 'PAID'
          )
          .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        let remainingToAllocate = payAmount;
        let remainingDiscToAllocate = settlementDiscount;

        for (const bill of unpaidBills) {
          if (remainingToAllocate <= 0 && remainingDiscToAllocate <= 0) break;
          const billDue = bill.balanceDue !== undefined ? bill.balanceDue : (bill.finalPayable || bill.totalAmount) - (bill.amountPaid || 0);
          if (billDue <= 0) continue;

          if (!primaryBillNo) primaryBillNo = bill.billNo;
          const allocPay = Math.min(remainingToAllocate, billDue);
          const leftAfterPay = billDue - allocPay;
          const allocDisc = Math.min(remainingDiscToAllocate, leftAfterPay);

          const curPays: PaymentEntry[] = bill.payments ? [...bill.payments] : [];
          if (allocPay > 0) {
            curPays.push({
              id: createId(),
              date: payDate,
              amount: allocPay,
              paymentMode: (paymentMode as PaymentMethod) || 'UPI',
              referenceNo,
              notes: notesStr || `Account payment to ${supp.name}`,
              createdAt: now,
            });
          }

          const curDiscs: DiscountEntry[] = bill.settlementDiscounts ? [...bill.settlementDiscounts] : [];
          if (allocDisc > 0) {
            curDiscs.push({
              id: createId(),
              date: payDate,
              amount: allocDisc,
              discountType: 'FIXED',
              reason: settlementReason,
              stage: 'SETTLEMENT',
              createdAt: now,
            });
          }

          const billPayable = bill.finalPayable || bill.totalAmount;
          const newAmountPaid = (bill.amountPaid || 0) + allocPay;
          const newSettlementDiscounts = (bill.settlementDiscountTotal || 0) + allocDisc;
          const newBillBalance = Math.max(0, billPayable - newAmountPaid - newSettlementDiscounts);

          batch.update(doc(db, 'purchases', bill.id), {
            amountPaid: newAmountPaid,
            settlementDiscountTotal: newSettlementDiscounts,
            balanceDue: newBillBalance,
            paymentStatus: newBillBalance <= 0 ? 'PAID' : 'PARTIAL',
            payments: curPays,
            settlementDiscounts: curDiscs,
            updatedAt: now,
          });

          remainingToAllocate -= allocPay;
          remainingDiscToAllocate -= allocDisc;
        }
      }

      // 2. Create document in supplier_payments collection
      const paymentDoc: SupplierPayment = {
        id: paymentDocId,
        userId: user.uid,
        supplierId,
        supplierName: supp.name,
        purchaseId: isAdvance ? undefined : purchaseId,
        billNo: isAdvance ? undefined : primaryBillNo,
        amount: payAmount,
        settlementDiscount: isAdvance ? 0 : settlementDiscount,
        date: payDate,
        paymentMode: (paymentMode as PaymentMethod) || 'UPI',
        referenceNo,
        notes: notesStr || (isAdvance ? 'Advance payment / पेशगी भुगतान' : ''),
        allocatedBills: isAdvance ? undefined : allocatedBills,
        isAdvance,
        auditTrail: [],
        status: 'ACTIVE',
        createdAt: now,
      };
      batch.set(doc(db, 'supplier_payments', paymentDocId), paymentDoc);

      // 3. Update Supplier document balances
      if (isAdvance) {
        batch.update(doc(db, 'suppliers', supplierId), {
          totalPaid: (supp.totalPaid || 0) + payAmount,
          advanceBalance: (supp.advanceBalance || 0) + payAmount,
          updatedAt: now,
        });
      } else {
        const currentDue = supp.balanceDue || 0;
        let newBalanceDue = currentDue;
        let newAdvance = supp.advanceBalance || 0;

        if (totalDeduction >= currentDue) {
          newBalanceDue = 0;
          const surplus = totalDeduction - currentDue;
          if (surplus > 0) {
            newAdvance += surplus;
          }
        } else {
          newBalanceDue = currentDue - totalDeduction;
        }

        batch.update(doc(db, 'suppliers', supplierId), {
          totalPaid: (supp.totalPaid || 0) + payAmount,
          totalDiscountsReceived: (supp.totalDiscountsReceived || 0) + settlementDiscount,
          balanceDue: newBalanceDue,
          advanceBalance: newAdvance,
          updatedAt: now,
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supplier_payments`);
      throw err;
    }
  };

  const editSupplierPayment = async (
    paymentId: string,
    updatedData: {
      amount: number;
      paymentMode: PaymentMethod;
      date: string;
      referenceNo?: string;
      notes?: string;
      settlementDiscount?: number;
      settlementReason?: string;
    },
    correctionReason: string
  ) => {
    if (!user) throw new Error('User not authenticated');
    const existing = supplierPayments.find((p) => p.id === paymentId);
    if (!existing) throw new Error('Payment record not found');

    const supp = suppliers.find((s) => s.id === existing.supplierId);
    if (!supp) throw new Error('Supplier record not found');

    const oldAmount = existing.amount || 0;
    const newAmount = Number(updatedData.amount) || 0;
    const deltaAmount = newAmount - oldAmount;

    const oldDiscount = existing.settlementDiscount || 0;
    const newDiscount = Number(updatedData.settlementDiscount) || 0;
    const deltaDiscount = newDiscount - oldDiscount;

    const now = new Date().toISOString();
    const batch = writeBatch(db);

    const auditEntry: SupplierPaymentAudit = {
      action: 'CORRECTION',
      timestamp: now,
      previousAmount: oldAmount,
      newAmount,
      previousMode: existing.paymentMode,
      newMode: updatedData.paymentMode,
      reason: correctionReason.trim() || 'Payment details corrected',
      editedBy: user.email || user.uid,
    };
    const updatedAuditTrail = [...(existing.auditTrail || []), auditEntry];

    // If linked to single purchase bill
    if (existing.purchaseId) {
      const pur = purchases.find((p) => p.id === existing.purchaseId);
      if (pur) {
        const curPays: PaymentEntry[] = (pur.payments || []).map((pay) => {
          if (pay.date === existing.date && pay.amount === oldAmount) {
            return {
              ...pay,
              amount: newAmount,
              date: updatedData.date,
              paymentMode: updatedData.paymentMode,
              referenceNo: updatedData.referenceNo,
              notes: updatedData.notes,
            };
          }
          return pay;
        });

        const curDiscs: DiscountEntry[] = (pur.settlementDiscounts || []).map((disc) => {
          if (disc.date === existing.date && disc.amount === oldDiscount) {
            return {
              ...disc,
              amount: newDiscount,
              date: updatedData.date,
              reason: updatedData.settlementReason || disc.reason,
            };
          }
          return disc;
        });

        const billPayable = pur.finalPayable || pur.totalAmount;
        const newPaid = Math.max(0, (pur.amountPaid || 0) + deltaAmount);
        const newDiscTotal = Math.max(0, (pur.settlementDiscountTotal || 0) + deltaDiscount);
        const newDue = Math.max(0, billPayable - newPaid - newDiscTotal);

        batch.update(doc(db, 'purchases', existing.purchaseId), {
          amountPaid: newPaid,
          settlementDiscountTotal: newDiscTotal,
          balanceDue: newDue,
          paymentStatus: newDue <= 0 ? 'PAID' : (newPaid > 0 ? 'PARTIAL' : 'CREDIT'),
          payments: curPays,
          settlementDiscounts: curDiscs,
          updatedAt: now,
        });
      }
    }

    // Adjust supplier document
    const curDue = supp.balanceDue || 0;
    const curPaid = supp.totalPaid || 0;
    const curDiscs = supp.totalDiscountsReceived || 0;
    const newTotalPaid = Math.max(0, curPaid + deltaAmount);
    const newTotalDiscs = Math.max(0, curDiscs + deltaDiscount);
    const totalReductionDelta = deltaAmount + deltaDiscount;
    const newSupplierDue = Math.max(0, curDue - totalReductionDelta);

    batch.update(doc(db, 'suppliers', supp.id), {
      totalPaid: newTotalPaid,
      totalDiscountsReceived: newTotalDiscs,
      balanceDue: newSupplierDue,
      updatedAt: now,
    });

    // Update payment record in supplier_payments
    batch.update(doc(db, 'supplier_payments', paymentId), {
      amount: newAmount,
      settlementDiscount: newDiscount,
      paymentMode: updatedData.paymentMode,
      date: updatedData.date,
      referenceNo: updatedData.referenceNo || '',
      notes: updatedData.notes || '',
      status: 'CORRECTED',
      auditTrail: updatedAuditTrail,
      updatedAt: now,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supplier_payments/${paymentId}`);
      throw err;
    }
  };

  const reverseSupplierPayment = async (paymentId: string, reason: string) => {
    if (!user) throw new Error('User not authenticated');
    const existing = supplierPayments.find((p) => p.id === paymentId);
    if (!existing || existing.status === 'REVERSED') return;

    const supp = suppliers.find((s) => s.id === existing.supplierId);
    if (!supp) return;

    const revAmount = existing.amount || 0;
    const revDiscount = existing.settlementDiscount || 0;
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    const auditEntry: SupplierPaymentAudit = {
      action: 'REVERSAL',
      timestamp: now,
      previousAmount: revAmount,
      newAmount: 0,
      previousMode: existing.paymentMode,
      newMode: 'REVERSED',
      reason: reason.trim() || 'Payment reversed by authorized user',
      editedBy: user.email || user.uid,
    };
    const updatedAuditTrail = [...(existing.auditTrail || []), auditEntry];

    // If linked to purchase bill
    if (existing.purchaseId) {
      const pur = purchases.find((p) => p.id === existing.purchaseId);
      if (pur) {
        const curPays: PaymentEntry[] = (pur.payments || []).filter(
          (p) => !(p.date === existing.date && p.amount === revAmount)
        );
        const curDiscs: DiscountEntry[] = (pur.settlementDiscounts || []).filter(
          (d) => !(d.date === existing.date && d.amount === revDiscount)
        );

        const billPayable = pur.finalPayable || pur.totalAmount;
        const newPaid = Math.max(0, (pur.amountPaid || 0) - revAmount);
        const newDiscTotal = Math.max(0, (pur.settlementDiscountTotal || 0) - revDiscount);
        const newDue = Math.max(0, billPayable - newPaid - newDiscTotal);

        batch.update(doc(db, 'purchases', existing.purchaseId), {
          amountPaid: newPaid,
          settlementDiscountTotal: newDiscTotal,
          balanceDue: newDue,
          paymentStatus: newDue <= 0 ? 'PAID' : (newPaid > 0 ? 'PARTIAL' : 'CREDIT'),
          payments: curPays,
          settlementDiscounts: curDiscs,
          updatedAt: now,
        });
      }
    }

    // Re-instate supplier outstanding
    const curDue = supp.balanceDue || 0;
    const curPaid = supp.totalPaid || 0;
    const curDiscs = supp.totalDiscountsReceived || 0;

    batch.update(doc(db, 'suppliers', supp.id), {
      totalPaid: Math.max(0, curPaid - revAmount),
      totalDiscountsReceived: Math.max(0, curDiscs - revDiscount),
      balanceDue: curDue + revAmount + revDiscount,
      updatedAt: now,
    });

    batch.update(doc(db, 'supplier_payments', paymentId), {
      status: 'REVERSED',
      auditTrail: updatedAuditTrail,
      updatedAt: now,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supplier_payments/${paymentId}`);
      throw err;
    }
  };

  const deleteSupplierPayment = async (paymentId: string, reason: string = 'Payment deleted by user') => {
    if (!user) throw new Error('User not authenticated');
    const existing = supplierPayments.find((p) => p.id === paymentId);
    if (!existing) return;

    const supp = suppliers.find((s) => s.id === existing.supplierId);
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    // 1. Reverse from allocated purchase bills if any
    if (existing.allocatedBills && existing.allocatedBills.length > 0) {
      for (const alloc of existing.allocatedBills) {
        const pur = purchases.find((p) => p.id === alloc.purchaseId);
        if (pur) {
          const curPays = (pur.payments || []).filter(
            (p) => !(p.date === existing.date && Math.abs(p.amount - alloc.allocatedAmount) < 0.001)
          );
          const curDiscs = (pur.settlementDiscounts || []).filter(
            (d) => !(d.date === existing.date && Math.abs(d.amount - (alloc.settlementDiscount || 0)) < 0.001)
          );
          const billPayable = pur.finalPayable || pur.totalAmount;
          const newPaid = Math.max(0, (pur.amountPaid || 0) - alloc.allocatedAmount);
          const newDiscTotal = Math.max(0, (pur.settlementDiscountTotal || 0) - (alloc.settlementDiscount || 0));
          const newDue = Math.max(0, billPayable - newPaid - newDiscTotal);

          batch.update(doc(db, 'purchases', alloc.purchaseId), {
            amountPaid: newPaid,
            settlementDiscountTotal: newDiscTotal,
            balanceDue: newDue,
            paymentStatus: newDue <= 0 ? 'PAID' : (newPaid > 0 ? 'PARTIAL' : 'CREDIT'),
            payments: curPays,
            settlementDiscounts: curDiscs,
            updatedAt: now,
          });
        }
      }
    } else if (existing.purchaseId) {
      const pur = purchases.find((p) => p.id === existing.purchaseId);
      if (pur) {
        const curPays = (pur.payments || []).filter(
          (p) => !(p.date === existing.date && Math.abs(p.amount - existing.amount) < 0.001)
        );
        const curDiscs = (pur.settlementDiscounts || []).filter(
          (d) => !(d.date === existing.date && Math.abs(d.amount - (existing.settlementDiscount || 0)) < 0.001)
        );
        const billPayable = pur.finalPayable || pur.totalAmount;
        const newPaid = Math.max(0, (pur.amountPaid || 0) - existing.amount);
        const newDiscTotal = Math.max(0, (pur.settlementDiscountTotal || 0) - (existing.settlementDiscount || 0));
        const newDue = Math.max(0, billPayable - newPaid - newDiscTotal);

        batch.update(doc(db, 'purchases', existing.purchaseId), {
          amountPaid: newPaid,
          settlementDiscountTotal: newDiscTotal,
          balanceDue: newDue,
          paymentStatus: newDue <= 0 ? 'PAID' : (newPaid > 0 ? 'PARTIAL' : 'CREDIT'),
          payments: curPays,
          settlementDiscounts: curDiscs,
          updatedAt: now,
        });
      }
    }

    // 2. Reverse from supplier balances
    if (supp) {
      const curDue = supp.balanceDue || 0;
      const curPaid = supp.totalPaid || 0;
      const curDiscs = supp.totalDiscountsReceived || 0;
      const curAdv = supp.advanceBalance || 0;

      if (existing.isAdvance) {
        batch.update(doc(db, 'suppliers', supp.id), {
          totalPaid: Math.max(0, curPaid - existing.amount),
          advanceBalance: Math.max(0, curAdv - existing.amount),
          updatedAt: now,
        });
      } else {
        batch.update(doc(db, 'suppliers', supp.id), {
          totalPaid: Math.max(0, curPaid - existing.amount),
          totalDiscountsReceived: Math.max(0, curDiscs - (existing.settlementDiscount || 0)),
          balanceDue: curDue + existing.amount + (existing.settlementDiscount || 0),
          updatedAt: now,
        });
      }
    }

    // 3. Delete from supplier_payments
    batch.delete(doc(db, 'supplier_payments', paymentId));

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `supplier_payments/${paymentId}`);
      throw err;
    }
  };

  const cleanupSupplierPaymentsAndReconcile = async () => {
    if (!user) throw new Error('User not authenticated');
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    // 1. Delete all supplier_payments docs
    for (const pay of supplierPayments) {
      batch.delete(doc(db, 'supplier_payments', pay.id));
    }

    // 2. Reset payment status and balance on all purchases without deleting the bill or line items
    for (const pur of purchases) {
      const billPayable = pur.finalPayable || pur.totalAmount;
      batch.update(doc(db, 'purchases', pur.id), {
        amountPaid: 0,
        settlementDiscountTotal: 0,
        balanceDue: billPayable,
        paymentStatus: 'CREDIT',
        payments: [],
        settlementDiscounts: [],
        updatedAt: now,
      });
    }

    // 3. Reconcile each supplier's balanceDue with retained purchase bills
    for (const supp of suppliers) {
      const suppPurchases = purchases.filter(
        (p) =>
          p.supplierId === supp.id ||
          (p.vendorName && p.vendorName.toLowerCase().includes(supp.name.toLowerCase()))
      );
      const totalBilled = suppPurchases.reduce((s, p) => s + (p.finalPayable || p.totalAmount), 0);
      const openingBal = supp.openingBalance || 0;

      batch.update(doc(db, 'suppliers', supp.id), {
        totalPurchased: totalBilled,
        totalPaid: 0,
        totalDiscountsReceived: 0,
        advanceBalance: 0,
        balanceDue: totalBilled + openingBal,
        updatedAt: now,
      });
    }

    try {
      await batch.commit();
      return {
        deletedCount: supplierPayments.length,
        reconciledSuppliers: suppliers.length,
        updatedBills: purchases.length,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'supplier_payments/cleanup');
      throw err;
    }
  };

  // ===================== ALLOCATE GENERAL PATTI =====================
  const allocateGeneralPatti = async (targetMaterialId: string, kgToAllocate: number) => {
    if (!user) throw new Error('User not authenticated');
    if (kgToAllocate <= 0) return;

    const generalPatti = materials.find(
      (m) =>
        m.isUnallocatedPatti ||
        m.name.toLowerCase().includes('unallocated') ||
        m.name.toLowerCase().includes('general')
    );
    const targetPatti = materials.find((m) => m.id === targetMaterialId);

    if (!generalPatti) throw new Error('General / Unallocated Patti material not found');
    if (!targetPatti) throw new Error('Target Patti material not found');
    if ((generalPatti.currentStock || 0) < kgToAllocate) {
      throw new Error(
        `अनावंटित पट्टी का स्टॉक कम है (Insufficient General Patti): उपलब्ध ${generalPatti.currentStock} KG, आवश्यक ${kgToAllocate} KG`
      );
    }

    try {
      const batch = writeBatch(db);
      const currentGenStock = generalPatti.currentStock || 0;
      const newGenStock = Math.round((currentGenStock - kgToAllocate) * 1000) / 1000;
      const currentTargetStock = targetPatti.currentStock || 0;
      const newTargetStock = Math.round((currentTargetStock + kgToAllocate) * 1000) / 1000;

      // Deduct from general
      batch.update(doc(db, 'materials', generalPatti.id), {
        currentStock: increment(-kgToAllocate),
        updatedAt: new Date().toISOString(),
      });

      // Add to target
      batch.update(doc(db, 'materials', targetPatti.id), {
        currentStock: increment(kgToAllocate),
        ratePerKg: targetPatti.ratePerKg || generalPatti.avgRate || 75,
        updatedAt: new Date().toISOString(),
      });

      // Ledger for OUT
      const ledgerOutId = createId();
      batch.set(doc(db, 'stock_ledger', ledgerOutId), {
        id: ledgerOutId,
        userId: user.uid,
        itemType: 'MATERIAL',
        itemId: generalPatti.id,
        itemName: generalPatti.name,
        date: getTodayDate(),
        type: 'OUT',
        quantity: kgToAllocate,
        unit: 'KG',
        balanceAfter: newGenStock,
        notes: `Allocated ${kgToAllocate} KG to ${targetPatti.name}`,
        createdAt: new Date().toISOString(),
      });

      // Ledger for IN
      const ledgerInId = createId();
      batch.set(doc(db, 'stock_ledger', ledgerInId), {
        id: ledgerInId,
        userId: user.uid,
        itemType: 'MATERIAL',
        itemId: targetPatti.id,
        itemName: targetPatti.name,
        date: getTodayDate(),
        type: 'IN',
        quantity: kgToAllocate,
        unit: 'KG',
        balanceAfter: newTargetStock,
        notes: `Transferred ${kgToAllocate} KG from General Unallocated Patti`,
        createdAt: new Date().toISOString(),
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'materials');
      throw err;
    }
  };

  // ===================== OPENING STOCK ACTION =====================
  const recordOpeningStock = async (
    itemType: 'MATERIAL' | 'BOX',
    itemId: string,
    quantity: number,
    unitRate?: number,
    notes?: string
  ) => {
    if (!user) throw new Error('User not authenticated');
    const collectionName = itemType === 'MATERIAL' ? 'materials' : 'products';
    const targetItem =
      itemType === 'MATERIAL'
        ? materials.find((m) => m.id === itemId)
        : products.find((p) => p.id === itemId);

    if (!targetItem) return;

    try {
      const batch = writeBatch(db);
      const updateObj: Record<string, any> = {
        currentStock: quantity,
        updatedAt: new Date().toISOString(),
      };
      if (unitRate !== undefined && unitRate > 0) {
        if (itemType === 'MATERIAL') {
          updateObj.avgRate = unitRate;
        } else {
          updateObj.estCost = unitRate;
        }
      }
      batch.update(doc(db, collectionName, itemId), updateObj);

      const ledgerId = createId();
      batch.set(doc(db, 'stock_ledger', ledgerId), {
        id: ledgerId,
        userId: user.uid,
        itemType,
        itemId,
        itemName: targetItem.name,
        date: getTodayDate(),
        type: 'ADJUSTMENT',
        quantity,
        unit: (targetItem as any).unit || 'PCS',
        balanceAfter: quantity,
        notes: notes || 'Opening Stock / शुरुआती स्टॉक समायोजन',
        createdAt: new Date().toISOString(),
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, collectionName);
      throw err;
    }
  };


  // ===================== PRODUCT (READY BOX) ACTIONS =====================
  const addProduct = async (data: Omit<Product, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newProduct: Product = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'products', id), newProduct);

      // Add to stock ledger if opening stock > 0
      if (newProduct.currentStock > 0) {
        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'BOX',
          itemId: id,
          itemName: `${newProduct.name} (${newProduct.size})`,
          date: getTodayDate(),
          type: 'IN',
          quantity: newProduct.currentStock,
          unit: 'PCS',
          balanceAfter: newProduct.currentStock,
          notes: 'Opening Box Stock / शुरुआती डिब्बा स्टॉक',
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
      throw err;
    }
  };

  const updateProduct = async (id: string, data: Partial<Product>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'products', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
      throw err;
    }
  };

  const deleteProduct = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'products', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
      throw err;
    }
  };

  const adjustProductStock = async (id: string, newStock: number, reason: string) => {
    if (!user) throw new Error('User not authenticated');
    const prod = products.find((p) => p.id === id);
    if (!prod) return;

    const diff = newStock - prod.currentStock;
    const type: 'IN' | 'OUT' | 'ADJUSTMENT' = diff >= 0 ? 'IN' : 'OUT';

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'products', id), {
        currentStock: newStock,
        updatedAt: new Date().toISOString(),
      });

      const ledgerId = createId();
      const ledgerEntry: StockLedger = {
        id: ledgerId,
        userId: user.uid,
        itemType: 'BOX',
        itemId: id,
        itemName: `${prod.name} (${prod.size})`,
        date: getTodayDate(),
        type,
        quantity: Math.abs(diff),
        unit: 'PCS',
        balanceAfter: newStock,
        notes: `Manual Stock Audit: ${reason}`,
        createdAt: new Date().toISOString(),
      };
      batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
      throw err;
    }
  };

  // ===================== BOM ACTIONS =====================
  const addBOM = async (data: Omit<BOM, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newBOM: BOM = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'boms', id), newBOM);

      // Link to product if product has no bomId
      if (data.productId) {
        await updateDoc(doc(db, 'products', data.productId), {
          bomId: id,
          estCost: data.estimatedCostPerUnit,
        });
      }
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `boms/${id}`);
      throw err;
    }
  };

  const updateBOM = async (id: string, data: Partial<BOM>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'boms', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
      if (data.productId && data.estimatedCostPerUnit !== undefined) {
        await updateDoc(doc(db, 'products', data.productId), {
          estCost: data.estimatedCostPerUnit,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `boms/${id}`);
      throw err;
    }
  };

  const deleteBOM = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'boms', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `boms/${id}`);
      throw err;
    }
  };

  // ===================== PRODUCTION MANAGEMENT =====================
  const recordProductionBatch = async (
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & {
      allowNegativeStock?: boolean;
    }
  ) => {
    if (!user) throw new Error('User not authenticated');
    const batchId = createId();
    const newBatch: ProductionBatch = {
      ...data,
      id: batchId,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    try {
      const batch = writeBatch(db);

      // 1. Create production batch record
      batch.set(doc(db, 'production_batches', batchId), newBatch);

      // 2. Increase finished sweet box stock
      const prod = products.find((p) => p.id === data.productId);
      const currentBoxStock = prod ? prod.currentStock : 0;
      const newBoxStock = currentBoxStock + data.quantityProduced;

      batch.update(doc(db, 'products', data.productId), {
        currentStock: increment(data.quantityProduced),
        updatedAt: new Date().toISOString(),
      });

      // 3. Log Box Stock IN
      const boxLedgerId = createId();
      const boxLedgerEntry: StockLedger = {
        id: boxLedgerId,
        userId: user.uid,
        itemType: 'BOX',
        itemId: data.productId,
        itemName: `${data.productName}`,
        date: data.date,
        type: 'IN',
        quantity: data.quantityProduced,
        unit: 'PCS',
        balanceAfter: newBoxStock,
        referenceNo: data.batchNumber,
        notes: `Production Batch completed by ${data.karigarName || 'Team'}`,
        createdAt: new Date().toISOString(),
      };
      batch.set(doc(db, 'stock_ledger', boxLedgerId), boxLedgerEntry);

      // 4. Deduct raw materials (Bottom, Folding, Patti, etc.)
      let itemsToDeduct: { materialId: string; materialName: string; quantity: number; unit: string; role?: string }[] = [];

      if (data.materialsConsumed && data.materialsConsumed.length > 0) {
        itemsToDeduct = data.materialsConsumed.map((m) => ({
          materialId: m.materialId,
          materialName: m.materialName,
          quantity: m.quantity,
          unit: m.unit,
          role: m.role,
        }));
      } else {
        const linkedBOM = boms.find((b) => b.id === data.bomId || b.productId === data.productId);
        if (linkedBOM && linkedBOM.items.length > 0 && linkedBOM.batchBaseQty > 0) {
          const factor = data.quantityProduced / linkedBOM.batchBaseQty;
          itemsToDeduct = linkedBOM.items.map((item) => ({
            materialId: item.materialId,
            materialName: item.materialName,
            quantity: Math.round(item.quantityNeeded * factor * 100) / 100,
            unit: item.unit,
            role: item.role,
          }));
        }
      }

      // 5. Stock Sufficiency Check & Patti Conversion Check
      for (const item of itemsToDeduct) {
        const mat = materials.find((m) => m.id === item.materialId);
        const isPattiItem = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';

        if (isPattiItem) {
          // Rule 10: Patti category must have piecesPerKg configured to consume in production
          if (!mat?.piecesPerKg || mat.piecesPerKg <= 0) {
            throw new Error(
              `उत्पादन रोका गया (Production Blocked): "${item.materialName}" का 1 KG में Pieces रूपांतरण सेट नहीं है। डिब्बा निर्माण में पट्टी की खपत दर्ज करने से पहले कृपया पट्टी मास्टर (Patti Master) में जाकर Pieces per KG दर्ज करें।`
            );
          }

          // Convert required PCS into required KG
          const requiredKg = Math.round((item.quantity / mat.piecesPerKg) * 1000) / 1000;
          const availableKg = mat.currentStock || 0;

          if (!data.allowNegativeStock && availableKg < requiredKg) {
            throw new Error(
              `पट्टी स्टॉक की कमी (Insufficient Patti Stock): "${item.materialName}". उपलब्ध: ${availableKg} KG (≈ ${Math.round(availableKg * mat.piecesPerKg)} PCS), आवश्यक: ${requiredKg} KG (${item.quantity} PCS). कृपया पहले पट्टी खरीद दर्ज करें।`
            );
          }
        } else {
          const available = mat ? mat.currentStock : 0;
          if (!data.allowNegativeStock && available < item.quantity) {
            throw new Error(
              `स्टॉक की कमी (Insufficient Stock): "${item.materialName}". उपलब्ध: ${available} ${item.unit}, आवश्यक: ${item.quantity} ${item.unit}. कृपया कच्चा माल खरीद दर्ज करें या मात्रा कम करें।`
            );
          }
        }
      }

      // 6. Perform inventory deductions and ledger logging
      for (const item of itemsToDeduct) {
        if (item.quantity > 0) {
          const mat = materials.find((m) => m.id === item.materialId);
          const isPattiItem = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';

          if (isPattiItem && mat?.piecesPerKg && mat.piecesPerKg > 0) {
            // Deduct in KG from Patti material
            const kgToDeduct = Math.round((item.quantity / mat.piecesPerKg) * 1000) / 1000;
            const currentMatStock = mat ? (mat.currentStock || 0) : 0;
            const newMatStock = Math.max(0, Math.round((currentMatStock - kgToDeduct) * 1000) / 1000);

            batch.update(doc(db, 'materials', item.materialId), {
              currentStock: increment(-kgToDeduct),
              updatedAt: new Date().toISOString(),
            });

            const matLedgerId = createId();
            const matLedgerEntry: StockLedger = {
              id: matLedgerId,
              userId: user.uid,
              itemType: 'MATERIAL',
              itemId: item.materialId,
              itemName: item.materialName,
              date: data.date,
              type: 'OUT',
              quantity: kgToDeduct,
              unit: 'KG',
              balanceAfter: newMatStock,
              referenceNo: data.batchNumber,
              notes: `Consumed in batch ${data.batchNumber}: ${kgToDeduct} KG (≈ ${item.quantity} PCS @ ${mat.piecesPerKg} pcs/kg for ${data.quantityProduced} ${prod?.name || 'Boxes'})`,
              createdAt: new Date().toISOString(),
            };
            batch.set(doc(db, 'stock_ledger', matLedgerId), matLedgerEntry);
          } else {
            const currentMatStock = mat ? mat.currentStock : 0;
            const newMatStock = Math.max(0, currentMatStock - item.quantity);

            batch.update(doc(db, 'materials', item.materialId), {
              currentStock: increment(-item.quantity),
              updatedAt: new Date().toISOString(),
            });

            const matLedgerId = createId();
            const matLedgerEntry: StockLedger = {
              id: matLedgerId,
              userId: user.uid,
              itemType: 'MATERIAL',
              itemId: item.materialId,
              itemName: item.materialName,
              date: data.date,
              type: 'OUT',
              quantity: item.quantity,
              unit: item.unit,
              balanceAfter: newMatStock,
              referenceNo: data.batchNumber,
              notes: `Consumed in batch ${data.batchNumber} (${data.quantityProduced} ${prod?.name || 'Boxes'})`,
              createdAt: new Date().toISOString(),
            };
            batch.set(doc(db, 'stock_ledger', matLedgerId), matLedgerEntry);
          }
        }
      }

      await batch.commit();
      return batchId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'production_batches');
      throw err;
    }
  };

  // ===================== SALES MANAGEMENT =====================
  const recordSale = async (data: Omit<Sale, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const saleId = createId();

    const gross = data.grossAmount !== undefined ? data.grossAmount : data.items.reduce((s, it) => s + (it.total || (it.quantity * it.rate)), 0);
    const itemDiscTotal = data.itemDiscountTotal !== undefined ? data.itemDiscountTotal : data.items.reduce((s, it) => s + (it.itemDiscount || 0), 0);
    const billDisc = data.billDiscount || data.discount || 0;
    const totalDisc = data.totalDiscount !== undefined ? data.totalDiscount : (itemDiscTotal + billDisc);
    const addCharges = data.additionalCharges || 0;
    const finalAmount = data.finalPayable !== undefined ? data.finalPayable : data.totalAmount;
    const paid = Number(data.amountPaid) || 0;
    const balance = Math.max(0, finalAmount - paid);

    const initialPayments: PaymentEntry[] = data.payments && data.payments.length > 0
      ? data.payments
      : (paid > 0
          ? [
              {
                id: createId(),
                date: data.date,
                amount: paid,
                paymentMode: (data.paymentMode === 'CREDIT' ? 'UPI' : (data.paymentMode as any)) || 'UPI',
                referenceNo: data.paymentReference,
                notes: data.notes || 'Initial invoice receipt',
                createdAt: new Date().toISOString(),
              },
            ]
          : []);

    const newSale: Sale = {
      ...data,
      id: saleId,
      userId: user.uid,
      grossAmount: gross,
      itemDiscountTotal: itemDiscTotal,
      billDiscount: billDisc,
      billDiscountType: data.billDiscountType || 'FIXED',
      billDiscountPercent: data.billDiscountPercent,
      totalDiscount: totalDisc,
      additionalCharges: addCharges,
      additionalChargesNotes: data.additionalChargesNotes,
      finalPayable: finalAmount,
      totalAmount: finalAmount,
      amountPaid: paid,
      balanceDue: balance,
      discount: totalDisc,
      paymentStatus: balance <= 0 ? 'PAID' : (paid > 0 ? 'PARTIAL' : 'UNPAID'),
      payments: initialPayments,
      settlementDiscounts: [],
      createdAt: new Date().toISOString(),
    };

    try {
      const batch = writeBatch(db);

      // 1. Save sale invoice
      batch.set(doc(db, 'sales', saleId), newSale);

      // 2. Deduct ready boxes from inventory & log dispatch
      for (const item of data.items) {
        const prod = products.find((p) => p.id === item.productId);
        const currentStock = prod ? prod.currentStock : 0;
        const newStock = Math.max(0, currentStock - item.quantity);

        batch.update(doc(db, 'products', item.productId), {
          currentStock: increment(-item.quantity),
          updatedAt: new Date().toISOString(),
        });

        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'BOX',
          itemId: item.productId,
          itemName: item.productName,
          date: data.date,
          type: 'OUT',
          quantity: item.quantity,
          unit: 'PCS',
          balanceAfter: newStock,
          referenceNo: data.invoiceNo,
          notes: `Sold to ${data.customerName} @ ₹${item.rate}`,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }

      // 3. Update customer Khatta if linked
      if (data.customerId) {
        batch.update(doc(db, 'customers', data.customerId), {
          totalBilled: increment(finalAmount),
          totalPaid: increment(paid),
          balanceDue: increment(balance),
          totalDiscountsAllowed: increment(totalDisc),
          updatedAt: new Date().toISOString(),
        });
      }

      await batch.commit();
      return saleId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sales');
      throw err;
    }
  };

  // ===================== CUSTOMER ACTIONS =====================
  const addCustomer = async (data: Omit<Customer, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newCustomer: Customer = {
      ...data,
      id,
      userId: user.uid,
      totalDiscountsAllowed: data.totalDiscountsAllowed || 0,
      advanceBalance: data.advanceBalance || 0,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'customers', id), newCustomer);
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `customers/${id}`);
      throw err;
    }
  };

  const updateCustomer = async (id: string, data: Partial<Customer>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'customers', id), {
        ...data,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`);
      throw err;
    }
  };

  const deleteCustomer = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'customers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
      throw err;
    }
  };

  const recordCustomerPayment = async (
    customerId: string,
    amount: number,
    paymentMode: string,
    optionsOrNotes?: string | {
      saleId?: string;
      settlementDiscount?: number;
      settlementReason?: string;
      referenceNo?: string;
      notes?: string;
      date?: string;
    }
  ) => {
    if (!user) throw new Error('User not authenticated');
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return;

    const isObj = typeof optionsOrNotes === 'object' && optionsOrNotes !== null;
    const notesStr = isObj ? (optionsOrNotes.notes || '') : (optionsOrNotes || '');
    const saleId = isObj ? optionsOrNotes.saleId : undefined;
    const settlementDiscount = isObj ? (Number(optionsOrNotes.settlementDiscount) || 0) : 0;
    const settlementReason = isObj ? (optionsOrNotes.settlementReason || 'Settlement discount / खाता छूट') : 'Settlement discount';
    const referenceNo = isObj ? optionsOrNotes.referenceNo : undefined;
    const payDate = isObj && optionsOrNotes.date ? optionsOrNotes.date : getTodayDate();
    const payAmount = Number(amount) || 0;

    const totalDeduction = payAmount + settlementDiscount;
    if (totalDeduction <= 0) return;

    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();

      // 1. Update sale invoice if specified
      if (saleId) {
        const sale = sales.find((s) => s.id === saleId);
        if (sale) {
          const currentPayments: PaymentEntry[] = sale.payments ? [...sale.payments] : [];
          if (payAmount > 0) {
            currentPayments.push({
              id: createId(),
              date: payDate,
              amount: payAmount,
              paymentMode: (paymentMode as any) || 'UPI',
              referenceNo,
              notes: notesStr || `Receipt from ${cust.name}`,
              createdAt: now,
            });
          }

          const currentDiscounts: DiscountEntry[] = sale.settlementDiscounts ? [...sale.settlementDiscounts] : [];
          if (settlementDiscount > 0) {
            currentDiscounts.push({
              id: createId(),
              date: payDate,
              amount: settlementDiscount,
              discountType: 'FIXED',
              reason: settlementReason,
              stage: 'SETTLEMENT',
              createdAt: now,
            });
          }

          const invoicePayable = sale.finalPayable || sale.totalAmount;
          const newAmountPaid = (sale.amountPaid || 0) + payAmount;
          const newSettlementDiscounts = (sale.settlementDiscountTotal || 0) + settlementDiscount;
          const newInvoiceBalance = Math.max(0, invoicePayable - newAmountPaid - newSettlementDiscounts);

          batch.update(doc(db, 'sales', saleId), {
            amountPaid: newAmountPaid,
            settlementDiscountTotal: newSettlementDiscounts,
            balanceDue: newInvoiceBalance,
            paymentStatus: newInvoiceBalance <= 0 ? 'PAID' : 'PARTIAL',
            payments: currentPayments,
            settlementDiscounts: currentDiscounts,
            updatedAt: now,
          });
        }
      }

      // 2. Update Customer document
      const currentDue = cust.balanceDue || 0;
      let newBalanceDue = currentDue;
      let newAdvance = cust.advanceBalance || 0;

      if (totalDeduction >= currentDue) {
        newBalanceDue = 0;
        const surplus = totalDeduction - currentDue;
        if (surplus > 0) {
          newAdvance += surplus;
        }
      } else {
        newBalanceDue = currentDue - totalDeduction;
      }

      batch.update(doc(db, 'customers', customerId), {
        totalPaid: (cust.totalPaid || 0) + payAmount,
        totalDiscountsAllowed: (cust.totalDiscountsAllowed || 0) + settlementDiscount,
        balanceDue: newBalanceDue,
        advanceBalance: newAdvance,
        updatedAt: now,
      });

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
      throw err;
    }
  };

  // ===================== WORKER & WAGES =====================
  const addWorker = async (data: Omit<Worker, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newWorker: Worker = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'workers', id), newWorker);
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workers/${id}`);
      throw err;
    }
  };

  const updateWorker = async (id: string, data: Partial<Worker>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await updateDoc(doc(db, 'workers', id), data);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workers/${id}`);
      throw err;
    }
  };

  const recordWage = async (data: Omit<WageRecord, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newRecord: WageRecord = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'wages', id), newRecord);
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wages/${id}`);
      throw err;
    }
  };

  // ===================== EXPENSES =====================
  const addExpense = async (data: Omit<Expense, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    const id = createId();
    const newExpense: Expense = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDoc(doc(db, 'expenses', id), newExpense);
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `expenses/${id}`);
      throw err;
    }
  };

  const deleteExpense = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    try {
      await deleteDoc(doc(db, 'expenses', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
      throw err;
    }
  };

  // ===================== SETTINGS & PROFILE =====================
  const updateBusinessProfile = async (data: Partial<BusinessProfile>) => {
    if (!user) throw new Error('User not authenticated');
    const id = businessProfile?.id || 'profile_default';
    const updated: BusinessProfile = {
      businessName: 'Shree Ganesh Sweet Box Packaging',
      tagline: 'Premium Mithai, Kaju Katli & Rigid Box Manufacturers',
      ownerName: 'Kunj Tiwari',
      phone: '+91 98765 43210',
      email: user.email || 'kunjtiwari2001@gmail.com',
      address: 'Plot No. 42, Packaging Industrial Zone, GIDC',
      city: 'Jaipur',
      state: 'Rajasthan',
      gstin: '08AAAAA0000A1Z5',
      bankName: 'State Bank of India',
      accountNo: '34820193849',
      ifsc: 'SBIN0004210',
      upiId: 'shreeganeshboxes@upi',
      ...businessProfile,
      ...data,
      id,
      userId: user.uid,
      updatedAt: new Date().toISOString(),
    };

    try {
      await setDoc(doc(db, 'business_profile', id), updated);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `business_profile/${id}`);
      throw err;
    }
  };

  // ===================== SEED SAMPLE DATA =====================
  // Sample/demo data loading is permanently disabled for production use.
  const seedInitialData = async () => {
    return;
    if (!user) throw new Error('User not authenticated');
    const uid = user.uid;
    const today = getTodayDate();

    const batch = writeBatch(db);

    // Business Profile
    const profileId = 'profile_main';
    batch.set(doc(db, 'business_profile', profileId), {
      id: profileId,
      userId: uid,
      businessName: 'Shree Ganesh Sweet Box Packaging',
      tagline: 'Premium Mithai, Kaju Katli & Rigid Gift Box Manufacturers',
      ownerName: 'Kunj Tiwari',
      phone: '+91 98290 12345',
      email: user.email || 'kunjtiwari2001@gmail.com',
      address: 'Plot No. 42, Paper & Box Industrial Estate',
      city: 'Jaipur',
      state: 'Rajasthan',
      gstin: '08AAFCG1234M1ZV',
      bankName: 'HDFC Bank Ltd',
      accountNo: '50200034982103',
      ifsc: 'HDFC0001234',
      upiId: 'shreeganeshboxes@okaxis',
      updatedAt: new Date().toISOString(),
    });

    // Materials
    const sampleMaterials: Material[] = [
      {
        id: 'mat_1',
        userId: uid,
        name: '350 GSM Cyber XL Food-Grade Duplex Board',
        nameHindi: '350 जीएसएम फूड-ग्रेड डुप्लेक्स बोर्ड',
        category: 'BOARD',
        unit: 'SHEET',
        currentStock: 4800,
        minStockAlert: 1000,
        avgRate: 14.5,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_2',
        userId: uid,
        name: '1.8mm Grey Kappa Rigid Board (Grade A)',
        nameHindi: '1.8 मिमी कप्पा रिजिड बोर्ड',
        category: 'BOARD',
        unit: 'SHEET',
        currentStock: 1200,
        minStockAlert: 300,
        avgRate: 38.0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_3',
        userId: uid,
        name: 'Golden Metallic Hot Stamping Foil Roll (120m)',
        nameHindi: 'गोल्डन हॉट स्टैम्पिंग फॉयल रोल',
        category: 'FOIL',
        unit: 'ROLL',
        currentStock: 18,
        minStockAlert: 5,
        avgRate: 480.0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_4',
        userId: uid,
        name: '15-Micron Gloss Thermal BOPP Lamination Film',
        nameHindi: 'थर्मल लैमिनेशन फिल्म रोल',
        category: 'FILM',
        unit: 'ROLL',
        currentStock: 12,
        minStockAlert: 3,
        avgRate: 1250.0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_5',
        userId: uid,
        name: 'Synthetic Cold Pasting Adhesive Glue (Dextrin)',
        nameHindi: 'पेस्टिंग गम / फेविकोल',
        category: 'GLUE',
        unit: 'KG',
        currentStock: 140,
        minStockAlert: 30,
        avgRate: 75.0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_6',
        userId: uid,
        name: 'Food-Grade Wax Butter Paper Liners (500 pcs/pkt)',
        nameHindi: 'बटर पेपर लाइनर्स',
        category: 'PAPER',
        unit: 'PACKET',
        currentStock: 45,
        minStockAlert: 10,
        avgRate: 120.0,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'mat_7',
        userId: uid,
        name: 'Golden 4-Cavity Moulded Sweet Tray',
        nameHindi: '4-कैविटी गोल्डन प्लास्टिक ट्रे',
        category: 'ACCESSORIES',
        unit: 'PCS',
        currentStock: 3500,
        minStockAlert: 800,
        avgRate: 3.2,
        createdAt: new Date().toISOString(),
      },
    ];

    sampleMaterials.forEach((m) => batch.set(doc(db, 'materials', m.id), m));

    // Products (Ready Boxes)
    const sampleProducts: Product[] = [
      {
        id: 'prod_1',
        userId: uid,
        name: 'Kaju Katli Diamond Embossed Box (500g)',
        nameHindi: 'काजू कतली डायमंड बॉक्स (500 ग्राम)',
        size: '500g',
        category: 'KAJU_KATLI',
        currentStock: 2400,
        minStockAlert: 500,
        salePrice: 18.0,
        estCost: 10.5,
        hsnCode: '48191010',
        bomId: 'bom_1',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'prod_2',
        userId: uid,
        name: 'Royal Mithai Box with Gold Window Lid (1kg)',
        nameHindi: 'रॉयल मिठाई विंडो डिब्बा (1 किग्रा)',
        size: '1kg',
        category: 'MITHAI_MIX',
        currentStock: 1850,
        minStockAlert: 400,
        salePrice: 28.5,
        estCost: 16.8,
        hsnCode: '48191010',
        bomId: 'bom_2',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'prod_3',
        userId: uid,
        name: 'Motichoor / Besan Ladoo Box Classic (500g)',
        nameHindi: 'मोतीचूर लड्डू बॉक्स (500 ग्राम)',
        size: '500g',
        category: 'LADOO',
        currentStock: 3200,
        minStockAlert: 600,
        salePrice: 15.0,
        estCost: 8.9,
        hsnCode: '48191010',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'prod_4',
        userId: uid,
        name: '4-Partition Dry Fruit & Mawa Luxury Box',
        nameHindi: '4-पार्टीशन ड्राई फ्रूट लग्जरी बॉक्स',
        size: '1kg',
        category: 'DRY_FRUIT',
        currentStock: 950,
        minStockAlert: 200,
        salePrice: 42.0,
        estCost: 26.0,
        hsnCode: '48191010',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'prod_5',
        userId: uid,
        name: 'Wedding Royal Hard Kappa Box with Magnet Flap',
        nameHindi: 'शादी स्पेशल मैग्नेट फ्लैप कप्पा बॉक्स',
        size: '1kg',
        category: 'WEDDING_GIFT',
        currentStock: 650,
        minStockAlert: 150,
        salePrice: 75.0,
        estCost: 46.0,
        hsnCode: '48191010',
        createdAt: new Date().toISOString(),
      },
    ];

    sampleProducts.forEach((p) => batch.set(doc(db, 'products', p.id), p));

    // BOMs (Recipes)
    const bom1: BOM = {
      id: 'bom_1',
      userId: uid,
      boxName: 'Kaju Katli Diamond Embossed Box (500g)',
      productId: 'prod_1',
      batchBaseQty: 1000,
      items: [
        {
          materialId: 'mat_1',
          materialName: '350 GSM Cyber XL Food-Grade Duplex Board',
          unit: 'SHEET',
          quantityNeeded: 220,
          unitCost: 14.5,
        },
        {
          materialId: 'mat_3',
          materialName: 'Golden Metallic Hot Stamping Foil Roll (120m)',
          unit: 'ROLL',
          quantityNeeded: 1.2,
          unitCost: 480,
        },
        {
          materialId: 'mat_4',
          materialName: '15-Micron Gloss Thermal BOPP Lamination Film',
          unit: 'ROLL',
          quantityNeeded: 0.6,
          unitCost: 1250,
        },
        {
          materialId: 'mat_5',
          materialName: 'Synthetic Cold Pasting Adhesive Glue (Dextrin)',
          unit: 'KG',
          quantityNeeded: 6.5,
          unitCost: 75,
        },
        {
          materialId: 'mat_6',
          materialName: 'Food-Grade Wax Butter Paper Liners (500 pcs/pkt)',
          unit: 'PACKET',
          quantityNeeded: 2,
          unitCost: 120,
        },
      ],
      labourCostPerUnit: 2.2,
      printingCostPerUnit: 1.8,
      estimatedCostPerUnit: 10.5,
      createdAt: new Date().toISOString(),
    };
    batch.set(doc(db, 'boms', 'bom_1'), bom1);

    const bom2: BOM = {
      id: 'bom_2',
      userId: uid,
      boxName: 'Royal Mithai Box with Gold Window Lid (1kg)',
      productId: 'prod_2',
      batchBaseQty: 1000,
      items: [
        {
          materialId: 'mat_1',
          materialName: '350 GSM Cyber XL Food-Grade Duplex Board',
          unit: 'SHEET',
          quantityNeeded: 380,
          unitCost: 14.5,
        },
        {
          materialId: 'mat_3',
          materialName: 'Golden Metallic Hot Stamping Foil Roll (120m)',
          unit: 'ROLL',
          quantityNeeded: 1.8,
          unitCost: 480,
        },
        {
          materialId: 'mat_5',
          materialName: 'Synthetic Cold Pasting Adhesive Glue (Dextrin)',
          unit: 'KG',
          quantityNeeded: 11,
          unitCost: 75,
        },
        {
          materialId: 'mat_7',
          materialName: 'Golden 4-Cavity Moulded Sweet Tray',
          unit: 'PCS',
          quantityNeeded: 1000,
          unitCost: 3.2,
        },
      ],
      labourCostPerUnit: 3.5,
      printingCostPerUnit: 2.5,
      estimatedCostPerUnit: 16.8,
      createdAt: new Date().toISOString(),
    };
    batch.set(doc(db, 'boms', 'bom_2'), bom2);

    // Customers
    const sampleCustomers: Customer[] = [
      {
        id: 'cust_1',
        userId: uid,
        name: 'Shree Krishna Mishthan Bhandar',
        shopName: 'Krishna Sweets & Namkeen',
        phone: '+91 94140 88219',
        city: 'Jaipur',
        address: 'Johari Bazaar, Near City Palace',
        gstin: '08ABCPK9921D1Z8',
        totalBilled: 142500,
        totalPaid: 125000,
        balanceDue: 17500,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'cust_2',
        userId: uid,
        name: 'Laxmi Mishtan Bhandar (LMB)',
        shopName: 'LMB Sweets & Restaurant',
        phone: '+91 98290 77112',
        city: 'Jaipur',
        address: 'Shop 100, MI Road',
        gstin: '08AABFL4412L1ZV',
        totalBilled: 285000,
        totalPaid: 260000,
        balanceDue: 25000,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'cust_3',
        userId: uid,
        name: 'Radhey Radhey Sweet House',
        shopName: 'Radhey Sweets & Caterers',
        phone: '+91 91660 33421',
        city: 'Kota',
        address: 'Main Market, Station Road',
        gstin: '',
        totalBilled: 68400,
        totalPaid: 68400,
        balanceDue: 0,
        createdAt: new Date().toISOString(),
      },
    ];
    sampleCustomers.forEach((c) => batch.set(doc(db, 'customers', c.id), c));

    // Workers
    const sampleWorkers: Worker[] = [
      {
        id: 'work_1',
        userId: uid,
        name: 'Rameshwar Lal Sharma',
        role: 'DIE_CUTTER',
        phone: '+91 98281 99102',
        wageType: 'DAILY',
        rate: 750,
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'work_2',
        userId: uid,
        name: 'Suresh Kumar Karigar',
        role: 'PASTING_MASTER',
        phone: '+91 89490 22314',
        wageType: 'PIECE_RATE',
        rate: 65, // per 1000 boxes
        active: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'work_3',
        userId: uid,
        name: 'Mahesh Bunkar',
        role: 'BOX_FOLDER',
        phone: '+91 96102 55431',
        wageType: 'DAILY',
        rate: 550,
        active: true,
        createdAt: new Date().toISOString(),
      },
    ];
    sampleWorkers.forEach((w) => batch.set(doc(db, 'workers', w.id), w));

    // Sample Purchase
    const purchaseId = 'pur_demo_1';
    batch.set(doc(db, 'purchases', purchaseId), {
      id: purchaseId,
      userId: uid,
      billNo: 'INV/2026/892',
      date: today,
      vendorName: 'Rajasthan Paper Mills & Board Suppliers',
      materialId: 'mat_1',
      materialName: '350 GSM Cyber XL Food-Grade Duplex Board',
      quantity: 2000,
      unit: 'SHEET',
      rate: 14.5,
      taxPercent: 12,
      totalAmount: 32480,
      paymentStatus: 'PAID',
      paymentMode: 'BANK_TRANSFER',
      notes: 'Delivered in tempo, moisture proof packed',
      createdAt: new Date().toISOString(),
    });

    // Sample Production Batch
    const batchDemoId = 'prod_batch_1';
    batch.set(doc(db, 'production_batches', batchDemoId), {
      id: batchDemoId,
      userId: uid,
      batchNumber: 'BATCH-2026-081',
      date: today,
      productId: 'prod_1',
      productName: 'Kaju Katli Diamond Embossed Box (500g)',
      quantityProduced: 1000,
      bomId: 'bom_1',
      karigarName: 'Rameshwar Lal Sharma',
      totalLabourCost: 2200,
      totalMaterialCost: 8300,
      unitCost: 10.5,
      notes: 'Clean die cutting with sharp diamond crease',
      createdAt: new Date().toISOString(),
    });

    // Sample Sale
    const saleId = 'sale_demo_1';
    batch.set(doc(db, 'sales', saleId), {
      id: saleId,
      userId: uid,
      invoiceNo: 'SBM/2026/044',
      date: today,
      customerId: 'cust_1',
      customerName: 'Shree Krishna Mishthan Bhandar',
      customerPhone: '+91 94140 88219',
      items: [
        {
          productId: 'prod_1',
          productName: 'Kaju Katli Diamond Embossed Box (500g)',
          quantity: 1500,
          rate: 18.0,
          total: 27000,
        },
        {
          productId: 'prod_2',
          productName: 'Royal Mithai Box with Gold Window Lid (1kg)',
          quantity: 600,
          rate: 28.5,
          total: 17100,
        },
      ],
      subtotal: 44100,
      discount: 1100,
      taxAmount: 2150,
      totalAmount: 45150,
      amountPaid: 35000,
      balanceDue: 10150,
      paymentMode: 'UPI',
      paymentStatus: 'PARTIAL',
      notes: 'Festival dispatch - balance to be paid on delivery',
      createdAt: new Date().toISOString(),
    });

    // Sample Expenses
    const exp1 = 'exp_1';
    batch.set(doc(db, 'expenses', exp1), {
      id: exp1,
      userId: uid,
      date: today,
      category: 'ELECTRICITY',
      title: 'Die-punch machine power consumption',
      amount: 1450,
      paymentMode: 'UPI',
      paidTo: 'JVVNL Electricity Board',
      notes: 'Daily factory power unit cost',
      createdAt: new Date().toISOString(),
    });

    const exp2 = 'exp_2';
    batch.set(doc(db, 'expenses', exp2), {
      id: exp2,
      userId: uid,
      date: today,
      category: 'TEA_SNACKS',
      title: 'Morning & evening tea for 6 workers',
      amount: 240,
      paymentMode: 'CASH',
      paidTo: 'Shankar Tea Stall',
      notes: 'Daily staff refreshment',
      createdAt: new Date().toISOString(),
    });

    await batch.commit();
  };

  // ===================== KARNI PRODUCTIONS COMPREHENSIVE AUTO-SETUP =====================
  // Disabled: it re-created starter materials and stock on every load, duplicating data.
  const ensureKarniProductionSetup = async () => {
    return;
    const uid = user.uid;

    const batch = writeBatch(db);
    let batchCount = 0;

    // 1. Business Profile: Karni Productions
    const profileId = businessProfile?.id || 'profile_karni';
    if (!businessProfile || businessProfile.businessName !== 'Karni Productions') {
      batch.set(doc(db, 'business_profile', profileId), {
        id: profileId,
        userId: uid,
        businessName: 'Karni Productions',
        tagline: 'The Art of Perfect Packaging • मिठाई डिब्बा निर्माता',
        ownerName: 'करणी प्रोडक्शंस',
        phone: '8955969219',
        email: user.email || 'kunjtiwari2001@gmail.com',
        address: 'शाम मंदिर के अगले वाली गली, नियर कुच्चीपला विष्णुजी मंदिर, वार्ड नंबर 17, छेताखेरी, तालछापर',
        city: 'तालछापर',
        state: 'Rajasthan',
        gstin: businessProfile?.gstin || '',
        bankName: businessProfile?.bankName || 'State Bank of India',
        accountNo: businessProfile?.accountNo || '',
        ifsc: businessProfile?.ifsc || '',
        upiId: businessProfile?.upiId || '8955969219@upi',
        logoUrl: '/assets/aistudio/Karni_Sweets_Box_Production_Logo_d8c55bd2.png',
        defaultPattiRatePerKg: 75,
        updatedAt: new Date().toISOString(),
      });
      batchCount++;
    }

    // 2. Initial Supplier: मयंक बाकोलिया, सुजानगढ़
    const mayankSuppId = 'supp_mayank_bakoliya';
    const existingMayank = suppliers.find(
      (s) => s.id === mayankSuppId || s.name.includes('मयंक') || s.name.includes('बाकोलिया')
    );
    if (!existingMayank) {
      batch.set(doc(db, 'suppliers', mayankSuppId), {
        id: mayankSuppId,
        userId: uid,
        name: 'मयंक बाकोलिया',
        location: 'सुजानगढ़',
        phone: '',
        totalPurchased: 16480,
        totalPaid: 0,
        balanceDue: 16480,
        notes: 'Initial Material Supplier / प्राथमिक सप्लायर (सुजानगढ़)',
        createdAt: new Date().toISOString(),
      });
      batchCount++;
    }

    // 3. 9 Official Karni Customers
    const initialCustomers = [
      { name: 'श्री चंद जी चाडवास', phone: '9929799479', city: 'चाडवास' },
      { name: 'श्री बालाजी मिष्ठान भंडार छापर', phone: '9216493917', city: 'छापर' },
      { name: 'भेरा राम जी जेतासर', phone: '9057715402', city: 'जेतासर' },
      { name: 'राम प्रताप जी', phone: '9785039901', city: '' },
      { name: 'सुभाष स्वीट', phone: '9414947154', city: '' },
      { name: 'नानू जी दर्जी', phone: '8107971380', city: '' },
      { name: 'भेगराज जी, आबसर', phone: '9983537286', city: 'आबसर' },
      { name: 'आनंद पारीक', phone: '8890264698', city: '' },
      { name: 'नितेश सुथार', phone: '6367577351', city: '' },
    ];

    for (const c of initialCustomers) {
      const exists = customers.find(
        (existing) =>
          existing.phone.replace(/\D/g, '') === c.phone ||
          existing.name.toLowerCase().trim() === c.name.toLowerCase().trim()
      );
      if (!exists) {
        const custId = `cust_${c.phone}`;
        batch.set(doc(db, 'customers', custId), {
          id: custId,
          userId: uid,
          name: c.name,
          phone: c.phone,
          city: c.city,
          totalBilled: 0,
          totalPaid: 0,
          balanceDue: 0,
          createdAt: new Date().toISOString(),
        });
        batchCount++;
      }
    }

    const currentMats = [...materials];
    const pattiMap: Record<string, string> = {};
    const foldingMap: Record<string, string> = {};
    const bottomMap: Record<string, string> = {};

    // 4. Raw Material Setup: Bottoms (Preserve existing 2 KG Box Bottom with 300 Pcs!)
    const bottomConfigs = [
      { name: '2 KG Box Bottom', nameHindi: '2 किलो पेंदा (बॉटम)', avgRate: 3.75 },
      { name: '1 KG Box Bottom', nameHindi: '1 किलो पेंदा (बॉटम)', avgRate: 2.50 },
      { name: '1/2 KG Box Bottom', nameHindi: '1/2 किलो पेंदा (बॉटम)', avgRate: 1.50 },
      { name: '1/4 KG Box Bottom', nameHindi: '1/4 किलो पेंदा (बॉटम)', avgRate: 1.15 },
    ];

    for (const b of bottomConfigs) {
      const existing = currentMats.find((m) =>
        m.name.toLowerCase().includes(b.name.toLowerCase())
      );
      if (existing) {
        bottomMap[b.name] = existing.id;
      } else {
        const id = createId();
        const newBottom: Material = {
          id,
          userId: uid,
          name: b.name,
          nameHindi: b.nameHindi,
          category: 'BOTTOM',
          unit: 'PCS',
          currentStock: 0,
          minStockAlert: 300,
          avgRate: b.avgRate,
          materialRole: 'BOTTOM',
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'materials', id), newBottom);
        bottomMap[b.name] = id;
        currentMats.push(newBottom);
        batchCount++;
      }
    }

    // 5. Raw Material Setup: Folding (1 KG Folding is COMMON for 2 KG and 1 KG Sweet Boxes)
    const foldingConfigs = [
      { name: '1 KG Folding', nameHindi: '1 किलो इनर फोल्डिंग (2KG व 1KG कॉमन)', role: 'FOLDING', avgRate: 2.00 },
      { name: '1/2 KG Folding', nameHindi: '1/2 किलो इनर फोल्डिंग', role: 'FOLDING', avgRate: 1.60 },
      { name: '1/4 KG Pin Folding', nameHindi: '1/4 किलो पिन फोल्डिंग', role: 'FOLDING', avgRate: 0.90 },
    ];

    for (const f of foldingConfigs) {
      const existing = currentMats.find(
        (m) =>
          m.name.toLowerCase().includes(f.name.toLowerCase()) &&
          (m.category === 'FOLDING' || m.materialRole === 'FOLDING')
      );
      if (existing) {
        foldingMap[f.name] = existing.id;
      } else {
        const id = createId();
        const newFolding: Material = {
          id,
          userId: uid,
          name: f.name,
          nameHindi: f.nameHindi,
          category: 'FOLDING',
          unit: 'PCS',
          currentStock: 0,
          minStockAlert: 400,
          avgRate: f.avgRate,
          materialRole: 'FOLDING',
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'materials', id), newFolding);
        foldingMap[f.name] = id;
        currentMats.push(newFolding);
        batchCount++;
      }
    }

    // 6. Raw Material Setup: General / Unallocated Patti & 4 Standard Patti Categories
    const pattiConfigs = [
      { key: 'UNALLOCATED_PATTI', name: 'General / Unallocated Patti', nameHindi: 'सामान्य / अनावंटित पट्टी', ratePerKg: 75, isUnallocated: true },
      { key: '2_KG_PATTI', name: '2 KG Patti', nameHindi: '2 किलो पट्टी', ratePerKg: 75 },
      { key: '1_KG_PATTI', name: '1 KG Patti', nameHindi: '1 किलो पट्टी', ratePerKg: 75 },
      { key: 'HALF_KG_PATTI', name: '1/2 KG Patti', nameHindi: '1/2 किलो पट्टी', ratePerKg: 75 },
      { key: 'QUARTER_KG_PATTI', name: '1/4 KG Patti', nameHindi: '1/4 किलो पट्टी', ratePerKg: 75 },
    ];

    for (const cfg of pattiConfigs) {
      const existing = currentMats.find(
        (m) =>
          m.pattiCategory === cfg.key ||
          m.name.toLowerCase().replace(/\s+/g, '') === cfg.name.toLowerCase().replace(/\s+/g, '') ||
          (cfg.isUnallocated && (m.isUnallocatedPatti || m.name.toLowerCase().includes('unallocated')))
      );

      if (existing) {
        pattiMap[cfg.key] = existing.id;
        const updateObj: Record<string, any> = {
          isPatti: true,
          pattiCategory: cfg.key,
          unit: 'KG',
          ratePerKg: cfg.ratePerKg,
          materialRole: 'PATTI',
          isUnallocatedPatti: cfg.isUnallocated || false,
        };
        // Clean up any dummy invented yields
        if ([1000, 250, 400, 500].includes(existing.piecesPerKg || 0)) {
          updateObj.piecesPerKg = null;
          updateObj.ratePerPiece = null;
        }
        batch.update(doc(db, 'materials', existing.id), updateObj);
        batchCount++;
      } else {
        const id = createId();
        const newPatti: Material = {
          id,
          userId: uid,
          name: cfg.name,
          nameHindi: cfg.nameHindi,
          category: 'PATTI',
          unit: 'KG',
          currentStock: 0,
          minStockAlert: 10,
          avgRate: cfg.ratePerKg,
          isPatti: true,
          pattiCategory: cfg.key,
          ratePerKg: cfg.ratePerKg,
          materialRole: 'PATTI',
          isUnallocatedPatti: cfg.isUnallocated || false,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'materials', id), newPatti);
        pattiMap[cfg.key] = id;
        currentMats.push(newPatti);
        batchCount++;
      }
    }

    // 7. Standard Products & BOM Recipes (Labour: 2KG=₹1, 1KG=₹1, 1/2KG=₹1, 1/4KG=₹0.40)
    const standardProducts = [
      {
        name: '2 KG Sweet Box',
        nameHindi: '2 किलो मिठाई डिब्बा',
        size: '2 KG',
        productCode: 'SB-2KG',
        bottomName: '2 KG Box Bottom',
        foldingName: '1 KG Folding', // Common for 1 KG & 2 KG
        pattiKey: '2_KG_PATTI',
        salePrice: 32,
        labourCost: 1.00,
        estCost: 7.75, // Bottom 3.75 + Folding 2.00 + Patti 1.00 + Labour 1.00
      },
      {
        name: '1 KG Sweet Box',
        nameHindi: '1 किलो मिठाई डिब्बा',
        size: '1 KG',
        productCode: 'SB-1KG',
        bottomName: '1 KG Box Bottom',
        foldingName: '1 KG Folding', // Common for 1 KG & 2 KG
        pattiKey: '1_KG_PATTI',
        salePrice: 24,
        labourCost: 1.00,
        estCost: 6.00, // Bottom 2.50 + Folding 2.00 + Patti 0.50 + Labour 1.00
      },
      {
        name: '1/2 KG Sweet Box',
        nameHindi: '1/2 किलो मिठाई डिब्बा',
        size: '1/2 KG',
        productCode: 'SB-HALF',
        bottomName: '1/2 KG Box Bottom',
        foldingName: '1/2 KG Folding',
        pattiKey: 'HALF_KG_PATTI',
        salePrice: 18,
        labourCost: 1.00,
        estCost: 4.40, // Bottom 1.50 + Folding 1.60 + Patti 0.30 + Labour 1.00
      },
      {
        name: '1/4 KG Sweet Box',
        nameHindi: '1/4 किलो मिठाई डिब्बा',
        size: '1/4 KG',
        productCode: 'SB-QTR',
        bottomName: '1/4 KG Box Bottom',
        foldingName: '1/4 KG Pin Folding',
        pattiKey: 'QUARTER_KG_PATTI',
        salePrice: 14,
        labourCost: 0.40, // ₹0.40 for 1/4 KG!
        estCost: 2.65, // Bottom 1.15 + Folding 0.90 + Patti 0.20 + Labour 0.40
      },
    ];

    for (const sp of standardProducts) {
      const existing = products.find(
        (p) =>
          p.name.toLowerCase().replace(/\s+/g, '') === sp.name.toLowerCase().replace(/\s+/g, '') ||
          p.productCode === sp.productCode
      );

      const bottomMatId = bottomMap[sp.bottomName];
      const foldingMatId = foldingMap[sp.foldingName];
      const pattiMatId = pattiMap[sp.pattiKey];

      if (!existing) {
        const prodId = createId();
        const bomId = createId();

        const bomItems: BOMItem[] = [
          {
            materialId: bottomMatId,
            materialName: sp.bottomName,
            unit: 'PCS',
            quantityNeeded: 1,
            unitCost: 3.5,
            role: 'BOTTOM',
          },
          {
            materialId: foldingMatId,
            materialName: sp.foldingName,
            unit: 'PCS',
            quantityNeeded: 1,
            unitCost: 2.0,
            role: 'FOLDING',
          },
          {
            materialId: pattiMatId,
            materialName: sp.pattiKey.replace(/_/g, ' '),
            unit: 'PCS',
            quantityNeeded: 1,
            unitCost: 0.5,
            role: 'PATTI',
          },
        ];

        const newBOM: BOM = {
          id: bomId,
          userId: uid,
          boxName: sp.name,
          productId: prodId,
          batchBaseQty: 1,
          items: bomItems,
          labourCostPerUnit: sp.labourCost,
          printingCostPerUnit: 0.5,
          estimatedCostPerUnit: sp.estCost,
          bottomItem: { materialId: bottomMatId, materialName: sp.bottomName, quantity: 1 },
          foldingItem: { materialId: foldingMatId, materialName: sp.foldingName, quantity: 1 },
          pattiItem: { materialId: pattiMatId, materialName: sp.pattiKey.replace(/_/g, ' '), quantity: 1 },
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'boms', bomId), newBOM);

        const newProd: Product = {
          id: prodId,
          userId: uid,
          name: sp.name,
          nameHindi: sp.nameHindi,
          size: sp.size,
          category: 'SWEET_BOX',
          productCode: sp.productCode,
          sellingUnit: 'PCS',
          isActive: true,
          currentStock: 0,
          minStockAlert: 200,
          salePrice: sp.salePrice,
          estCost: sp.estCost,
          bomId,
          bottomMaterialId: bottomMatId,
          bottomQty: 1,
          foldingMaterialId: foldingMatId,
          foldingQty: 1,
          pattiMaterialId: pattiMatId,
          pattiQty: 1,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'products', prodId), newProd);
        batchCount++;
      } else {
        // Ensure BOM has the exact labourCostPerUnit: 1.00 for 2KG/1KG/half, 0.40 for 1/4KG
        const linkedBom = boms.find((b) => b.productId === existing.id || b.id === existing.bomId);
        if (linkedBom && linkedBom.labourCostPerUnit !== sp.labourCost) {
          batch.update(doc(db, 'boms', linkedBom.id), {
            labourCostPerUnit: sp.labourCost,
            estimatedCostPerUnit: sp.estCost,
            updatedAt: new Date().toISOString(),
          });
          batchCount++;
        }
      }
    }

    // 8. Historical Purchase Entry (11-10-2026 - मयंक बाकोलिया, सुजानगढ़ = Exactly ₹16,480)
    // Guarded strictly by doc ID and billNo so it runs ONLY ONCE and is completely idempotent
    const histPurchaseId = 'pur_hist_20261011';
    const existingHist = purchases.find(
      (p) => p.id === histPurchaseId || p.billNo === 'PUR-HIST-20261011'
    );

    const bottom1KgId = bottomMap['1 KG Box Bottom'] || currentMats.find(m => m.name.includes('1 KG') && (m.category === 'BOTTOM' || m.materialRole === 'BOTTOM'))?.id || '';
    const bottomHalfKgId = bottomMap['1/2 KG Box Bottom'] || currentMats.find(m => (m.name.includes('1/2') || m.name.includes('Half')) && (m.category === 'BOTTOM' || m.materialRole === 'BOTTOM'))?.id || '';
    const bottom2KgId = bottomMap['2 KG Box Bottom'] || currentMats.find(m => m.name.includes('2 KG') && (m.category === 'BOTTOM' || m.materialRole === 'BOTTOM'))?.id || '';
    const bottomQuarterKgId = bottomMap['1/4 KG Box Bottom'] || currentMats.find(m => (m.name.includes('1/4') || m.name.includes('Quarter')) && (m.category === 'BOTTOM' || m.materialRole === 'BOTTOM'))?.id || '';
    const folding1KgId = foldingMap['1 KG Folding'] || currentMats.find(m => m.name.includes('1 KG') && (m.category === 'FOLDING' || m.materialRole === 'FOLDING'))?.id || '';
    const foldingHalfKgId = foldingMap['1/2 KG Folding'] || currentMats.find(m => (m.name.includes('1/2') || m.name.includes('Half')) && (m.category === 'FOLDING' || m.materialRole === 'FOLDING'))?.id || '';
    const foldingQuarterKgId = foldingMap['1/4 KG Pin Folding'] || currentMats.find(m => (m.name.includes('1/4') || m.name.includes('Pin')) && (m.category === 'FOLDING' || m.materialRole === 'FOLDING'))?.id || '';
    const generalPattiId = pattiMap['UNALLOCATED_PATTI'] || currentMats.find(m => m.isUnallocatedPatti || m.name.toLowerCase().includes('unallocated'))?.id || '';

    const purchaseItems: PurchaseItem[] = [
      {
        materialId: bottom1KgId,
        materialName: '1 KG Bottom',
        quantity: 1500,
        unit: 'PCS',
        rate: 2.50,
        amount: 3750,
      },
      {
        materialId: bottomHalfKgId,
        materialName: '1/2 KG Bottom',
        quantity: 1500,
        unit: 'PCS',
        rate: 1.50,
        amount: 2250,
      },
      {
        materialId: bottom2KgId,
        materialName: '2 KG Bottom',
        quantity: 200,
        unit: 'PCS',
        rate: 3.75,
        amount: 750,
      },
      {
        materialId: bottomQuarterKgId,
        materialName: '1/4 KG Bottom',
        quantity: 600,
        unit: 'PCS',
        rate: 1.15,
        amount: 690,
      },
      {
        materialId: folding1KgId,
        materialName: '1 KG Folding (Common)',
        quantity: 1800,
        unit: 'PCS',
        rate: 2.00,
        amount: 3600,
      },
      {
        materialId: foldingHalfKgId,
        materialName: '1/2 KG Folding',
        quantity: 1600,
        unit: 'PCS',
        rate: 1.60,
        amount: 2560,
      },
      {
        materialId: foldingQuarterKgId,
        materialName: '1/4 KG Pin Folding',
        quantity: 500,
        unit: 'PCS',
        rate: 0.90,
        amount: 450,
      },
      {
        materialId: generalPattiId,
        materialName: 'General / Unallocated Patti',
        quantity: 32.400,
        unit: 'KG',
        rate: 75.00,
        amount: 2430,
        isPatti: true,
        isUnallocatedPatti: true,
      },
    ];

    if (existingHist) {
      // If purchase document was saved previously without items array or quantity, update it cleanly
      if (!existingHist.items || existingHist.items.length === 0 || !existingHist.quantity) {
        batch.update(doc(db, 'purchases', existingHist.id), {
          items: purchaseItems,
          materialName: '8 Items (Bottoms, Foldings, Patti)',
          quantity: 7700,
          subtotal: 16480,
          totalAmount: 16480,
          vendorName: existingHist.vendorName || 'मयंक बाकोलिया, सुजानगढ़',
          supplierId: existingHist.supplierId || mayankSuppId,
          billNo: existingHist.billNo || 'PUR-HIST-20261011',
          paymentStatus: existingHist.paymentStatus || 'CREDIT',
          paymentMode: existingHist.paymentMode || 'CREDIT',
          balanceDue: existingHist.balanceDue !== undefined ? existingHist.balanceDue : 16480,
          notes: existingHist.notes || 'First Material Purchase Bill / प्रथम खरीद बिल (11 अक्टूबर 2026) - मयंक बाकोलिया, सुजानगढ़ (कुल ₹16,480)',
          updatedAt: new Date().toISOString(),
        });
        batchCount++;
      }
    } else {
      // Historical purchase doc
      const histPurchase: Purchase = {
        id: histPurchaseId,
        userId: uid,
        billNo: 'PUR-HIST-20261011',
        date: '2026-10-11',
        vendorName: 'मयंक बाकोलिया, सुजानगढ़',
        supplierId: mayankSuppId,
        materialName: '8 Items (Bottoms, Foldings, Patti)',
        quantity: 7700,
        taxPercent: 0,
        subtotal: 16480,
        totalAmount: 16480,
        amountPaid: 0,
        balanceDue: 16480,
        paymentStatus: 'CREDIT',
        paymentMode: 'CREDIT',
        notes: 'First Material Purchase Bill / प्रथम खरीद बिल (11 अक्टूबर 2026) - मयंक बाकोलिया, सुजानगढ़ (कुल ₹16,480)',
        items: purchaseItems,
        createdAt: new Date('2026-10-11T10:00:00Z').toISOString(),
      };
      batch.set(doc(db, 'purchases', histPurchaseId), histPurchase);

      // Increment stocks and log ledgers
      for (const item of purchaseItems) {
        if (!item.materialId) continue;
        const mat = currentMats.find((m) => m.id === item.materialId);
        const existingStock = mat ? (mat.currentStock || 0) : 0;
        const newStock = item.unit === 'KG'
          ? Math.round((existingStock + item.quantity) * 1000) / 1000
          : existingStock + item.quantity;

        batch.update(doc(db, 'materials', item.materialId), {
          currentStock: increment(item.quantity),
          avgRate: item.rate,
          updatedAt: new Date().toISOString(),
        });

        const ledgerId = `ledger_hist_${item.materialId}`;
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: uid,
          itemType: 'MATERIAL',
          itemId: item.materialId,
          itemName: item.materialName,
          date: '2026-10-11',
          type: 'IN',
          quantity: item.quantity,
          unit: item.unit,
          balanceAfter: newStock,
          referenceNo: 'PUR-HIST-20261011',
          notes: `Historical Purchase from मयंक बाकोलिया, सुजानगढ़ @ ₹${item.rate}/${item.unit}`,
          createdAt: new Date('2026-10-11T10:00:00Z').toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }
      batchCount++;
    }

    if (batchCount > 0) {
      await batch.commit();
    }
  };

  const ensureStandardPattiAndBoxComponents = ensureKarniProductionSetup;

  // Auto-verify standard setup once user data finishes initial load
  const hasEnsuredRef = React.useRef(false);
  useEffect(() => {
    if (!loading && user && !hasEnsuredRef.current) {
      hasEnsuredRef.current = true;
    }
  }, [loading, user]);


  // ===================== CALCULATED STATS =====================
  const stats = useMemo(() => {
    const today = getTodayDate();

    // Raw Material value
    const totalMaterialStockValue = materials.reduce(
      (acc, m) => acc + (m.currentStock || 0) * (m.avgRate || 0),
      0
    );

    // Ready Box count & value
    const totalReadyBoxCount = products.reduce((acc, p) => acc + (p.currentStock || 0), 0);
    const totalReadyBoxValue = products.reduce(
      (acc, p) => acc + (p.currentStock || 0) * (p.estCost || p.salePrice * 0.6),
      0
    );

    // Today's production pieces
    const todayProductionCount = productionBatches
      .filter((b) => b.date === today)
      .reduce((acc, b) => acc + (b.quantityProduced || 0), 0);

    // Today's sales amount
    const todaySalesAmount = sales
      .filter((s) => s.date === today)
      .reduce((acc, s) => acc + (s.totalAmount || 0), 0);

    // Today's expenses
    const todayExpensesAmount = expenses
      .filter((e) => e.date === today)
      .reduce((acc, e) => acc + (e.amount || 0), 0);

    // Monthly revenue
    const currentMonth = today.substring(0, 7);
    const monthlyRevenue = sales
      .filter((s) => s.date && s.date.startsWith(currentMonth))
      .reduce((acc, s) => acc + (s.totalAmount || 0), 0);

    // Total purchases
    const totalPurchasesAmount = purchases.reduce((acc, p) => acc + (p.totalAmount || 0), 0);

    // Outstanding customer receivables
    const totalOutstandingDues = customers.reduce((acc, c) => acc + (c.balanceDue || 0), 0);

    // Material supplier payables (from suppliers ledger or credit purchases)
    const totalPayables = suppliers.length > 0
      ? suppliers.reduce((acc, s) => acc + (s.balanceDue || 0), 0)
      : purchases
          .filter((p) => p.paymentStatus === 'CREDIT' || p.paymentStatus === 'PARTIAL')
          .reduce(
            (acc, p) =>
              acc +
              (p.balanceDue !== undefined
                ? p.balanceDue
                : p.totalAmount * (p.paymentStatus === 'CREDIT' ? 1 : 0.5)),
            0
          );

    // Low stock alerts
    const lowStockMaterialsCount = materials.filter(
      (m) => m.currentStock <= (m.minStockAlert || 0)
    ).length;

    const lowStockBoxesCount = products.filter(
      (p) => p.currentStock <= (p.minStockAlert || 0)
    ).length;

    // Total Purchase Discounts Received
    const totalPurchaseDiscountsReceived = purchases.reduce(
      (acc, p) => acc + (p.totalDiscount || 0) + (p.settlementDiscountTotal || 0),
      0
    ) + suppliers.reduce((acc, s) => acc + (s.totalDiscountsReceived || 0), 0);

    // Total Sales Discounts Allowed
    const totalSalesDiscountsAllowed = sales.reduce(
      (acc, s) => acc + (s.totalDiscount !== undefined ? s.totalDiscount : (s.discount || 0)) + (s.settlementDiscountTotal || 0),
      0
    ) + customers.reduce((acc, c) => acc + (c.totalDiscountsAllowed || 0), 0);

    // Cash and Bank flows
    let cashIn = 0;
    let bankIn = 0;
    sales.forEach((s) => {
      if (s.payments && s.payments.length > 0) {
        s.payments.forEach((p) => {
          if (p.paymentMode === 'CASH') cashIn += p.amount;
          else bankIn += p.amount;
        });
      } else if (s.amountPaid > 0) {
        if (s.paymentMode === 'CASH') cashIn += s.amountPaid;
        else bankIn += s.amountPaid;
      }
    });

    let cashOut = 0;
    let bankOut = 0;
    purchases.forEach((p) => {
      if (p.payments && p.payments.length > 0) {
        p.payments.forEach((pay) => {
          if (pay.paymentMode === 'CASH') cashOut += pay.amount;
          else bankOut += pay.amount;
        });
      } else if (p.amountPaid > 0) {
        if (p.paymentMode === 'CASH') cashOut += p.amountPaid;
        else bankOut += p.amountPaid;
      }
    });

    expenses.forEach((e) => {
      if (e.paymentMode === 'CASH') cashOut += e.amount;
      else bankOut += e.amount;
    });

    wages.forEach((w) => {
      // Default to cash wages if not specified
      cashOut += w.amount;
    });

    const cashInHand = Math.max(0, cashIn - cashOut);
    const bankBalance = bankIn - bankOut;

    return {
      totalMaterialStockValue,
      totalReadyBoxCount,
      totalReadyBoxValue,
      todayProductionCount,
      todaySalesAmount,
      todayExpensesAmount,
      monthlyRevenue,
      totalPurchasesAmount,
      totalOutstandingDues,
      totalPayables,
      lowStockMaterialsCount,
      lowStockBoxesCount,
      totalPurchaseDiscountsReceived,
      totalSalesDiscountsAllowed,
      cashInHand,
      bankBalance,
    };
  }, [materials, products, productionBatches, sales, expenses, purchases, customers, suppliers, wages]);

  return (
    <DataContext.Provider
      value={{
        materials,
        purchases,
        products,
        boms,
        productionBatches,
        sales,
        customers,
        customerPayments,
        suppliers,
        supplierPayments,
        workers,
        wages,
        expenses,
        stockLedger,
        businessProfile,
        loading,
        cashInHand: stats.cashInHand,
        bankBalance: stats.bankBalance,
        totalPurchaseDiscountsReceived: stats.totalPurchaseDiscountsReceived,
        totalSalesDiscountsAllowed: stats.totalSalesDiscountsAllowed,

        addMaterial,
        updateMaterial,
        deleteMaterial,

        addPurchase,
        updatePurchase,
        deletePurchase,
        recordMultiItemPurchase,

        addSupplier,
        updateSupplier,
        deleteSupplier,
        recordSupplierPayment,
        editSupplierPayment,
        reverseSupplierPayment,
        deleteSupplierPayment,
        cleanupSupplierPaymentsAndReconcile,

        allocateGeneralPatti,
        recordOpeningStock,

        addProduct,
        updateProduct,
        deleteProduct,
        adjustProductStock,

        addBOM,
        updateBOM,
        deleteBOM,

        recordProductionBatch,
        recordSale,

        addCustomer,
        updateCustomer,
        deleteCustomer,
        recordCustomerPayment,

        addWorker,
        updateWorker,
        recordWage,

        addExpense,
        deleteExpense,

        updateBusinessProfile,
        seedInitialData,

        updatePattiConversion,
        updateDefaultPattiRate,
        ensureStandardPattiAndBoxComponents,
        ensureKarniProductionSetup,

        stats,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
