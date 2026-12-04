export type UnitType = 'KG' | 'SHEET' | 'ROLL' | 'PCS' | 'PACKET' | 'LTR' | 'METER' | 'BUNDLE' | 'BOX' | 'DOZEN' | string;

export type MaterialCategory =
  | 'PATTI'
  | 'FOLDING'
  | 'BOTTOM'
  | 'BOARD'
  | 'PAPER'
  | 'GLUE'
  | 'FILM'
  | 'FOIL'
  | 'RIBBON'
  | 'ACCESSORIES'
  | 'SWEET_BOX'
  | 'OTHER';

export interface Material {
  id: string;
  userId: string;
  name: string;
  nameHindi?: string;
  category: MaterialCategory;
  unit: UnitType;
  currentStock: number;
  minStockAlert: number;
  avgRate: number; // in INR
  purchaseRate?: number; // Configurable default purchase price
  sellingRate?: number; // Configurable default selling price if applicable
  isActive?: boolean; // Active or deactivated status
  createdAt: string;
  updatedAt?: string;

  // Advanced Patti & Convertible Inventory fields
  isPatti?: boolean;
  pattiCategory?: '5_KG_PATTI' | '2_KG_PATTI' | '1_KG_PATTI' | 'HALF_KG_PATTI' | 'QUARTER_KG_PATTI' | 'UNALLOCATED_PATTI' | string;
  piecesPerKg?: number; // Configurable pieces per 1 KG
  ratePerKg?: number; // Default purchase rate per KG in INR
  ratePerPiece?: number; // Equivalent rate per piece: ratePerKg / piecesPerKg
  currentStockKg?: number; // Dual stock tracking: Equivalent in KG
  currentStockPcs?: number; // Dual stock tracking: Equivalent in PCS
  materialRole?: 'BOTTOM' | 'FOLDING' | 'PATTI' | 'GENERAL';
  isUnallocatedPatti?: boolean; // General unallocated raw Patti bought by KG
}

export interface PattiCategoryConfig {
  id: string;
  key: '5_KG_PATTI' | '2_KG_PATTI' | '1_KG_PATTI' | 'HALF_KG_PATTI' | 'QUARTER_KG_PATTI' | 'UNALLOCATED_PATTI' | string;
  name: string;
  nameHindi: string;
  defaultPiecesPerKg?: number; // Configurable pieces per 1 KG (optional, configured by user)
  defaultRatePerKg: number; // Common default purchase price per KG (e.g. ₹180/kg)
  materialId?: string; // Linked material ID in materials collection
}

export type PaymentMethod = 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';

export interface CustomerTransactionAudit {
  action: 'EDIT' | 'DELETE';
  at: string;
  by: string;
  reason: string;
  previous: Record<string, unknown>;
}

export interface CustomerTransactionFields {
  customerPaymentId?: string;
  status?: 'ACTIVE' | 'REVERSED';
  description?: string;
  auditHistory?: CustomerTransactionAudit[];
  updatedAt?: string;
}

export interface PaymentEntry extends CustomerTransactionFields {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  paymentMode: PaymentMethod;
  referenceNo?: string; // UTR / UPI Ref / Cheque No / Txn ID
  notes?: string;
  supplierPaymentId?: string; // Stable link to the supplier_payments source entry
  createdAt: string;
}

export interface DiscountEntry extends CustomerTransactionFields {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  percentage?: number;
  reason?: string;
  notes?: string;
  stage: 'BILL_LEVEL' | 'ITEM_LEVEL' | 'SETTLEMENT';
  supplierPaymentId?: string; // Stable link to the supplier_payments source entry
  createdAt: string;
}

