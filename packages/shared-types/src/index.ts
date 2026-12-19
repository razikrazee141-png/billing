export type BusinessCategory =
  | 'retail'
  | 'wholesale'
  | 'clothing'
  | 'electronics'
  | 'supermarket'
  | 'hardware'
  | 'distributor'
  | 'manufacturing'
  | 'service'
  | 'restaurant';

export type OrganizationRole =
  | 'owner'
  | 'admin'
  | 'manager'
  | 'accountant'
  | 'salesperson'
  | 'cashier'
  | 'inventory_manager'
  | 'viewer';

export type PermissionKey =
  | 'invoice:create'
  | 'invoice:finalize'
  | 'invoice:cancel'
  | 'product:manage'
  | 'customer:manage'
  | 'supplier:manage'
  | 'purchase:manage'
  | 'inventory:manage'
  | 'payment:record'
  | 'expense:manage'
  | 'report:view_financial'
  | 'report:view_inventory'
  | 'staff:manage'
  | 'subscription:manage'
  | 'business:manage';

export type GstRegistrationType =
  | 'regular'
  | 'composition'
  | 'unregistered'
  | 'sez';

export type InvoiceType =
  | 'tax_invoice'
  | 'bill_of_supply'
  | 'non_gst'
  | 'proforma'
  | 'credit_note'
  | 'debit_note';

export type InvoiceStatus =
  | 'draft'
  | 'validated'
  | 'finalized'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export type TaxMode = 'exclusive' | 'inclusive';

export type DiscountType = 'percentage' | 'flat';

export type RoundingMode = 'nearest_rupee' | 'none' | 'round_up' | 'round_down';

export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'bank_transfer'
  | 'card'
  | 'cheque'
  | 'other';

export type InventoryMovementType =
  | 'opening_stock'
  | 'purchase_in'
  | 'sale_out'
  | 'sale_return_in'
  | 'purchase_return_out'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'transfer_out'
  | 'transfer_in';

export type SubscriptionPlanTier =
  | 'free'
  | 'starter'
  | 'business'
  | 'enterprise';

export type InvoiceTemplateStyle =
  | 'modern'
  | 'minimal'
  | 'professional'
  | 'retail'
  | 'wholesale'
  | 'custom';

export interface IndianState {
  code: string;
  name: string;
  isUnionTerritory: boolean;
}

export interface Organization {
  id: string;
  name: string;
  legalName: string | null;
  businessCategory: BusinessCategory;
  gstRegistrationType: GstRegistrationType;
  gstin: string | null;
  pan: string | null;
  stateCode: string;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  logoUrl: string | null;
  invoicePrefix: string;
  financialYearStartMonth: number;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  upiId: string | null;
  termsAndConditions: string | null;
  createdAt: string;
}

export interface Branch {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address: string | null;
  stateCode: string;
  isDefault: boolean;
}

export interface Warehouse {
  id: string;
  organizationId: string;
  branchId: string;
  name: string;
  isDefault: boolean;
}

export interface Product {
  id: string;
  organizationId: string;
  categoryId: string | null;
  unitId: string | null;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  brand: string | null;
  hsnSac: string | null;
  gstRate: number;
  cessRate: number;
  taxInclusive: boolean;
  purchasePrice: number;
  sellingPrice: number;
  mrp: number | null;
  minStock: number;
  trackInventory: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  organizationId: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  stateCode: string;
  billingAddress: string | null;
  shippingAddress: string | null;
  creditLimit: number;
  openingBalance: number;
  createdAt: string;
}

export interface Supplier {
  id: string;
  organizationId: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  stateCode: string;
  address: string | null;
  openingBalance: number;
  createdAt: string;
}

export interface Invoice {
  id: string;
  organizationId: string;
  branchId: string;
  warehouseId: string | null;
  customerId: string | null;
  invoiceNumber: string | null;
  invoiceType: InvoiceType;
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate: string | null;
  placeOfSupplyStateCode: string;
  isInterState: boolean;
  taxMode: TaxMode;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  roundOff: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  notes: string | null;
  termsAndConditions: string | null;
  finalizedAt: string | null;
  createdAt: string;
}
