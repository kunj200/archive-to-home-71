// @ts-nocheck -- imported as-is from the original project (written for a looser TypeScript config)
import React, { createContext, useContext, useEffect, useState, useMemo, useRef } from 'react';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  writeBatch,
  increment,
  refreshCollections,
  isSaveConfirmationError,
} from '../lib/docstore';
import { db, handleFirestoreError, OperationType } from '../lib/docstore';
import { fingerprintSaveRequest } from '../utils/saveRequest';
import { planSupplierPaymentDelete, planSupplierPaymentEdit } from '../utils/supplierPaymentEdit';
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
import { saveProductionTransaction } from '../utils/productionTransaction';
import { productionLines } from '../utils/multiProduction';
import { calculateMaterialStockValue, calculatePurchaseCostState } from '../utils/inventoryCalculations';
import { createMaterialWastagePlan, type MaterialWastageInput } from '../utils/materialWastage';
import { automaticProductSourcing, fixedManufacturingLabourRate, isReadyMadeProduct, isReadyMadeProductName } from '../utils/productSourcing';
import { calculateProductionLabour } from '../utils/productionLabour';
import { calculateReadyMadePurchaseStock } from '../utils/readyMadePurchase';
import { assertPurchasePaymentAmountUnchanged, planPurchaseStockChange, purchaseItems, purchaseQuantityInStockUnits, purchaseRateInStockUnits } from '../utils/purchaseStock';
import { assertNewLabourWorkerEligible } from '../utils/productionWorkers';
import { planCustomerReceipt } from '../utils/customerReceipts';
import { buildFinancialTransactions, cashBankBalances } from '../utils/financialTransactions';
import { planCustomerLedgerMutation, type LedgerTarget, type LedgerEditValues } from '../utils/customerLedgerTransactions';
import { hasSaleStockChanges, planSaleEdit } from '../utils/saleEdit';
import {
  findProductionBoxLedger,
  findProductionMaterialLedger,
  originalProductionConsumption,
  planConsumptionEdit,
  planFinishedStockEdit,
  toStockUnits,
} from '../utils/productionEdit';
import {
  moveMasterItemBetweenCollections,
  type MasterItemEditValues,
  type MasterItemType,
} from '../utils/masterItemConversion';

interface DataContextType {
  materials: Material[];
  /** Raw materials plus ready boxes used as components; selection lists still use materials/products. */
  inventoryItems: Material[];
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
  recordMaterialWastage: (data: MaterialWastageInput) => Promise<string>;