export interface Supplier {
  id: string;
  userId: string;
  name: string;
  location?: string;
  phone?: string;
  gstin?: string;
  openingBalance?: number; // Opening balance / शुरुआती बकाया
  totalPurchased: number; // Final payable sum
  totalPaid: number; // Actual cash/bank transferred
  balanceDue: number; // बकाया / उधारी
  totalDiscountsReceived?: number; // Total purchase discounts obtained
  advanceBalance?: number; // Overpayment recorded as advance
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SupplierPaymentAudit {
  action: 'EDIT' | 'CORRECTION' | 'REVERSAL' | 'DELETION';
  timestamp: string;
  previousAmount: number;
  newAmount: number;
  previousMode: string;
  newMode: string;
  previousDate?: string;
  newDate?: string;
  previousReferenceNo?: string;
  newReferenceNo?: string;
  previousPurchaseId?: string;
  newPurchaseId?: string;
  previousNotes?: string;
  newNotes?: string;
  reason: string;
  editedBy?: string;
}

export interface SupplierPayment {
  id: string;
  userId: string;
  supplierId: string;
  supplierName: string;
  purchaseId?: string;
  billNo?: string;
  amount: number;
  settlementDiscount?: number; // Discount conceded by supplier on settlement
  date: string; // YYYY-MM-DD
  paymentMode: PaymentMethod;
  referenceNo?: string;
  notes?: string;
  allocatedBills?: Array<{
    purchaseId: string;
    billNo?: string;
    allocatedAmount: number;
    settlementDiscount?: number;
  }>;
  isAdvance?: boolean;
  auditTrail?: SupplierPaymentAudit[];
  status?: 'ACTIVE' | 'REVERSED' | 'CORRECTED';
  createdAt: string;
  updatedAt?: string;
}

export interface PurchaseItem {
  materialId: string;
  materialName: string;
  quantity: number;
  unit: UnitType | string;
  rate: number;
  amount: number;
  itemDiscount?: number; // Optional item-specific discount
  itemDiscountType?: 'FIXED' | 'PERCENTAGE';
  itemDiscountPercent?: number;
  lineTotal?: number; // amount - (itemDiscount || 0)
  isPatti?: boolean;
  pattiCategory?: string;
  isUnallocatedPatti?: boolean;
  itemType?: 'MATERIAL' | 'BOX';
  isReadyMade?: boolean;
}

export interface Purchase {
  id: string;
  userId: string;
  billNo?: string;
  date: string; // YYYY-MM-DD
  vendorName: string;
  supplierId?: string;
  materialId?: string;
  materialName?: string;
  quantity?: number;
  unit?: UnitType | string;
  rate?: number; // per unit in INR
  taxPercent: number; // GST 0, 5, 12, 18%
  subtotal?: number;
  
  // Advanced Discount & Surcharge architecture
  grossAmount?: number; // Raw sum before any discount
  itemDiscountTotal?: number; // Sum of line-item discounts
  billDiscount?: number; // Bill-level discount amount in INR
  billDiscountType?: 'FIXED' | 'PERCENTAGE';
  billDiscountPercent?: number;
  totalDiscount?: number; // Combined item + bill discount
  additionalCharges?: number; // Freight, Tempo, Transport, Labour loading
  additionalChargesNotes?: string;
  finalPayable?: number; // Gross - TotalDiscount + AdditionalCharges
  
  totalAmount: number; // Kept for backward compatibility (= finalPayable)
  amountPaid: number; // Sum of all actual payments
  balanceDue: number; // Outstanding remaining
  settlementDiscountTotal?: number; // Discounts availed during post-bill settlements
  
  paymentStatus: 'PAID' | 'PARTIAL' | 'CREDIT';
  paymentMode?: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER' | 'CREDIT' | 'SPLIT';
  paymentReference?: string;
  notes?: string;
  items?: PurchaseItem[]; // Line items for multi-item purchase bills
  payments?: PaymentEntry[]; // Multi-payment transaction history
  settlementDiscounts?: DiscountEntry[]; // Settlement discounts log
  createdAt: string;

  // Patti & Dual-Unit Purchase tracking
  isPattiPurchase?: boolean;
  purchaseUnit?: 'KG' | 'PCS' | UnitType;
  piecesPerKgUsed?: number; // Actual batch yield conversion rate
  secondaryQuantity?: number; // Equivalent in PCS if bought in KG, or KG if bought in PCS
  secondaryUnit?: 'KG' | 'PCS' | UnitType;
  ratePerKg?: number;
  ratePerPiece?: number;
}

export type BoxSize = '2 KG' | '1 KG' | '1/2 KG' | '1/4 KG' | '500g' | '1kg' | '2kg' | '250g' | '100g' | 'Custom' | string;

export interface Product {
  id: string;
  userId: string;
  name: string;
  nameHindi?: string;
  size: BoxSize | string;
  category: 'KAJU_KATLI' | 'MITHAI_MIX' | 'LADOO' | 'DRY_FRUIT' | 'WEDDING_GIFT' | 'FANCY_RIGID' | 'WINDOW_BOX' | 'SWEET_BOX' | 'OTHER';
  productCode?: string; // SKU / Product Code
  sellingUnit?: string; // Default 'PCS'
  isActive?: boolean; // Active / Inactive status
  currentStock: number; // in pieces
  minStockAlert: number; // in pieces
  salePrice: number; // default selling price per piece
  estCost: number; // estimated production cost per piece
  hsnCode?: string;
  bomId?: string;
  sourcingType?: 'MANUFACTURED' | 'READY_MADE';
  createdAt: string;
  updatedAt?: string;