  // Purchase Actions
  addPurchase: (data: Omit<Purchase, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updatePurchase: (id: string, data: Partial<Purchase>) => Promise<void>;
  updatePurchaseBill: (id: string, data: Partial<Purchase>) => Promise<void>;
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
      purchaseId?: string | null;
      preserveExistingAllocations?: boolean;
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
  convertMasterItemType: (id: string, targetType: MasterItemType, data: MasterItemEditValues) => Promise<void>;
  adjustProductStock: (id: string, newStock: number, reason: string) => Promise<void>;

  // BOM Actions
  addBOM: (data: Omit<BOM, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateBOM: (id: string, data: Partial<BOM>) => Promise<void>;
  deleteBOM: (id: string) => Promise<void>;
  saveProductWithBOM: (
    productData: Omit<Product, 'id' | 'userId' | 'createdAt'>,
    bomData: Omit<BOM, 'id' | 'userId' | 'createdAt'> | null,
    options: { productId?: string; bomId?: string; requestId: string },
  ) => Promise<string>;

  // Production Actions
  recordProductionBatch: (
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & {
      allowNegativeStock?: boolean;
    }
  ) => Promise<string>;
  updateProductionBatch: (
    id: string,
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & { allowNegativeStock?: boolean }
  ) => Promise<void>;
  deleteProductionBatch: (id: string) => Promise<void>;

  // Sales Actions
  recordSale: (data: Omit<Sale, 'id' | 'userId' | 'createdAt'>, requestId?: string) => Promise<string>;
  updateSale: (id: string, data: Partial<Sale>, reason: string, requestId?: string) => Promise<void>;

  // Customer Actions
  addCustomer: (data: Omit<Customer, 'id' | 'userId' | 'createdAt'>) => Promise<string>;
  updateCustomer: (id: string, data: Partial<Customer>) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  mutateCustomerLedger: (customerId: string, target: LedgerTarget, values: LedgerEditValues, action: 'EDIT' | 'DELETE', reason: string, requestId: string) => Promise<void>;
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
  recordWage: (data: Omit<WageRecord, 'id' | 'userId' | 'createdAt'>, requestId?: string) => Promise<string>;

  // Expenses
  addExpense: (data: Omit<Expense, 'id' | 'userId' | 'createdAt'>, requestId?: string) => Promise<string>;
  deleteExpense: (id: string, reason?: string) => Promise<void>;

  // Settings
  updateBusinessProfile: (data: Partial<BusinessProfile>) => Promise<void>;

  // Patti & Component Inventory Actions
  updatePattiConversion: (materialId: string, piecesPerKg?: number, ratePerKg?: number) => Promise<void>;
  updateDefaultPattiRate: (ratePerKg: number) => Promise<void>;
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
  const customerReceiptsInFlight = useRef(new Set<string>());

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

  // Recipes keep their component IDs when a master changes type. Resolve those IDs in both
  // collections, while normal purchase/sales selectors continue to use only their own type.
  const inventoryItems = useMemo<Material[]>(() => {
    const materialIds = new Set(materials.map((item) => item.id));
    const productComponents = products
      .filter((product) => !materialIds.has(product.id))
      .map((product: any) => ({
        ...product,
        unit: product.unit || product.sellingUnit || 'PCS',
        avgRate: product.avgRate ?? product.estCost ?? 0,
        purchaseRate: product.purchaseRate ?? product.estCost ?? 0,
        sellingRate: product.sellingRate ?? product.salePrice ?? 0,
      }));
    return [...materials, ...productComponents];
  }, [materials, products]);

  const getInventoryCollection = (id: string) =>
    materials.some((item) => item.id === id) ? 'materials' : 'products';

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

    if (!Number.isFinite(newMaterial.currentStock) || newMaterial.currentStock < 0) throw new Error('Raw-material opening stock cannot be negative.');
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.check(doc(db, 'materials', id), { absent: true });
      batch.set(doc(db, 'materials', id), newMaterial);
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
          createdAt: now,
        };
        batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }
      await batch.commit();
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `materials/${id}`);
      throw err;
    }
  };

  const updateMaterial = async (id: string, data: Partial<Material>) => {
    if (!user) throw new Error('User not authenticated');
    const existing = materials.find((material) => material.id === id);
    if (!existing) throw new Error('Raw material not found. Refresh before editing.');
    const { currentStock: _ignoredStock, ...details } = data;
    try {
      const batch = writeBatch(db);
      batch.check(doc(db, 'materials', id), { equals: { updatedAt: existing.updatedAt ?? null, currentStock: existing.currentStock } });
      batch.update(doc(db, 'materials', id), { ...details, updatedAt: new Date().toISOString() });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `materials/${id}`);
      throw err;
    }
  };

  const deleteMaterial = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    const existing = materials.find((material) => material.id === id);
    if (!existing) throw new Error('Raw material not found. Refresh before archiving.');
    const batch = writeBatch(db);
    batch.check(doc(db, 'materials', id), { equals: { updatedAt: existing.updatedAt ?? null } });
    batch.update(doc(db, 'materials', id), { isActive: false, archivedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await batch.commit();
  };

  const recordMaterialWastage = async (data: MaterialWastageInput) => {
    if (!user) throw new Error('User not authenticated');
    const material = materials.find((item) => item.id === data.materialId);
    if (!material) throw new Error('Selected raw material was not found.');
    const ledgerId = createId();
    const createdAt = new Date().toISOString();
    const plan = createMaterialWastagePlan(material, data, { ledgerId, userId: user.uid, createdAt });

    try {
      // One atomic commit: exact stock precondition, one stock deduction and one OUT ledger.
      const batch = writeBatch(db);
      batch.check(doc(db, 'materials', material.id), { equals: { currentStock: material.currentStock } });
      batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
      batch.update(doc(db, 'materials', material.id), {
        currentStock: increment(-plan.stockQuantity),
        updatedAt: createdAt,
      });
      batch.set(doc(db, 'stock_ledger', ledgerId), plan.ledger);
      await batch.commit();
      return ledgerId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `materials/${material.id}/wastage`);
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

      // 1. Add purchase bill once; a duplicate document ID cannot overwrite it unnoticed.
      batch.check(doc(db, 'purchases', purchaseId), { absent: true });
      batch.set(doc(db, 'purchases', purchaseId), newPurchase);

      // Ready-made purchases increase finished stock; all other items retain raw-material logic.
      const materialId = data.materialId;
      const mat = materialId ? materials.find((m) => m.id === materialId) : undefined;
      const readyMadeProduct = materialId ? products.find((p) => p.id === materialId && isReadyMadeProduct(p)) : undefined;
      const isPattiOrConvertible = !readyMadeProduct && (mat?.isPatti || mat?.category === 'PATTI' || data.isPattiPurchase);

      const stockItem = readyMadeProduct || mat;
      const sourceLine = { materialId: materialId || '', materialName: data.materialName || '', quantity: data.quantity || 0, unit: data.unit || 'PCS', rate: data.rate || 0, amount: data.totalAmount } as PurchaseItem;
      const stockIncrement = stockItem ? purchaseQuantityInStockUnits(data.quantity ?? 0, data.unit || 'PCS', stockItem, sourceLine) : 0;
      const purchaseRate = stockItem ? purchaseRateInStockUnits(data.rate ?? 0, data.unit || 'PCS', stockItem, sourceLine) : (data.rate ?? 0);
      const readyMadeState = readyMadeProduct
        ? calculateReadyMadePurchaseStock(readyMadeProduct, stockIncrement, purchaseRate)
        : undefined;
      const currentStock = readyMadeState?.currentStock ?? (mat ? (mat.currentStock || 0) : 0);
      const newStock = readyMadeState?.newStock ?? currentStock + stockIncrement;
      const updatedAvgRate = readyMadeState?.updatedAvgRate ?? (newStock > 0
        ? ((currentStock * (mat?.avgRate ?? purchaseRate)) + (stockIncrement * purchaseRate)) / newStock
        : purchaseRate);

      if (materialId) {
        if (!mat && !readyMadeProduct) throw new Error('Selected purchase item was not found. No stock was changed.');
        const matUpdate: Record<string, any> = {
          currentStock: increment(stockIncrement),
          updatedAt: new Date().toISOString(),
        };

        if (readyMadeProduct) {
          matUpdate.estCost = updatedAvgRate;
          matUpdate.purchaseRate = purchaseRate;
          matUpdate.sourcingType = 'READY_MADE';
        } else {
          matUpdate.avgRate = Math.round(updatedAvgRate * 1000) / 1000;
        }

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

        batch.check(doc(db, readyMadeProduct ? 'products' : 'materials', materialId), { equals: {
          currentStock,
          ...(readyMadeProduct ? { estCost: readyMadeProduct.estCost ?? null } : { avgRate: mat?.avgRate ?? null }),
        } });
        batch.update(doc(db, readyMadeProduct ? 'products' : 'materials', materialId), matUpdate);

        const ledgerId = createId();
        batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: readyMadeProduct ? 'BOX' : 'MATERIAL',
          itemId: materialId,
          itemName: data.materialName || readyMadeProduct?.name || mat?.name || 'Purchase Item',
          date: data.date,
          type: 'IN',
          quantity: stockIncrement,
          unit: readyMadeProduct ? 'PCS' : (mat?.unit || data.unit || 'PCS'),
          balanceAfter: newStock,
          referenceNo: data.billNo || purchaseId,
          purchaseId,
          purchaseRevision: 0,
          enteredQuantity: data.quantity ?? 0,
          enteredUnit: data.unit || 'PCS',
          notes: readyMadeProduct
            ? `Ready-made finished goods purchase from ${data.vendorName || ''} @ ₹${purchaseRate}/PCS`
            : isPattiOrConvertible
              ? `Patti purchase: ${stockIncrement} KG @ ₹${purchaseRate}/KG from ${data.vendorName || ''}${data.piecesPerKgUsed ? ` (${data.piecesPerKgUsed} pcs/kg yield)` : ''}`
              : `Purchase from ${data.vendorName || ''} @ ₹${purchaseRate}/${data.unit || 'PCS'}`,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }

      if (data.supplierId) {
        const supplier = suppliers.find((candidate) => candidate.id === data.supplierId);
        if (!supplier) throw new Error('Supplier record not found. No purchase was saved.');
        batch.check(doc(db, 'suppliers', supplier.id), { equals: {
          totalPurchased: supplier.totalPurchased ?? null,
          totalPaid: supplier.totalPaid ?? null,
          balanceDue: supplier.balanceDue ?? null,
          totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
        } });
        batch.update(doc(db, 'suppliers', supplier.id), {
          totalPurchased: increment(data.finalPayable ?? data.totalAmount ?? 0),
          totalPaid: increment(data.amountPaid || 0),
          balanceDue: increment(data.balanceDue || 0),
          totalDiscountsReceived: increment(data.totalDiscount || 0),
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

  const updatePurchase = async (id: string, data: Partial<Purchase>) => {
    return updatePurchaseBill(id, data);
  };

  const applyPurchaseStockPlan = (batch: any, plan: ReturnType<typeof planPurchaseStockChange>) => {
    for (const update of plan.updates) {
      const master = update.readyMade ? products.find((p) => p.id === update.id) : materials.find((m) => m.id === update.id);
      batch.check(doc(db, update.collection, update.id), { equals: {
        currentStock: update.expectedStock,
        ...(update.readyMade ? { estCost: (master as Product)?.estCost ?? null } : { avgRate: (master as Material)?.avgRate ?? null }),
      } });
      batch.update(doc(db, update.collection, update.id), {
        currentStock: increment(update.delta),
        ...(update.readyMade ? { estCost: update.updatedRate } : { avgRate: update.updatedRate }),
        updatedAt: new Date().toISOString(),
      });
    }
    for (const entry of plan.ledgerEntries) {
      batch.check(doc(db, 'stock_ledger', entry.id), { absent: true });
      batch.set(doc(db, 'stock_ledger', entry.id), entry);
    }
  };

  const updatePurchaseBill = async (id: string, data: Partial<Purchase>) => {
    if (!user) throw new Error('User not authenticated');
    const existing = purchases.find((p) => p.id === id);
    if (!existing) throw new Error('Purchase bill not found');
    if ((existing as any).status === 'CANCELLED') throw new Error('A cancelled purchase bill cannot be edited.');
    const now = new Date().toISOString();
    const nextPurchase = { ...existing, ...data };
    const beforeItems = purchaseItems(existing);
    const afterItems = purchaseItems(nextPurchase);
    const stockSignature = (purchase: Purchase, items: PurchaseItem[]) => JSON.stringify({
      billNo: purchase.billNo || purchase.id,
      date: purchase.date,
      items: items.map((item) => [item.materialId, item.quantity, item.unit, item.rate]),
    });
    const stockChanged = stockSignature(existing, beforeItems) !== stockSignature(nextPurchase, afterItems);
    const oldFinal = existing.finalPayable ?? existing.totalAmount ?? 0;
    const newFinal = data.finalPayable ?? data.totalAmount ?? oldFinal;
    const oldPaid = existing.amountPaid || 0;
    const newPaid = data.amountPaid ?? oldPaid;
    const oldDisc = existing.totalDiscount || 0;
    const newDisc = data.totalDiscount ?? oldDisc;
    const oldBal = existing.balanceDue || 0;
    const newBal = data.balanceDue ?? oldBal;
    const oldSupplierId = existing.supplierId;
    const newSupplierId = data.supplierId ?? oldSupplierId;
    assertPurchasePaymentAmountUnchanged(oldPaid, newPaid);

    try {
      const batch = writeBatch(db);
      batch.check(doc(db, 'purchases', id), { equals: {
        updatedAt: existing.updatedAt ?? null,
        stockRevision: (existing as any).stockRevision ?? null,
        status: (existing as any).status ?? null,
      } });
      const stockPlan = stockChanged ? planPurchaseStockChange({
        existing,
        nextItems: afterItems,
        materials,
        products,
        stockLedger,
        userId: user.uid,
        now,
        movementDate: nextPurchase.date,
        createId,
      }) : null;
      if (stockPlan) applyPurchaseStockPlan(batch, stockPlan);
      batch.update(doc(db, 'purchases', id), {
        ...data,
        ...(stockPlan ? { stockRevision: stockPlan.nextRevision } : {}),
        updatedAt: now,
      });

      const updateSupplier = (supplierId: string | undefined, values: { purchased: number; paid: number; discount: number; balance: number }) => {
        if (!supplierId) return;
        const supplier = suppliers.find((candidate) => candidate.id === supplierId);
        if (!supplier) throw new Error('Supplier record not found. Refresh before saving.');
        batch.check(doc(db, 'suppliers', supplierId), { equals: {
          totalPurchased: supplier.totalPurchased ?? null,
          totalPaid: supplier.totalPaid ?? null,
          balanceDue: supplier.balanceDue ?? null,
          totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
        } });
        batch.update(doc(db, 'suppliers', supplierId), {
          totalPurchased: increment(values.purchased),
          totalPaid: increment(values.paid),
          balanceDue: increment(values.balance),
          totalDiscountsReceived: increment(values.discount),
          updatedAt: now,
        });
      };
      if (oldSupplierId === newSupplierId) {
        updateSupplier(newSupplierId, { purchased: newFinal - oldFinal, paid: newPaid - oldPaid, discount: newDisc - oldDisc, balance: newBal - oldBal });
      } else {
        updateSupplier(oldSupplierId, { purchased: -oldFinal, paid: -oldPaid, discount: -oldDisc, balance: -oldBal });
        updateSupplier(newSupplierId, { purchased: newFinal, paid: newPaid, discount: newDisc, balance: newBal });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `purchases/${id}`);
      throw err;
    }
  };

  const deletePurchase = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    const existing = purchases.find((purchase) => purchase.id === id);
    if (!existing) throw new Error('Purchase bill not found. Refresh before cancelling.');
    if ((existing as any).status === 'CANCELLED') throw new Error('This purchase bill is already cancelled.');
    if ((existing.amountPaid || 0) > 0 || (existing.settlementDiscountTotal || 0) > 0) {
      throw new Error('Reverse this bill’s supplier payments and settlement discounts before cancelling it. No records were changed.');
    }
    const now = new Date().toISOString();
    try {
      const plan = planPurchaseStockChange({
        existing,
        nextItems: [],
        materials,
        products,
        stockLedger,
        userId: user.uid,
        now,
        movementDate: getTodayDate(),
        createId,
        cancel: true,
      });
      const batch = writeBatch(db);
      batch.check(doc(db, 'purchases', id), { equals: {
        updatedAt: existing.updatedAt ?? null,
        stockRevision: (existing as any).stockRevision ?? null,
        status: (existing as any).status ?? null,
        amountPaid: existing.amountPaid ?? null,
        settlementDiscountTotal: existing.settlementDiscountTotal ?? null,
      } });
      applyPurchaseStockPlan(batch, plan);
      batch.update(doc(db, 'purchases', id), {
        status: 'CANCELLED',
        cancelledAt: now,
        cancellationReason: 'Purchase cancelled with linked stock reversal',
        updatedAt: now,
      });
      if (existing.supplierId) {
        const supplier = suppliers.find((candidate) => candidate.id === existing.supplierId);
        if (!supplier) throw new Error('Supplier record not found. Refresh before cancelling.');
        batch.check(doc(db, 'suppliers', supplier.id), { equals: {
          totalPurchased: supplier.totalPurchased ?? null,
          balanceDue: supplier.balanceDue ?? null,
          totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
        } });
        batch.update(doc(db, 'suppliers', supplier.id), {
          totalPurchased: increment(-(existing.finalPayable ?? existing.totalAmount ?? 0)),
          balanceDue: increment(-(existing.balanceDue || 0)),
          totalDiscountsReceived: increment(-(existing.totalDiscount || 0)),
          updatedAt: now,
        });
      }
      await batch.commit();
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
      batch.check(doc(db, 'purchases', purchaseId), { absent: true });
      batch.set(doc(db, 'purchases', purchaseId), newPurchase);
      const workingMaterials = new Map(materials.map((material) => [material.id, material]));
      const workingProducts = new Map(products.map((product) => [product.id, product]));
      const checkedItems = new Set<string>();
      for (const item of data.items) {
        if (checkedItems.has(item.materialId)) continue;
        checkedItems.add(item.materialId);
        const readyMade = workingProducts.get(item.materialId);
        const material = workingMaterials.get(item.materialId);
        if (!readyMade && !material) throw new Error(`${item.materialName}: master item was not found. No stock was changed.`);
        batch.check(doc(db, readyMade ? 'products' : 'materials', item.materialId), { equals: {
          currentStock: readyMade?.currentStock ?? material?.currentStock ?? 0,
          ...(readyMade ? { estCost: readyMade.estCost ?? null } : { avgRate: material?.avgRate ?? null }),
        } });
      }

      // Carry running quantity and cost forward when a bill repeats an item.
      for (const item of data.items) {
        const readyMadeProduct = workingProducts.get(item.materialId);
        if (readyMadeProduct) {
          if (!isReadyMadeProduct(readyMadeProduct)) throw new Error(`${readyMadeProduct.name} is manufactured and cannot be entered as a ready-made purchase.`);
          const stockQuantity = purchaseQuantityInStockUnits(item.quantity, item.unit || 'PCS', readyMadeProduct, item);
          const stockRate = purchaseRateInStockUnits(item.rate, item.unit || 'PCS', readyMadeProduct, item);
          const costState = calculateReadyMadePurchaseStock(readyMadeProduct, stockQuantity, stockRate);
          batch.update(doc(db, 'products', item.materialId), {
            currentStock: increment(stockQuantity),
            estCost: costState.updatedAvgRate,
            purchaseRate: stockRate,
            sourcingType: 'READY_MADE',
            updatedAt: new Date().toISOString(),
          });
          workingProducts.set(item.materialId, { ...readyMadeProduct, currentStock: costState.newStock, estCost: costState.updatedAvgRate });
          const ledgerId = createId();
          const ledgerEntry: StockLedger = {
            id: ledgerId,
            userId: user.uid,
            itemType: 'BOX',
            itemId: item.materialId,
            itemName: item.materialName,
            date: data.date,
            type: 'IN',
            quantity: stockQuantity,
            unit: 'PCS',
            balanceAfter: costState.newStock,
            referenceNo: data.billNo,
            purchaseId,
            purchaseRevision: 0,
            enteredQuantity: item.quantity,
            enteredUnit: item.unit || 'PCS',
            notes: `Ready-made finished goods Purchase Bill #${data.billNo} from ${data.vendorName} @ ₹${stockRate}/PCS`,
            createdAt: new Date().toISOString(),
          };
          batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
          continue;
        }
        const mat = workingMaterials.get(item.materialId);
        const isPattiOrConvertible =
          mat?.isPatti ||
          mat?.category === 'PATTI' ||
          item.isPatti ||
          item.isUnallocatedPatti ||
          item.materialName.toLowerCase().includes('patti');

        if (!mat) throw new Error(`${item.materialName}: raw material was not found. No stock was changed.`);
        const currentStock = mat.currentStock || 0;
        const stockQuantity = purchaseQuantityInStockUnits(item.quantity, item.unit || mat.unit || 'PCS', mat, item);
        const stockRate = purchaseRateInStockUnits(item.rate, item.unit || mat.unit || 'PCS', mat, item);

        const costState = calculatePurchaseCostState({
          currentStock,
          currentAvgRate: mat.avgRate ?? stockRate,
          incomingQuantity: stockQuantity,
          incomingRate: stockRate,
          roundQuantityToThreeDecimals: Boolean(isPattiOrConvertible),
        });
        const newStock = costState.newStock;
        const updatedAvgRate = costState.updatedAvgRate;

        const matUpdate: Record<string, any> = {
          currentStock: increment(stockQuantity),
          avgRate: updatedAvgRate,
          updatedAt: new Date().toISOString(),
        };

        if (isPattiOrConvertible) {
          matUpdate.unit = 'KG';
          matUpdate.ratePerKg = stockRate;
          if (mat?.piecesPerKg && mat.piecesPerKg > 0) {
            matUpdate.ratePerPiece = Math.round((updatedAvgRate / mat.piecesPerKg) * 1000) / 1000;
          }
        }

        batch.update(doc(db, 'materials', item.materialId), matUpdate);
        if (mat) {
          workingMaterials.set(item.materialId, {
            ...mat,
            currentStock: newStock,
            avgRate: updatedAvgRate,
          });
        }

        const ledgerId = createId();
        const ledgerEntry: StockLedger = {
          id: ledgerId,
          userId: user.uid,
          itemType: 'MATERIAL',
          itemId: item.materialId,
          itemName: item.materialName,
          date: data.date,
          type: 'IN',
          quantity: stockQuantity,
          unit: mat.unit || item.unit,
          balanceAfter: newStock,
          referenceNo: data.billNo,
          purchaseId,
          purchaseRevision: 0,
          enteredQuantity: item.quantity,
          enteredUnit: item.unit,
          notes: `Purchase Bill #${data.billNo} from ${data.vendorName} @ ₹${stockRate}/${mat.unit || item.unit}`,
          createdAt: new Date().toISOString(),
        };
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }

      // Update Supplier Khatta with an exact financial snapshot guard.
      if (data.supplierId) {
        const supplier = suppliers.find((candidate) => candidate.id === data.supplierId);
        if (!supplier) throw new Error('Supplier record not found. No purchase was saved.');
        batch.check(doc(db, 'suppliers', data.supplierId), { equals: {
          totalPurchased: supplier.totalPurchased ?? null,
          totalPaid: supplier.totalPaid ?? null,
          balanceDue: supplier.balanceDue ?? null,
          totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
        } });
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
    if (referenceNo && supplierPayments.some((payment) => payment.supplierId === supplierId && payment.status !== 'REVERSED' && payment.referenceNo === referenceNo)) {
      throw new Error('This supplier payment reference is already used. No duplicate payment was saved.');
    }
    if (purchaseId && !purchases.some((purchase) => purchase.id === purchaseId)) throw new Error('Linked purchase bill was not found. No payment was saved.');
    if (allocatedBills?.some((allocation) => !purchases.some((purchase) => purchase.id === allocation.purchaseId))) throw new Error('One or more linked purchase bills were not found. No payment was saved.');

    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      const paymentDocId = createId();
      batch.check(doc(db, 'supplier_payments', paymentDocId), { absent: true });
      batch.check(doc(db, 'suppliers', supplierId), { equals: {
        totalPaid: supp.totalPaid ?? null,
        balanceDue: supp.balanceDue ?? null,
        advanceBalance: supp.advanceBalance ?? null,
        totalDiscountsReceived: supp.totalDiscountsReceived ?? null,
      } });

      let primaryBillNo: string | undefined = undefined;

      // 1. Process Purchase Bill Updates (only if not an advance payment)
      if (!isAdvance && allocatedBills && allocatedBills.length > 0) {
        // Multi-bill custom allocation
        for (const alloc of allocatedBills) {
          const pur = purchases.find((p) => p.id === alloc.purchaseId);
          if (pur) {
            if (!primaryBillNo) primaryBillNo = pur.billNo;
            batch.check(doc(db, 'purchases', pur.id), { equals: { amountPaid: pur.amountPaid ?? null, balanceDue: pur.balanceDue ?? null, settlementDiscountTotal: pur.settlementDiscountTotal ?? null, payments: pur.payments ?? null, settlementDiscounts: pur.settlementDiscounts ?? null } });
            const curPays: PaymentEntry[] = pur.payments ? [...pur.payments] : [];
            if (alloc.allocatedAmount > 0) {
              curPays.push({
                id: createId(),
                date: payDate,
                amount: alloc.allocatedAmount,
                paymentMode: (paymentMode as PaymentMethod) || 'UPI',
                referenceNo,
                notes: notesStr || `Allocated payment to ${supp.name}`,
                supplierPaymentId: paymentDocId,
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
                supplierPaymentId: paymentDocId,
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
          batch.check(doc(db, 'purchases', pur.id), { equals: { amountPaid: pur.amountPaid ?? null, balanceDue: pur.balanceDue ?? null, settlementDiscountTotal: pur.settlementDiscountTotal ?? null, payments: pur.payments ?? null, settlementDiscounts: pur.settlementDiscounts ?? null } });
          const currentPayments: PaymentEntry[] = pur.payments ? [...pur.payments] : [];
          if (payAmount > 0) {
            currentPayments.push({
              id: createId(),
              date: payDate,
              amount: payAmount,
              paymentMode: (paymentMode as PaymentMethod) || 'UPI',
              referenceNo,
              notes: notesStr || `Payment to ${supp.name}`,
              supplierPaymentId: paymentDocId,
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

          batch.check(doc(db, 'purchases', bill.id), { equals: { amountPaid: bill.amountPaid ?? null, balanceDue: bill.balanceDue ?? null, settlementDiscountTotal: bill.settlementDiscountTotal ?? null, payments: bill.payments ?? null, settlementDiscounts: bill.settlementDiscounts ?? null } });
          const curPays: PaymentEntry[] = bill.payments ? [...bill.payments] : [];
          if (allocPay > 0) {
            curPays.push({
              id: createId(),
              date: payDate,
              amount: allocPay,
              paymentMode: (paymentMode as PaymentMethod) || 'UPI',
              referenceNo,
              notes: notesStr || `Account payment to ${supp.name}`,
              supplierPaymentId: paymentDocId,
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
      purchaseId?: string | null;
      preserveExistingAllocations?: boolean;
    },
    correctionReason: string
  ) => {
    if (!user) throw new Error('User not authenticated');
    const existing = supplierPayments.find((payment) => payment.id === paymentId);
    if (!existing) throw new Error('Payment record not found. Refresh before editing.');
    const supplier = suppliers.find((candidate) => candidate.id === existing.supplierId);
    if (!supplier) throw new Error('Supplier record not found. Refresh before editing.');

    const now = new Date().toISOString();
    const plan = planSupplierPaymentEdit({
      existing,
      updatedData,
      correctionReason,
      now,
      editedBy: user.email || user.uid,
      supplier,
      purchases,
      supplierPayments,
    });
    const batch = writeBatch(db);

    // Exact snapshots prevent a stale browser from reversing a payment twice or
    // overwriting another session's bill changes. Every write commits or rolls back together.
    batch.check(doc(db, 'supplier_payments', paymentId), { equals: {
      amount: existing.amount ?? null,
      date: existing.date ?? null,
      paymentMode: existing.paymentMode ?? null,
      referenceNo: existing.referenceNo ?? null,
      notes: existing.notes ?? null,
      purchaseId: existing.purchaseId ?? null,
      allocatedBills: existing.allocatedBills ?? null,
      updatedAt: existing.updatedAt ?? null,
    } });
    batch.check(doc(db, 'suppliers', supplier.id), { equals: {
      totalPaid: supplier.totalPaid ?? null,
      balanceDue: supplier.balanceDue ?? null,
      advanceBalance: supplier.advanceBalance ?? null,
      totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
    } });
    for (const changed of plan.purchases) {
      const original = purchases.find((purchase) => purchase.id === changed.id)!;
      batch.check(doc(db, 'purchases', changed.id), { equals: {
        amountPaid: original.amountPaid ?? null,
        balanceDue: original.balanceDue ?? null,
        settlementDiscountTotal: original.settlementDiscountTotal ?? null,
        payments: original.payments ?? null,
        settlementDiscounts: original.settlementDiscounts ?? null,
      } });
    }

    // Set replaces the same document so removed bill links are actually cleared;
    // no new supplier payment ID or ledger entry is generated.
    batch.set(doc(db, 'supplier_payments', paymentId), plan.payment);
    for (const changed of plan.purchases) {
      batch.update(doc(db, 'purchases', changed.id), changed.data);
    }
    batch.update(doc(db, 'suppliers', supplier.id), plan.supplier);

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supplier_payments/${paymentId}`);
      throw err;
    }
  };

  const reverseSupplierPayment = async (paymentId: string, reason: string) => {
    // Delegate to the guarded same-ID planner; never remove entries by date/amount guesses.
    return deleteSupplierPayment(paymentId, reason.trim() || 'Payment reversed by authorized user');
  };

  const deleteSupplierPayment = async (paymentId: string, reason: string = 'Payment deleted by user') => {
    if (!user) throw new Error('User not authenticated');
    const existing = supplierPayments.find((payment) => payment.id === paymentId);
    if (!existing) throw new Error('Payment record not found. Refresh before deleting.');
    const supplier = suppliers.find((candidate) => candidate.id === existing.supplierId);
    if (!supplier) throw new Error('Supplier record not found. Refresh before deleting.');

    const now = new Date().toISOString();
    const plan = planSupplierPaymentDelete({
      existing,
      reason,
      now,
      deletedBy: user.email || user.uid,
      supplier,
      purchases,
      supplierPayments,
    });
    const batch = writeBatch(db);

    // The original payment, supplier and bill snapshots must still match. This
    // prevents double-clicks or another session from reversing the same entry twice.
    batch.check(doc(db, 'supplier_payments', paymentId), { equals: {
      amount: existing.amount ?? null,
      date: existing.date ?? null,
      paymentMode: existing.paymentMode ?? null,
      referenceNo: existing.referenceNo ?? null,
      notes: existing.notes ?? null,
      purchaseId: existing.purchaseId ?? null,
      allocatedBills: existing.allocatedBills ?? null,
      status: existing.status ?? null,
      updatedAt: existing.updatedAt ?? null,
    } });
    batch.check(doc(db, 'suppliers', supplier.id), { equals: {
      totalPaid: supplier.totalPaid ?? null,
      balanceDue: supplier.balanceDue ?? null,
      advanceBalance: supplier.advanceBalance ?? null,
      totalDiscountsReceived: supplier.totalDiscountsReceived ?? null,
    } });
    for (const changed of plan.purchases) {
      const original = purchases.find((purchase) => purchase.id === changed.id)!;
      batch.check(doc(db, 'purchases', changed.id), { equals: {
        amountPaid: original.amountPaid ?? null,
        balanceDue: original.balanceDue ?? null,
        settlementDiscountTotal: original.settlementDiscountTotal ?? null,
        payments: original.payments ?? null,
        settlementDiscounts: original.settlementDiscounts ?? null,
      } });
    }

    // Retain the same document as an inactive audit record. It is excluded from
    // the statement and summaries; no new payment or ledger document is created.
    batch.set(doc(db, 'supplier_payments', paymentId), plan.payment);
    for (const changed of plan.purchases) {
      batch.update(doc(db, 'purchases', changed.id), changed.data);
    }
    batch.update(doc(db, 'suppliers', supplier.id), plan.supplier);

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `supplier_payments/${paymentId}`);
      throw err;
    }
  };

  const cleanupSupplierPaymentsAndReconcile = async () => {
    // This legacy bulk reset destroyed genuine payment history. Keep the provider
    // entry point fail-closed even if an old screen or script still calls it.
    throw new Error('Bulk supplier cleanup is disabled. Use the audited Edit or Delete action on an individual payment instead. No records were changed.');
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
      if (!Number.isFinite(quantity) || (itemType === 'MATERIAL' && quantity < 0)) {
        throw new Error(itemType === 'MATERIAL' ? 'Raw-material stock cannot be adjusted below zero.' : 'Enter a valid stock quantity.');
      }
      const now = new Date().toISOString();
      const previousStock = targetItem.currentStock || 0;
      const difference = quantity - previousStock;
      const batch = writeBatch(db);
      batch.check(doc(db, collectionName, itemId), { equals: { currentStock: previousStock, updatedAt: targetItem.updatedAt ?? null } });
      const updateObj: Record<string, any> = {
        currentStock: quantity,
        updatedAt: now,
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
      batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
      batch.set(doc(db, 'stock_ledger', ledgerId), {
        id: ledgerId,
        userId: user.uid,
        itemType,
        itemId,
        itemName: targetItem.name,
        date: getTodayDate(),
        type: 'ADJUSTMENT',
        quantity: difference,
        previousStock,
        newStock: quantity,
        difference,
        reason: notes || 'Opening Stock correction',
        adjustedBy: user.email || user.uid,
        unit: (targetItem as any).unit || 'PCS',
        balanceAfter: quantity,
        notes: notes || 'Opening Stock / शुरुआती स्टॉक समायोजन',
        createdAt: now,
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
      sourcingType: automaticProductSourcing(data.name, data.sourcingType),
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };

    if (!Number.isFinite(newProduct.currentStock) || newProduct.currentStock < 0) throw new Error('Opening finished stock must be a valid non-negative quantity.');
    if (newProduct.productCode && products.some((product) => product.productCode === newProduct.productCode)) throw new Error('Product code already exists.');
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.check(doc(db, 'products', id), { absent: true });
      batch.set(doc(db, 'products', id), newProduct);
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
          createdAt: now,
        };
        batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
        batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      }
      await batch.commit();
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `products/${id}`);
      throw err;
    }
  };

  const updateProduct = async (id: string, data: Partial<Product>) => {
    if (!user) throw new Error('User not authenticated');
    try {
      const existing = products.find((product) => product.id === id);
      if (!existing) throw new Error('Product not found. Refresh before editing.');
      if (data.productCode && products.some((product) => product.id !== id && product.productCode === data.productCode)) throw new Error('Product code already exists.');
      const { currentStock: _ignoredStock, ...details } = data;
      const batch = writeBatch(db);
      batch.check(doc(db, 'products', id), { equals: { updatedAt: existing.updatedAt ?? null, currentStock: existing.currentStock } });
      batch.update(doc(db, 'products', id), {
        ...details,
        sourcingType: data.name && isReadyMadeProductName(data.name)
          ? 'READY_MADE'
          : data.sourcingType ?? existing.sourcingType ?? 'MANUFACTURED',
        updatedAt: new Date().toISOString(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
      throw err;
    }
  };

  const deleteProduct = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    const existing = products.find((product) => product.id === id);
    if (!existing) throw new Error('Product not found. Refresh before archiving.');
    const batch = writeBatch(db);
    batch.check(doc(db, 'products', id), { equals: { updatedAt: existing.updatedAt ?? null } });
    batch.update(doc(db, 'products', id), { isActive: false, archivedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    await batch.commit();
  };

  const convertMasterItemType = async (
    id: string,
    targetType: MasterItemType,
    data: MasterItemEditValues,
  ) => {
    if (!user) throw new Error('User not authenticated');
    const changedAt = new Date().toISOString();
    const result = moveMasterItemBetweenCollections(
      materials as any,
      products as any,
      id,
      targetType,
      data,
      changedAt,
    );
    const sourceCollection = result.sourceType === 'MATERIAL' ? 'materials' : 'products';
    const targetCollection = targetType === 'MATERIAL' ? 'materials' : 'products';

    try {
      // One atomic operation: the same ID appears in exactly one master collection afterwards.
      // No transaction or stock-ledger document is added, deleted, or rewritten.
      const source = result.sourceType === 'MATERIAL' ? materials.find((item) => item.id === id) : products.find((item) => item.id === id);
      const batch = writeBatch(db);
      batch.check(doc(db, sourceCollection, id), { equals: { currentStock: source?.currentStock ?? null, updatedAt: source?.updatedAt ?? null } });
      batch.check(doc(db, targetCollection, id), { absent: true });
      batch.set(doc(db, targetCollection, id), result.record);
      batch.delete(doc(db, sourceCollection, id));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${sourceCollection}/${id}`);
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
      if (!Number.isFinite(newStock)) throw new Error('Enter a valid finished-stock quantity.');
      if (diff === 0) return;
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.check(doc(db, 'products', id), { equals: { currentStock: prod.currentStock, updatedAt: prod.updatedAt ?? null } });
      batch.update(doc(db, 'products', id), {
        currentStock: newStock,
        updatedAt: now,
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
        previousStock: prod.currentStock,
        newStock,
        difference: diff,
        reason,
        adjustedBy: user.email || user.uid,
        unit: 'PCS',
        balanceAfter: newStock,
        notes: `Manual Stock Audit: ${reason}`,
        createdAt: now,
      };
      batch.set(doc(db, 'stock_ledger', ledgerId), ledgerEntry);
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
      throw err;
    }
  };

  // ===================== BOM ACTIONS =====================
  const validateBOM = (data: Partial<BOM>) => {
    if (!data.productId || !data.batchBaseQty || data.batchBaseQty <= 0 || !data.items?.length) throw new Error('Recipe needs a linked product, a positive base quantity and at least one component.');
    for (const item of data.items) {
      if (!item.materialId || !inventoryItems.some((master) => master.id === item.materialId) || !(item.quantityNeeded > 0)) throw new Error('Every recipe component must exist and have a quantity greater than zero.');
    }
  };

  const addBOM = async (data: Omit<BOM, 'id' | 'userId' | 'createdAt'>) => {
    if (!user) throw new Error('User not authenticated');
    validateBOM(data);
    const id = createId();
    const master = inventoryItems.find((item) => item.id === data.productId)!;
    if (master.bomId && boms.some((bom) => bom.id === master.bomId && (bom as any).isActive !== false)) throw new Error('This master already has an active recipe. Edit or unlink that recipe first.');
    const newBOM: BOM = { ...data, id, userId: user.uid, createdAt: new Date().toISOString(), isActive: true } as BOM;
    try {
      const batch = writeBatch(db);
      batch.check(doc(db, 'boms', id), { absent: true });
      batch.set(doc(db, 'boms', id), newBOM);
      batch.check(doc(db, getInventoryCollection(master.id), master.id), { equals: { updatedAt: master.updatedAt ?? null, bomId: master.bomId ?? null } });
      batch.update(doc(db, getInventoryCollection(master.id), master.id), { bomId: id, estCost: data.estimatedCostPerUnit, updatedAt: new Date().toISOString() });
      await batch.commit();
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `boms/${id}`);
      throw err;
    }
  };

  const updateBOM = async (id: string, data: Partial<BOM>) => {
    if (!user) throw new Error('User not authenticated');
    const existing = boms.find((bom) => bom.id === id);
    if (!existing) throw new Error('Recipe not found. Refresh before editing.');
    const next = { ...existing, ...data };
    validateBOM(next);
    const oldMaster = inventoryItems.find((item) => item.id === existing.productId);
    const newMaster = inventoryItems.find((item) => item.id === next.productId)!;
    if (newMaster.bomId && newMaster.bomId !== id) throw new Error('The selected master is linked to another recipe.');
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.check(doc(db, 'boms', id), { equals: { updatedAt: existing.updatedAt ?? null, productId: existing.productId } });
      batch.update(doc(db, 'boms', id), { ...data, isActive: true, updatedAt: now });
      if (oldMaster && oldMaster.id !== newMaster.id) {
        batch.check(doc(db, getInventoryCollection(oldMaster.id), oldMaster.id), { equals: { bomId: oldMaster.bomId ?? null } });
        batch.update(doc(db, getInventoryCollection(oldMaster.id), oldMaster.id), { bomId: null, updatedAt: now });
      }
      batch.check(doc(db, getInventoryCollection(newMaster.id), newMaster.id), { equals: { updatedAt: newMaster.updatedAt ?? null, bomId: newMaster.bomId ?? null } });
      batch.update(doc(db, getInventoryCollection(newMaster.id), newMaster.id), { bomId: id, estCost: next.estimatedCostPerUnit, updatedAt: now });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `boms/${id}`);
      throw err;
    }
  };

  const deleteBOM = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    const existing = boms.find((bom) => bom.id === id);
    if (!existing) throw new Error('Recipe not found. Refresh before archiving.');
    const master = inventoryItems.find((item) => item.id === existing.productId);
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    batch.check(doc(db, 'boms', id), { equals: { updatedAt: existing.updatedAt ?? null } });
    batch.update(doc(db, 'boms', id), { isActive: false, archivedAt: now, updatedAt: now });
    if (master?.bomId === id) {
      batch.check(doc(db, getInventoryCollection(master.id), master.id), { equals: { bomId: id, updatedAt: master.updatedAt ?? null } });
      batch.update(doc(db, getInventoryCollection(master.id), master.id), { bomId: null, updatedAt: now });
    }
    await batch.commit();
  };

  const saveProductWithBOM = async (
    productData: Omit<Product, 'id' | 'userId' | 'createdAt'>,
    bomData: Omit<BOM, 'id' | 'userId' | 'createdAt'> | null,
    options: { productId?: string; bomId?: string; requestId: string },
  ) => {
    if (!user) throw new Error('User not authenticated');
    const existingProduct = options.productId ? products.find((product) => product.id === options.productId) : undefined;
    const productId = existingProduct?.id || options.requestId;
    if (!productId) throw new Error('Missing product submission ID.');
    if (productData.productCode && products.some((product) => product.id !== productId && product.productCode === productData.productCode)) throw new Error('Product code already exists.');
    if (!existingProduct && (!(productData.currentStock >= 0) || !Number.isFinite(productData.currentStock))) throw new Error('Opening stock must be non-negative.');
    const existingBOM = options.bomId ? boms.find((bom) => bom.id === options.bomId) : undefined;
    const bomId = bomData ? (existingBOM?.id || `${productId}_bom`) : existingProduct?.bomId;
    if (bomData) validateBOM({ ...bomData, productId });
    const now = new Date().toISOString();
    const productRecord = {
      ...productData,
      id: productId,
      userId: user.uid,
      sourcingType: automaticProductSourcing(productData.name, productData.sourcingType),
      currentStock: existingProduct?.currentStock ?? productData.currentStock,
      createdAt: existingProduct?.createdAt || now,
      updatedAt: now,
      ...(bomId ? { bomId } : {}),
    };
    const batch = writeBatch(db);
    if (existingProduct) batch.check(doc(db, 'products', productId), { equals: { updatedAt: existingProduct.updatedAt ?? null, currentStock: existingProduct.currentStock } });
    else batch.check(doc(db, 'products', productId), { absent: true });
    batch.set(doc(db, 'products', productId), productRecord);
    if (!existingProduct && productData.currentStock > 0) {
      const ledgerId = `${productId}_opening`;
      batch.check(doc(db, 'stock_ledger', ledgerId), { absent: true });
      batch.set(doc(db, 'stock_ledger', ledgerId), { id: ledgerId, userId: user.uid, itemType: 'BOX', itemId: productId, itemName: productData.name, date: getTodayDate(), type: 'IN', quantity: productData.currentStock, unit: 'PCS', balanceAfter: productData.currentStock, notes: 'Opening Box Stock / शुरुआती डिब्बा स्टॉक', createdAt: now });
    }
    if (bomData && bomId) {
      const bomRecord = { ...bomData, id: bomId, productId, userId: user.uid, isActive: true, createdAt: existingBOM?.createdAt || now, updatedAt: now };
      if (existingBOM) batch.check(doc(db, 'boms', bomId), { equals: { updatedAt: existingBOM.updatedAt ?? null } });
      else batch.check(doc(db, 'boms', bomId), { absent: true });
      batch.set(doc(db, 'boms', bomId), bomRecord);
    }
    await batch.commit();
    return productId;
  };

  // ===================== PRODUCTION MANAGEMENT =====================
  const recordProductionBatch = async (
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & {
      allowNegativeStock?: boolean;
    }
  ) => {
    if (!user) throw new Error('User not authenticated');
    if (data.lines?.length) return saveProductionTransaction({ inventoryItems, products, stockLedger, productionBatches, userId: user.uid, batch: writeBatch(db), ref: (col, id) => doc(db, col, id), increment, createId, getInventoryCollection }, data);
    const legacyProduct = products.find(product => product.id === data.productId);
    if (isReadyMadeProduct(legacyProduct)) throw new Error(`${legacyProduct?.name || data.productName} is ready-made finished goods. Record its purchase instead of a production batch.`);
    const fixedLegacyRate = fixedManufacturingLabourRate(legacyProduct);
    const batchId = createId();
    const newBatch: ProductionBatch = {
      ...data,
      ...(fixedLegacyRate !== null ? { labourRatePerUnit: fixedLegacyRate, totalLabourCost: calculateProductionLabour(fixedLegacyRate, data.quantityProduced) } : {}),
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
        productionBatchId: batchId,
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
        const mat = inventoryItems.find((m) => m.id === item.materialId);
        if (!mat) throw new Error(`Recipe component not found: "${item.materialName}" (${item.materialId})`);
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

          if (availableKg < requiredKg) {
            throw new Error(
              `पट्टी स्टॉक की कमी (Insufficient Patti Stock): "${item.materialName}". उपलब्ध: ${availableKg} KG (≈ ${Math.round(availableKg * mat.piecesPerKg)} PCS), आवश्यक: ${requiredKg} KG (${item.quantity} PCS). कृपया पहले पट्टी खरीद दर्ज करें।`
            );
          }
        } else {
          const available = mat ? mat.currentStock : 0;
          if (available < item.quantity) {
            throw new Error(
              `स्टॉक की कमी (Insufficient Stock): "${item.materialName}". उपलब्ध: ${available} ${item.unit}, आवश्यक: ${item.quantity} ${item.unit}. कृपया कच्चा माल खरीद दर्ज करें या मात्रा कम करें।`
            );
          }
        }
      }

      // 6. Perform inventory deductions and ledger logging
      for (const item of itemsToDeduct) {
        if (item.quantity > 0) {
          const mat = inventoryItems.find((m) => m.id === item.materialId);
          const componentCollection = getInventoryCollection(item.materialId);
          const componentItemType = componentCollection === 'materials' ? 'MATERIAL' : 'BOX';
          const isPattiItem = mat?.isPatti || mat?.category === 'PATTI' || item.role === 'PATTI';

          if (isPattiItem && mat?.piecesPerKg && mat.piecesPerKg > 0) {
            // Deduct in KG from Patti material
            const kgToDeduct = Math.round((item.quantity / mat.piecesPerKg) * 1000) / 1000;
            const currentMatStock = mat ? (mat.currentStock || 0) : 0;
            const newMatStock = Math.round((currentMatStock - kgToDeduct) * 1000) / 1000;

            batch.update(doc(db, componentCollection, item.materialId), {
              currentStock: increment(-kgToDeduct),
              updatedAt: new Date().toISOString(),
            });

            const matLedgerId = createId();
            const matLedgerEntry: StockLedger = {
              id: matLedgerId,
              userId: user.uid,
              itemType: componentItemType,
              itemId: item.materialId,
              itemName: item.materialName,
              date: data.date,
              type: 'OUT',
              quantity: kgToDeduct,
              unit: 'KG',
              balanceAfter: newMatStock,
              referenceNo: data.batchNumber,
              productionBatchId: batchId,
              notes: `Consumed in batch ${data.batchNumber}: ${kgToDeduct} KG (≈ ${item.quantity} PCS @ ${mat.piecesPerKg} pcs/kg for ${data.quantityProduced} ${prod?.name || 'Boxes'})`,
              createdAt: new Date().toISOString(),
            };
            batch.set(doc(db, 'stock_ledger', matLedgerId), matLedgerEntry);
          } else {
            const currentMatStock = mat ? mat.currentStock : 0;
            const newMatStock = currentMatStock - item.quantity;

            batch.update(doc(db, componentCollection, item.materialId), {
              currentStock: increment(-item.quantity),
              updatedAt: new Date().toISOString(),
            });

            const matLedgerId = createId();
            const matLedgerEntry: StockLedger = {
              id: matLedgerId,
              userId: user.uid,
              itemType: componentItemType,
              itemId: item.materialId,
              itemName: item.materialName,
              date: data.date,
              type: 'OUT',
              quantity: item.quantity,
              unit: item.unit,
              balanceAfter: newMatStock,
              referenceNo: data.batchNumber,
              productionBatchId: batchId,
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

  const productionEditsInFlight = useRef(new Set<string>());
  const updateProductionBatch = async (
    id: string,
    data: Omit<ProductionBatch, 'id' | 'userId' | 'createdAt'> & { allowNegativeStock?: boolean }
  ) => {
    if (!user) throw new Error('User not authenticated');
    if (productionEditsInFlight.current.has(id)) return; // ignore repeated Save clicks
    const old = productionBatches.find((b) => b.id === id);
    if (!old) throw new Error('Production batch not found');
    const historicalProductIds = new Set(productionLines(old).map(line => line.productId));
    const legacyProduct = products.find(product => product.id === data.productId);
    if (!data.lines?.length && isReadyMadeProduct(legacyProduct) && !historicalProductIds.has(data.productId)) {
      throw new Error(`${legacyProduct?.name || data.productName} is ready-made finished goods. Record its purchase instead of a production batch.`);
    }
    if (data.lines?.length) {
      productionEditsInFlight.current.add(id);
      try { await saveProductionTransaction({ inventoryItems, products, stockLedger, productionBatches, userId: user.uid, batch: writeBatch(db), ref: (col, id) => doc(db, col, id), increment, createId, getInventoryCollection }, data, old); return; }
      finally { productionEditsInFlight.current.delete(id); }
    }
    const { allowNegativeStock, ...fields } = data;
    const newLines = fields.materialsConsumed || [];

    for (const line of newLines) {
      const mat = inventoryItems.find((m) => m.id === line.materialId);
      const isPatti = mat?.isPatti || mat?.category === 'PATTI' || line.role === 'PATTI';
      if (isPatti && line.quantity > 0 && (!mat?.piecesPerKg || mat.piecesPerKg <= 0)) {
        throw new Error(`उत्पादन रोका गया (Production Blocked): "${line.materialName}" का 1 KG में Pieces रूपांतरण सेट नहीं है। कृपया पट्टी मास्टर में रूपांतरण दर्ज करें।`);
      }
    }

    // Stable batch IDs disambiguate movements; legacy entries use their original references.
    const oldMatLedger = findProductionMaterialLedger(stockLedger, old);
    const oldBoxLedger = findProductionBoxLedger(stockLedger, old);
    const oldConsumed = originalProductionConsumption(old, stockLedger, inventoryItems as any);
    const newConsumed = toStockUnits(newLines, inventoryItems as any);
    const matPlan = planConsumptionEdit(oldConsumed, newConsumed, inventoryItems as any);
    const boxPlan = planFinishedStockEdit(old.productId, old.quantityProduced, fields.productId, fields.quantityProduced, products as any);

    if (matPlan.shortages.length > 0) {
      throw new Error('स्टॉक की कमी (Insufficient Stock): ' + matPlan.shortages.map((s) => `"${s.name}" उपलब्ध ${s.available} ${s.unit}, आवश्यक ${s.required} ${s.unit}, कमी ${s.shortBy} ${s.unit}`).join('; '));
    }
    // Finished output may already be sold. Reverse/apply exact quantities even below zero.

    productionEditsInFlight.current.add(id);
    const now = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'production_batches', id), {
        ...fields,
        updatedAt: now,
        editHistory: [
          ...(old.editHistory || []),
          { editedAt: now, previous: { date: old.date, productId: old.productId, productName: old.productName, quantityProduced: old.quantityProduced, karigarId: old.karigarId, karigarName: old.karigarName } },
        ],
      });

      for (const [prodId, delta] of boxPlan.deltas) {
        batch.update(doc(db, 'products', prodId), { currentStock: increment(delta), updatedAt: now });
      }
      for (const [matId, delta] of matPlan.deltas) {
        batch.update(doc(db, getInventoryCollection(matId), matId), { currentStock: increment(delta), updatedAt: now });
      }

      // Replace this batch's ledger movements so history shows one set, on the revised date.
      for (const l of [...oldMatLedger, ...oldBoxLedger]) batch.delete(doc(db, 'stock_ledger', l.id));
      const newProd = products.find((p) => p.id === fields.productId);
      const boxAfter = (newProd?.currentStock || 0) + (boxPlan.deltas.get(fields.productId) || 0);
      const boxLedgerId = oldBoxLedger[0]?.id || createId();
      batch.set(doc(db, 'stock_ledger', boxLedgerId), {
        id: boxLedgerId, userId: user.uid, itemType: 'BOX', itemId: fields.productId, itemName: fields.productName,
        date: fields.date, type: 'IN', quantity: fields.quantityProduced, unit: 'PCS', balanceAfter: boxAfter,
        referenceNo: fields.batchNumber, productionBatchId: id, notes: `Production Batch completed by ${fields.karigarName || 'Team'} (edited)`,
        createdAt: oldBoxLedger[0]?.createdAt || now,
      } as StockLedger);
      for (const [matId, qty] of newConsumed) {
        if (!(qty > 0)) continue;
        const mat = inventoryItems.find((m) => m.id === matId);
        const componentItemType = getInventoryCollection(matId) === 'materials' ? 'MATERIAL' : 'BOX';
        const line = newLines.find((l) => l.materialId === matId);
        const isPatti = mat?.isPatti || mat?.category === 'PATTI' || line?.role === 'PATTI';
        const reuse = oldMatLedger.find((l) => l.itemId === matId);
        const ledgerId = reuse?.id || createId();
        const after = Math.round(((mat?.currentStock || 0) + (matPlan.deltas.get(matId) || 0)) * 1000) / 1000;
        batch.set(doc(db, 'stock_ledger', ledgerId), {
          id: ledgerId, userId: user.uid, itemType: componentItemType, itemId: matId, itemName: line?.materialName || mat?.name || 'Material',
          date: fields.date, type: 'OUT', quantity: qty, unit: isPatti ? 'KG' : (line?.unit || mat?.unit || 'PCS'), balanceAfter: after,
          referenceNo: fields.batchNumber,
          productionBatchId: id,
          notes: isPatti
            ? `Consumed in batch ${fields.batchNumber}: ${qty} KG (≈ ${line?.quantity} PCS @ ${mat?.piecesPerKg} pcs/kg for ${fields.quantityProduced} ${newProd?.name || 'Boxes'}) (edited)`
            : `Consumed in batch ${fields.batchNumber} (${fields.quantityProduced} ${newProd?.name || 'Boxes'}) (edited)`,
          createdAt: reuse?.createdAt || now,
        } as StockLedger);
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `production_batches/${id}`);
      throw err;
    } finally {
      productionEditsInFlight.current.delete(id);
    }
  };

  const productionDeletionsInFlight = useRef(new Set<string>());
  const deleteProductionBatch = async (id: string) => {
    if (!user) throw new Error('User not authenticated');
    if (productionDeletionsInFlight.current.has(id)) return;
    const old = productionBatches.find((batch) => batch.id === id);
    if (!old) throw new Error('Production batch not found');
    if ((old as any).status === 'CANCELLED') throw new Error('This production batch is already cancelled.');
    const outputLines = productionLines(old);
    for (const line of outputLines) {
      if (!products.some((product) => product.id === line.productId)) {
        throw new Error(`Finished product not found: ${line.productName}`);
      }
    }
    // Sold output is not a deletion blocker: exact reversal may leave negative finished stock.

    const oldMatLedger = findProductionMaterialLedger(stockLedger, old);
    const oldConsumed = originalProductionConsumption(old, stockLedger, inventoryItems as any);
    const now = new Date().toISOString();
    const reversalDate = getTodayDate();
    productionDeletionsInFlight.current.add(id);

    try {
      const batch = writeBatch(db);
      // This required update locks the source batch and makes a concurrent second delete fail,
      // rolling back its entire RPC instead of reversing stock twice.
      batch.check(doc(db, 'production_batches', id), { equals: { updatedAt: old.updatedAt ?? null } });
      for (const line of outputLines) {
        const p = products.find(p => p.id === line.productId);
        batch.check(doc(db, 'products', line.productId), { equals: { currentStock: p.currentStock } });
      }
      batch.update(doc(db, 'production_batches', id), {
        status: 'CANCELLED',
        cancelledAt: now,
        cancellationReason: 'Production cancelled with linked stock reversals',
        updatedAt: now,
      });

      for (const [materialId, quantity] of oldConsumed) {
        if (!(quantity > 0)) continue;
        const material = inventoryItems.find((item) => item.id === materialId);
        if (!material) throw new Error(`Original recipe component not found: ${materialId}`);
        const collectionName = getInventoryCollection(materialId);
        const originalEntry = oldMatLedger.find((entry) => entry.itemId === materialId);
        const originalLine = (old.materialsConsumed || []).find((line) => line.materialId === materialId);
        const isPatti = material.isPatti || material.category === 'PATTI' || originalLine?.role === 'PATTI';
        const balanceAfter = Math.round(((material.currentStock || 0) + quantity) * 1000) / 1000;

        batch.check(doc(db, collectionName, materialId), { equals: { currentStock: material.currentStock } });
        batch.update(doc(db, collectionName, materialId), {
          currentStock: increment(quantity),
          updatedAt: now,
        });
        const ledgerId = createId();
        batch.set(doc(db, 'stock_ledger', ledgerId), {
          id: ledgerId,
          userId: user.uid,
          itemType: collectionName === 'materials' ? 'MATERIAL' : 'BOX',
          itemId: materialId,
          itemName: material.name,
          date: reversalDate,
          type: 'IN',
          quantity,
          unit: originalEntry?.unit || (isPatti ? 'KG' : material.unit || 'PCS'),
          balanceAfter,
          referenceNo: old.batchNumber,
          productionBatchId: id,
          notes: `Restored from deleted batch ${old.batchNumber}: ${quantity} ${originalEntry?.unit || (isPatti ? 'KG' : material.unit || 'PCS')}`,
          createdAt: now,
        } as StockLedger);
      }

      for (const line of outputLines) {
        const p = products.find(p => p.id === line.productId);
        batch.update(doc(db, 'products', line.productId), { currentStock: increment(-line.quantityProduced), updatedAt: now });
        const ledgerId = createId();
        batch.set(doc(db, 'stock_ledger', ledgerId), {
          id: ledgerId, userId: user.uid, itemType: 'BOX', itemId: line.productId, itemName: line.productName,
          date: reversalDate, type: 'OUT', quantity: line.quantityProduced, unit: 'PCS',
          balanceAfter: p.currentStock - line.quantityProduced, referenceNo: old.batchNumber, productionBatchId: id,
          notes: `Deleted production batch ${old.batchNumber}: reversed ${line.quantityProduced} PCS finished output`, createdAt: now,
        });
        if (old.lines?.length) batch.update(doc(db, 'production_lines', line.id), { status: 'CANCELLED', cancelledAt: now, updatedAt: now });
      }

      // Original batch, lines and ledger entries remain as an audit trail; reversals net them to zero.
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `production_batches/${id}`);
      throw err;
    } finally {
      productionDeletionsInFlight.current.delete(id);
    }
  };

  // ===================== SALES MANAGEMENT =====================
  const confirmSaleRequest = async (saleId: string, requestId: string, fingerprint: string, cols: string[]) => {
    try {
      const snapshot = await getDoc(doc(db, 'sales', saleId));
      const saved = snapshot.data();
      if (saved?.saveRequestId !== requestId || saved?.saveRequestFingerprint !== fingerprint) return false;
      // Success is allowed only after this database read confirms the exact request.
      refreshCollections(cols);
      return true;
    } catch {
      return false;
    }
  };

  const unconfirmedSaleError = () => new Error(
    'Could not reach the server, so no save was confirmed. Check your connection and retry this invoice; the same submission cannot be saved twice.',
  );

  const recordSale = async (data: Omit<Sale, 'id' | 'userId' | 'createdAt'>, submissionId?: string) => {
    if (!user) throw new Error('User not authenticated');
    const saleId = submissionId || createId();
    const saveRequestId = saleId;
    const saveRequestFingerprint = fingerprintSaveRequest(data);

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
      saveRequestId,
      saveRequestFingerprint,
      createdAt: new Date().toISOString(),
    };

    try {
      const existingRequest = sales.find((sale) => sale.id === saleId);
      if (existingRequest?.saveRequestId === saveRequestId && existingRequest?.saveRequestFingerprint === saveRequestFingerprint) {
        return saleId;
      }
      const duplicateInvoice = sales.find((sale) => sale.id !== saleId && sale.invoiceNo.trim().toUpperCase() === data.invoiceNo.trim().toUpperCase());
      if (duplicateInvoice) throw new Error(`Invoice number ${data.invoiceNo} already exists. Refresh before saving.`);
      const batch = writeBatch(db);

      // 1. Save sale invoice once. A retry of this submission fails before any movement.
      batch.check(doc(db, 'sales', saleId), { absent: true });
      batch.set(doc(db, 'sales', saleId), newSale);

      // 2. Deduct ready boxes from inventory & log dispatch
      for (const item of data.items) {
        const prod = products.find((p) => p.id === item.productId);
        const currentStock = prod ? prod.currentStock : 0;
        const newStock = currentStock - item.quantity;

        batch.check(doc(db, 'products', item.productId), { equals: { currentStock } });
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
          saleId,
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
      const message = (err as any)?.message ?? String(err);
      if ((isSaveConfirmationError(err) || message.includes('Batch already saved')) &&
          await confirmSaleRequest(saleId, saveRequestId, saveRequestFingerprint, ['sales', 'products', 'stock_ledger', 'customers'])) {
        return saleId;
      }
      if (isSaveConfirmationError(err)) handleFirestoreError(unconfirmedSaleError(), OperationType.WRITE, 'sales');
      handleFirestoreError(err, OperationType.WRITE, 'sales');
      throw err;
    }
  };

  const updateSale = async (id: string, data: Partial<Sale>, reason: string, submissionId?: string) => {
    if (!user) throw new Error('User not authenticated');
    const saveRequestId = submissionId || createId();
    const saveRequestFingerprint = fingerprintSaveRequest({ invoiceId: id, data, reason: reason.trim() });

    try {
      // The live snapshot avoids separate pre-save downloads. Exact preconditions below make
      // the single RPC fail safely if another session changed the invoice, stock or balances.
      const original = sales.find((sale) => sale.id === id);
      if (!original) throw new Error('Invoice unavailable. Refresh before editing.');
      if (original.saveRequestId === saveRequestId && original.saveRequestFingerprint === saveRequestFingerprint) return;
      const draft = { ...original, ...data };
      const now = new Date().toISOString();
      const plan = planSaleEdit(original, draft, products, stockLedger, customers, reason, now);
      const batch = writeBatch(db);
      batch.check(doc(db, 'sales', id), { equals: {
        updatedAt: original.updatedAt ?? null,
        totalAmount: original.totalAmount ?? null,
        amountPaid: original.amountPaid ?? null,
        balanceDue: original.balanceDue ?? null,
        items: original.items ?? null,
        payments: original.payments ?? null,
      } });
      batch.update(doc(db, 'sales', id), { ...plan.sale, saveRequestId, saveRequestFingerprint });

      for (const movement of plan.stockMovements) {
        const product = products.find((candidate) => candidate.id === movement.productId)!;
        batch.check(doc(db, 'products', movement.productId), { equals: { currentStock: product.currentStock } });
        batch.update(doc(db, 'products', movement.productId), {
          currentStock: increment(movement.stockDelta),
          updatedAt: now,
        });
        const ledgerId = createId();
        batch.set(doc(db, 'stock_ledger', ledgerId), {
          id: ledgerId,
          userId: user.uid,
          itemType: 'BOX',
          itemId: movement.productId,
          itemName: movement.productName,
          date: now.slice(0, 10),
          type: movement.type,
          quantity: movement.quantity,
          unit: 'PCS',
          balanceAfter: movement.balanceAfter,
          referenceNo: original.invoiceNo,
          saleId: id,
          notes: `Invoice ${original.invoiceNo} edit correction: ${reason.trim()}`,
          createdAt: now,
        } as StockLedger);
      }

      for (const adjustment of plan.customerAdjustments) {
        const customer = customers.find((candidate) => candidate.id === adjustment.customerId)!;
        batch.check(doc(db, 'customers', adjustment.customerId), { equals: {
          totalBilled: customer.totalBilled ?? null,
          totalPaid: customer.totalPaid ?? null,
          balanceDue: customer.balanceDue ?? null,
          totalDiscountsAllowed: customer.totalDiscountsAllowed ?? null,
        } });
        batch.update(doc(db, 'customers', adjustment.customerId), {
          totalBilled: increment(adjustment.totalBilled),
          totalPaid: increment(adjustment.totalPaid),
          balanceDue: increment(adjustment.balanceDue),
          totalDiscountsAllowed: increment(adjustment.totalDiscountsAllowed),
          updatedAt: now,
        });
      }

      await batch.commit();
    } catch (err) {
      const message = (err as any)?.message ?? String(err);
      if ((isSaveConfirmationError(err) || message.includes('changed in another session')) &&
          await confirmSaleRequest(id, saveRequestId, saveRequestFingerprint, ['sales', 'products', 'stock_ledger', 'customers'])) {
        return;
      }
      if (isSaveConfirmationError(err)) handleFirestoreError(unconfirmedSaleError(), OperationType.UPDATE, `sales/${id}`);
      handleFirestoreError(err, OperationType.UPDATE, `sales/${id}`);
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
    if (!cust) throw new Error('Customer unavailable. Refresh before recording the receipt.');

    const isObj = typeof optionsOrNotes === 'object' && optionsOrNotes !== null;
    const notesStr = isObj ? (optionsOrNotes.notes || '') : (optionsOrNotes || '');
    const saleId = isObj ? optionsOrNotes.saleId : undefined;
    const settlementDiscount = isObj ? Math.max(0, Number(optionsOrNotes.settlementDiscount) || 0) : 0;
    const settlementReason = isObj ? (optionsOrNotes.settlementReason || 'Settlement discount / खाता छूट') : 'Settlement discount';
    const referenceNo = isObj ? optionsOrNotes.referenceNo?.trim() : undefined;
    const payDate = isObj && optionsOrNotes.date ? optionsOrNotes.date : getTodayDate();
    const payAmount = Math.max(0, Number(amount) || 0);
    const totalDeduction = payAmount + settlementDiscount;
    if (totalDeduction <= 0) throw new Error('Enter a receipt amount greater than zero.');

    const requestKey = [customerId, saleId || 'ALL', payAmount, settlementDiscount, paymentMode, referenceNo || '', payDate].join('|');
    if (customerReceiptsInFlight.current.has(requestKey)) {
      throw new Error('This receipt is already being saved. Please wait.');
    }

    if (referenceNo) {
      const normalizedReference = referenceNo.toLowerCase();
      const duplicateInInvoice = sales.some((sale) =>
        sale.customerId === customerId && (sale.payments || []).some(
          (payment) => payment.status !== 'REVERSED' && payment.referenceNo?.trim().toLowerCase() === normalizedReference
        )
      );
      const duplicateInReceipts = customerPayments.some((payment) =>
        payment.status !== 'REVERSED' && payment.customerId === customerId && payment.referenceNo?.trim().toLowerCase() === normalizedReference
      );
      if (duplicateInInvoice || duplicateInReceipts) {
        throw new Error('This transaction reference is already recorded for the customer.');
      }
    }

    customerReceiptsInFlight.current.add(requestKey);
    try {
      const batch = writeBatch(db);
      const now = new Date().toISOString();
      const paymentId = createId();
      const plan = planCustomerReceipt(sales, customerId, payAmount, settlementDiscount, saleId);

      // A durable receipt ID and exact preconditions make the whole write atomic and
      // prevent stale sessions from applying the same receipt twice.
      batch.check(doc(db, 'customer_payments', paymentId), { absent: true });
      batch.set(doc(db, 'customer_payments', paymentId), {
        id: paymentId,
        userId: user.uid,
        customerId,
        customerName: cust.name,
        saleId,
        invoiceNo: saleId ? sales.find((sale) => sale.id === saleId)?.invoiceNo : undefined,
        amount: payAmount,
        settlementDiscount,
        date: payDate,
        paymentMode: (paymentMode as PaymentMethod) || 'UPI',
        referenceNo,
        notes: notesStr,
        createdAt: now,
      } as CustomerPayment);

      // General account receipts are allocated oldest-first; selected receipts remain
      // on their invoice. Overpayment stays as advance rather than inflating Paid.
      for (const allocation of plan.allocations) {
        const sale = allocation.sale;
        const currentPayments: PaymentEntry[] = [...(sale.payments || [])];
        if (allocation.paidAmount > 0) {
          currentPayments.push({
            id: `${paymentId}_${sale.id}`,
            date: payDate,
            amount: allocation.paidAmount,
            paymentMode: (paymentMode as PaymentMethod) || 'UPI',
            referenceNo,
            notes: notesStr || `Receipt from ${cust.name}`,
            createdAt: now,
          });
        }

        const currentDiscounts: DiscountEntry[] = [...(sale.settlementDiscounts || [])];
        if (allocation.settlementDiscount > 0) {
          currentDiscounts.push({
            id: `${paymentId}_discount_${sale.id}`,
            date: payDate,
            amount: allocation.settlementDiscount,
            discountType: 'FIXED',
            reason: settlementReason,
            stage: 'SETTLEMENT',
            createdAt: now,
          });
        }

        const invoicePayable = sale.finalPayable ?? sale.totalAmount;
        const newAmountPaid = (sale.amountPaid || 0) + allocation.paidAmount;
        const newSettlementDiscounts = (sale.settlementDiscountTotal || 0) + allocation.settlementDiscount;
        const newInvoiceBalance = Math.max(0, invoicePayable - newAmountPaid - newSettlementDiscounts);

        batch.check(doc(db, 'sales', sale.id), { equals: {
          amountPaid: sale.amountPaid ?? null,
          balanceDue: sale.balanceDue ?? null,
          settlementDiscountTotal: sale.settlementDiscountTotal ?? null,
          payments: sale.payments ?? null,
          settlementDiscounts: sale.settlementDiscounts ?? null,
        } });
        batch.update(doc(db, 'sales', sale.id), {
          amountPaid: newAmountPaid,
          settlementDiscountTotal: newSettlementDiscounts,
          balanceDue: newInvoiceBalance,
          paymentStatus: newInvoiceBalance <= 0 ? 'PAID' : (newAmountPaid > 0 ? 'PARTIAL' : 'UNPAID'),
          payments: currentPayments,
          settlementDiscounts: currentDiscounts,
          updatedAt: now,
        });
      }

      const currentDue = cust.balanceDue || 0;
      const surplus = Math.max(0, totalDeduction - currentDue);
      const newBalanceDue = Math.max(0, currentDue - totalDeduction);
      const newAdvance = (cust.advanceBalance || 0) + surplus;

      batch.check(doc(db, 'customers', customerId), { equals: {
        totalPaid: cust.totalPaid ?? null,
        totalDiscountsAllowed: cust.totalDiscountsAllowed ?? null,
        balanceDue: cust.balanceDue ?? null,
        advanceBalance: cust.advanceBalance ?? null,
      } });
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
    } finally {
      customerReceiptsInFlight.current.delete(requestKey);
    }
  };

  const customerLedgerSaves = useRef(new Set<string>());
  const mutateCustomerLedger = async (customerId: string, target: LedgerTarget, values: LedgerEditValues, action: 'EDIT' | 'DELETE', reason: string, requestId: string) => {
    if (!user) throw new Error('Sign in before correcting a transaction.');
    const key = `${customerId}_${target.type}_${target.id}`;
    if (customerLedgerSaves.current.has(key)) throw new Error('This transaction is already being saved.');
    customerLedgerSaves.current.add(key);
    const markerCol = target.type === 'RECEIPT' ? 'customer_payments' : 'sales';
    const markerId = target.type === 'INVOICE' || target.type === 'RECEIPT' ? target.id : target.saleId;
    const fingerprint = fingerprintSaveRequest({ customerId, target, values, action, reason: reason.trim() });
    try {
      const originalMarker = markerCol === 'sales' ? sales.find((s) => s.id === markerId) : customerPayments.find((p) => p.id === markerId);
      if (originalMarker?.ledgerSaveRequestId === requestId && originalMarker?.ledgerSaveFingerprint === fingerprint) return;
      const customer = customers.find((c) => c.id === customerId);
      if (!customer) throw new Error('Customer unavailable. Refresh and try again.');
      const now = new Date().toISOString();
      const plan = planCustomerLedgerMutation({ target, values, action, reason, sales, receipts: customerPayments, customer, now, by: user.uid });
      const batch = writeBatch(db);
      // Guard the entire customer financial snapshot, including unchanged receipts,
      // because summaries and allocations depend on all of them.
      for (const sale of sales.filter((s) => s.customerId === customerId)) batch.check(doc(db, 'sales', sale.id), { equals: sale });
      for (const payment of customerPayments.filter((p) => p.customerId === customerId)) batch.check(doc(db, 'customer_payments', payment.id), { equals: payment });
      batch.check(doc(db, 'customers', customerId), { equals: customer });
      for (const sale of plan.sales) batch.update(doc(db, 'sales', sale.id), {
        ...sale, ...(markerCol === 'sales' && sale.id === markerId ? { ledgerSaveRequestId: requestId, ledgerSaveFingerprint: fingerprint } : {}),
      });
      if (plan.receipt) batch.update(doc(db, 'customer_payments', plan.receipt.id), { ...plan.receipt, ledgerSaveRequestId: requestId, ledgerSaveFingerprint: fingerprint });
      batch.update(doc(db, 'customers', customerId), plan.customer);
      await batch.commit();
    } catch (error) {
      if ((isSaveConfirmationError(error) || String(error?.message || error).includes('changed in another session')) && markerId) {
        const confirmed = await getDoc(doc(db, markerCol, markerId));
        if (confirmed.exists() && confirmed.data()?.ledgerSaveRequestId === requestId && confirmed.data()?.ledgerSaveFingerprint === fingerprint) {
          refreshCollections(['sales', 'customer_payments', 'customers']);
          return;
        }
        throw new Error('Save confirmation was unavailable. Retry this same form to check the original request; do not create a new payment.');
      }
      throw error;
    } finally { customerLedgerSaves.current.delete(key); }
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

  const recordWage = async (data: Omit<WageRecord, 'id' | 'userId' | 'createdAt'>, requestId?: string) => {
    if (!user) throw new Error('User not authenticated');
    const worker = workers.find((candidate) => candidate.id === data.workerId);
    assertNewLabourWorkerEligible(worker || { name: data.workerName });
    const id = requestId || createId();
    const newRecord: WageRecord = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      const batch = writeBatch(db);
      batch.check(doc(db, 'wages', id), { absent: true });
      batch.set(doc(db, 'wages', id), newRecord);
      await batch.commit();
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `wages/${id}`);
      throw err;
    }
  };

  // ===================== EXPENSES =====================
  const addExpense = async (data: Omit<Expense, 'id' | 'userId' | 'createdAt'>, requestId?: string) => {
    if (!user) throw new Error('User not authenticated');
    const id = requestId || createId();
    const newExpense: Expense = {
      ...data,
      id,
      userId: user.uid,
      createdAt: new Date().toISOString(),
    };
    try {
      const batch = writeBatch(db);
      batch.check(doc(db, 'expenses', id), { absent: true });
      batch.set(doc(db, 'expenses', id), newExpense);
      await batch.commit();
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `expenses/${id}`);
      throw err;
    }
  };

  const deleteExpense = async (id: string, reason = 'Expense reversed by authorized user') => {
    if (!user) throw new Error('User not authenticated');
    const existing = expenses.find((expense) => expense.id === id);
    if (!existing) throw new Error('Expense not found. Refresh before reversing.');
    if ((existing as any).status === 'REVERSED') throw new Error('This expense is already reversed.');
    if (!reason.trim()) throw new Error('Enter a reason for the expense reversal.');
    try {
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      batch.check(doc(db, 'expenses', id), { equals: { createdAt: existing.createdAt, status: (existing as any).status ?? null } });
      batch.update(doc(db, 'expenses', id), {
        status: 'REVERSED',
        reversedAt: now,
        reversalReason: reason.trim(),
        reversedBy: user.email || user.uid,
        updatedAt: now,
      });
      await batch.commit();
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

  // Demo/sample generation and automatic starter-data setup are intentionally absent.

  // ===================== CALCULATED STATS =====================
  const stats = useMemo(() => {
    const today = getTodayDate();

    // Raw Material value
    const totalMaterialStockValue = calculateMaterialStockValue(materials);

    // Ready Box count & value
    const totalReadyBoxCount = products.reduce((acc, p) => acc + (p.currentStock || 0), 0);
    const totalReadyBoxValue = products.reduce(
      (acc, p) => acc + (p.currentStock || 0) * (p.estCost ?? 0),
      0
    );

    // Today's production pieces
    const todayProductionCount = productionBatches
      .filter((b) => (b as any).status !== 'CANCELLED' && b.date === today)
      .reduce((acc, b) => acc + (b.quantityProduced || 0), 0);

    // Today's sales amount
    const todaySalesAmount = sales
      .filter((s) => s.date === today)
      .reduce((acc, s) => acc + (s.totalAmount || 0), 0);

    // Today's expenses
    const todayExpensesAmount = expenses
      .filter((e) => (e as any).status !== 'REVERSED' && e.date === today)
      .reduce((acc, e) => acc + (e.amount || 0), 0);

    // Monthly revenue
    const currentMonth = today.substring(0, 7);
    const monthlyRevenue = sales
      .filter((s) => s.date && s.date.startsWith(currentMonth))
      .reduce((acc, s) => acc + (s.totalAmount || 0), 0);

    // Total purchases
    const totalPurchasesAmount = purchases.filter((purchase) => (purchase as any).status !== 'CANCELLED').reduce((acc, p) => acc + (p.totalAmount || 0), 0);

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

    const financialTransactions = buildFinancialTransactions({ sales, purchases, customerPayments, supplierPayments, wages, expenses });
    // Unique transaction events only; master summary fields are reconciliation comparators, never extra discounts.
    const totalPurchaseDiscountsReceived = financialTransactions
      .filter((transaction) => transaction.direction === 'DISCOUNT_RECEIVED')
      .reduce((sum, transaction) => sum + transaction.amount, 0);
    const totalSalesDiscountsAllowed = financialTransactions
      .filter((transaction) => transaction.direction === 'DISCOUNT_GIVEN')
      .reduce((sum, transaction) => sum + transaction.amount, 0);

    // Cash/bank use the same deduplicated movements as Accounting and Reports.
    // Real deficits remain visible; standalone advances and paid wages are included.
    const { cashInHand, bankBalance } = cashBankBalances(financialTransactions);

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
  }, [materials, products, productionBatches, sales, expenses, purchases, customers, suppliers, wages, customerPayments, supplierPayments]);

  return (
    <DataContext.Provider
      value={{
        materials,
        inventoryItems,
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
        recordMaterialWastage,

        addPurchase,
        updatePurchase,
        updatePurchaseBill,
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
        convertMasterItemType,
        adjustProductStock,

        addBOM,
        updateBOM,
        deleteBOM,
        saveProductWithBOM,

        recordProductionBatch,
        updateProductionBatch,
        deleteProductionBatch,
        recordSale,
        updateSale,

        addCustomer,
        updateCustomer,
        deleteCustomer,
        recordCustomerPayment,
        mutateCustomerLedger,

        addWorker,
        updateWorker,
        recordWage,

        addExpense,
        deleteExpense,

        updateBusinessProfile,

        updatePattiConversion,
        updateDefaultPattiRate,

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