  // Dynamic BOM component mapping
  bottomMaterialId?: string;
  bottomQty?: number;
  foldingMaterialId?: string;
  foldingQty?: number;
  pattiMaterialId?: string;
  pattiQty?: number;
}

export interface BOMItem {
  materialId: string;
  materialName: string;
  unit: UnitType;
  quantityNeeded: number; // for the base batch (e.g. per 1000 boxes or 1 box)
  unitCost: number; // estimated material rate
  role?: 'BOTTOM' | 'FOLDING' | 'PATTI' | 'OTHER';
}

export interface BOM {
  id: string;
  userId: string;
  boxName: string;
  productId: string;
  batchBaseQty: number; // 1 box or 1000 boxes
  items: BOMItem[];
  labourCostPerUnit: number; // per single box
  printingCostPerUnit: number; // per single box
  estimatedCostPerUnit: number; // total calculated cost per single box
  createdAt: string;
  updatedAt?: string;

  // Dynamic 3-Piece Material Recipe Mapping
  bottomItem?: {
    materialId: string;
    materialName: string;
    quantity: number; // e.g. 1 PCS
  };
  foldingItem?: {
    materialId: string;
    materialName: string;
    quantity: number; // e.g. 1 PCS
  };
  pattiItem?: {
    materialId: string;
    materialName: string;
    quantity: number; // e.g. 1 PCS
  };
}

export interface ProductionLine {
  id: string;
  productionBatchId?: string;
  productId: string;
  productName: string;
  quantityProduced: number;
  bomId?: string;
  karigarId?: string;
  karigarName?: string;
  labourRatePerUnit?: number;
  totalLabourCost: number;
  totalMaterialCost: number;
  unitCost: number;
  materialsConsumed?: { materialId: string; materialName: string; quantity: number; unit: string; role?: string }[];
}

export interface ProductionBatch {
  id: string;
  userId: string;
  batchNumber: string;
  date: string; // YYYY-MM-DD
  productId: string;
  productName: string;
  quantityProduced: number; // pieces produced
  bomId?: string;
  karigarId?: string;
  karigarName?: string;
  labourRatePerUnit?: number; // product/BOM rate frozen when this batch was saved
  totalLabourCost: number;
  totalMaterialCost: number;
  unitCost: number; // per box
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  lines?: ProductionLine[]; // absent on historical single-product batches
  editHistory?: { editedAt: string; previous: { date: string; productId: string; productName: string; quantityProduced: number; karigarId?: string; karigarName?: string } }[];

  // Consumed materials audit log for this batch
  materialsConsumed?: {
    materialId: string;
    materialName: string;
    quantity: number;
    unit: string;
    role?: string;
  }[];
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  rate: number;
  total: number;
  itemDiscount?: number; // Optional item-specific discount
  lineTotal?: number; // total - (itemDiscount || 0)
}

export interface CustomerPayment extends CustomerTransactionFields {
  id: string;
  userId: string;
  customerId: string;
  customerName: string;
  saleId?: string;
  invoiceNo?: string;
  amount: number;
  settlementDiscount?: number; // Discount granted to customer on settlement
  settlementReason?: string;
  date: string; // YYYY-MM-DD
  paymentMode: PaymentMethod;
  referenceNo?: string;
  notes?: string;
  createdAt: string;
}

export interface SaleEditHistoryEntry {
  id: string;
  editedAt: string;
  reason: string;
  changes: Array<{ field: string; previous: unknown; current: unknown }>;
}

export interface Sale {
  id: string;
  userId: string;
  invoiceNo: string;
  date: string; // YYYY-MM-DD
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  items: SaleItem[];
  subtotal: number;
  
  // Advanced Discount & Surcharge architecture
  grossAmount?: number; // Raw sum before discount
  itemDiscountTotal?: number; // Total line item discounts
  billDiscount?: number; // Bill-level discount amount in INR
  billDiscountType?: 'FIXED' | 'PERCENTAGE';
  billDiscountPercent?: number;
  totalDiscount?: number; // Combined item + bill discount
  additionalCharges?: number; // Delivery / Freight / Packaging charges
  additionalChargesNotes?: string;
  finalPayable?: number; // Gross - TotalDiscount + AdditionalCharges
  
  discount: number; // Kept for backward compatibility
  taxPercent?: number;
  taxAmount: number;
  totalAmount: number; // Final invoice total
  amountPaid: number;
  balanceDue: number;
  settlementDiscountTotal?: number; // Settlement discounts logged on receipt
  
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER' | 'CREDIT' | 'SPLIT';
  paymentStatus: 'PAID' | 'PARTIAL' | 'UNPAID';
  paymentReference?: string;
  notes?: string;
  ledgerDescription?: string;
  ledgerTransactionHistory?: CustomerTransactionAudit[];
  payments?: PaymentEntry[]; // Multi-payment transaction logs
  settlementDiscounts?: DiscountEntry[]; // Settlement discounts logs
  editHistory?: SaleEditHistoryEntry[];
  saveRequestId?: string;
  saveRequestFingerprint?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  userId: string;
  name: string;
  shopName?: string;
  phone: string;
  city?: string;
  address?: string;
  gstin?: string;
  totalBilled: number; // Gross / billed sum
  totalPaid: number; // Actual cash/bank received
  balanceDue: number; // उधारी / Remaining dues
  totalDiscountsAllowed?: number; // Total sales discounts given
  advanceBalance?: number; // Overpayment recorded as advance
  createdAt: string;
  updatedAt?: string;
}

export interface Worker {
  id: string;
  userId: string;
  name: string;
  role: 'DIE_CUTTER' | 'PASTING_MASTER' | 'SCREEN_PRINTER' | 'BOX_FOLDER' | 'PACKER' | 'SUPERVISOR' | 'HELPER';
  phone: string;
  wageType: 'DAILY' | 'PIECE_RATE' | 'MONTHLY';
  rate: number; // e.g. daily rate or piece rate per 1000 boxes
  active: boolean;
  createdAt: string;
}

export interface WageRecord {
  id: string;
  userId: string;
  workerId: string;
  workerName: string;
  date: string; // YYYY-MM-DD
  type: 'WAGE_PAYMENT' | 'ADVANCE' | 'ATTENDANCE_DAY' | 'BONUS';
  amount: number;
  status: 'PAID' | 'PENDING';
  paymentMode?: PaymentMethod;
  remarks?: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  category: 'RENT' | 'ELECTRICITY' | 'TRANSPORT_TEMPO' | 'MAINTENANCE' | 'TEA_SNACKS' | 'DIES_PRINTING' | 'PACKAGING_MATERIALS' | 'MISCELLANEOUS';
  title: string;
  amount: number;
  paymentMode: 'CASH' | 'UPI' | 'BANK_TRANSFER';
  paidTo?: string;
  notes?: string;
  status?: 'ACTIVE' | 'REVERSED';
  reversedAt?: string;
  reversalReason?: string;
  reversedBy?: string;
  updatedAt?: string;
  createdAt: string;
}

export interface StockLedger {
  id: string;
  userId: string;
  itemType: 'MATERIAL' | 'BOX';
  itemId: string;
  itemName: string;
  date: string; // YYYY-MM-DD
  type: 'IN' | 'OUT' | 'ADJUSTMENT';
  quantity: number;
  unit: string;
  balanceAfter: number;
  referenceNo?: string;
  productionBatchId?: string; // stable source batch for production and reversal movements
  saleId?: string; // stable source invoice for sales and edit corrections
  notes?: string;
  createdAt: string;
  movementType?: 'MATERIAL_WASTAGE';
  materialCategory?: 'BOTTOM' | 'FOLDING' | 'PATTI';
  boxSize?: string;
  enteredQuantity?: number;
  enteredUnit?: string;
  wastageReason?: string;
  wastageRemarks?: string;
  piecesPerKgUsed?: number;
}

export interface BusinessProfile {
  id: string;
  userId: string;
  businessName: string;
  tagline?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  gstin?: string;
  bankName?: string;
  accountNo?: string;
  ifsc?: string;
  upiId?: string;
  updatedAt?: string;

  // Default Patti Rate per KG across all sizes
  defaultPattiRatePerKg?: number;
  logoUrl?: string;
}

export type ActiveTab =
  | 'dashboard'
  | 'product_master'
  | 'purchases'
  | 'suppliers'
  | 'opening_stock'
  | 'material_stock'
  | 'patti_master'
  | 'production'
  | 'bom'
  | 'box_stock'
  | 'sales'
  | 'customers'
  | 'wages'
  | 'expenses'
  | 'accounting'
  | 'reports'
  | 'settings';
