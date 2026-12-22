import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BusinessCategory,
  GstRegistrationType,
  OrganizationRole,
} from '@techmithra/shared-types';

export interface LocalUser {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string;
  emailVerified: boolean;
  verificationTokenHash: string | null;
  activeOrganizationId: string | null;
  createdAt: string;
}

export interface LocalOrganization {
  id: string;
  name: string;
  legal_name: string | null;
  business_category: BusinessCategory;
  gst_registration_type: GstRegistrationType;
  gstin: string | null;
  state_code: string;
  address_line1: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  invoice_prefix: string;
  financial_year_start_month: number;
  bank_name: string | null;
  bank_account_number: string | null;
  bank_ifsc: string | null;
  upi_id: string | null;
  terms_and_conditions: string | null;
  created_at: string;
}

export interface LocalOrgMember {
  id: string;
  organization_id: string;
  user_id: string;
  role: OrganizationRole;
  is_active: boolean;
}

export interface LocalBranch {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  state_code: string;
  is_default: boolean;
}

export interface LocalWarehouse {
  id: string;
  organization_id: string;
  branch_id: string;
  name: string;
  is_default: boolean;
}

export interface LocalProduct {
  id: string;
  organization_id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  description: string | null;
  brand: string | null;
  hsn_sac: string | null;
  gst_rate: number;
  cess_rate: number;
  tax_inclusive: boolean;
  purchase_price: number;
  selling_price: number;
  mrp: number | null;
  min_stock: number;
  track_inventory: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LocalStockBalance {
  id: string;
  organization_id: string;
  product_id: string;
  warehouse_id: string;
  quantity: number;
  updated_at: string;
}

export interface LocalInventoryMovement {
  id: string;
  organization_id: string;
  product_id: string;
  warehouse_id: string;
  movement_type: string;
  quantity_delta: number;
  unit_cost: number | null;
  reference_type: string | null;
  reference_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface LocalCustomer {
  id: string;
  organization_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  state_code: string;
  billing_address: string | null;
  shipping_address: string | null;
  credit_limit: number;
  opening_balance: number;
  created_at: string;
}

export interface LocalSupplier {
  id: string;
  organization_id: string;
  name: string;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  state_code: string;
  address: string | null;
  opening_balance: number;
  created_at: string;
}

export interface LocalInvoiceSequence {
  organization_id: string;
  branch_id: string;
  financial_year: string;
  invoice_type: string;
  prefix: string;
  next_number: number;
}

export interface LocalInvoice {
  id: string;
  organization_id: string;
  branch_id: string;
  warehouse_id: string | null;
  customer_id: string | null;
  invoice_number: string | null;
  invoice_type: string;
  status: string;
  invoice_date: string;
  due_date: string | null;
  supplier_state_code: string;
  place_of_supply_state_code: string;
  is_inter_state: boolean;
  tax_mode: string;
  invoice_discount_type: string;
  invoice_discount_value: number;
  rounding_mode: string;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  round_off: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  customer_snapshot: Record<string, unknown>;
  business_snapshot: Record<string, unknown>;
  notes: string | null;
  terms_and_conditions: string | null;
  gst_engine_version: string;
  finalized_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
}

export interface LocalInvoiceItem {
  id: string;
  organization_id: string;
  invoice_id: string;
  product_id: string | null;
  line_index: number;
  description: string;
  hsn_sac: string | null;
  quantity: number;
  unit_price: number;
  discount_type: string;
  discount_value: number;
  tax_mode: string;
  gross_amount: number;
  line_discount_amount: number;
  invoice_discount_share: number;
  taxable_value: number;
  gst_rate: number;
  cess_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  total_tax_amount: number;
  line_total: number;
}

export interface LocalPurchase {
  id: string;
  organization_id: string;
  supplier_id: string | null;
  warehouse_id: string | null;
  purchase_number: string;
  supplier_invoice_number: string | null;
  purchase_date: string;
  status: string;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  total_amount: number;
  paid_amount: number;
  notes: string | null;
  created_at: string;
}

export interface LocalPayment {
  id: string;
  organization_id: string;
  party_type: 'customer' | 'supplier';
  customer_id: string | null;
  supplier_id: string | null;
  invoice_id: string | null;
  payment_date: string;
  payment_method: string;
  amount: number;
  allocated_amount: number;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface LocalExpenseCategory {
  id: string;
  organization_id: string;
  name: string;
}

export interface LocalExpense {
  id: string;
  organization_id: string;
  category_id: string | null;
  expense_date: string;
  payment_method: string;
  amount: number;
  description: string;
  reference: string | null;
  created_at: string;
}

export interface LocalStoreData {
  users: LocalUser[];
  organizations: LocalOrganization[];
  organization_users: LocalOrgMember[];
  branches: LocalBranch[];
  warehouses: LocalWarehouse[];
  products: LocalProduct[];
  stock_balances: LocalStockBalance[];
  inventory_movements: LocalInventoryMovement[];
  customers: LocalCustomer[];
  suppliers: LocalSupplier[];
  invoice_sequences: LocalInvoiceSequence[];
  invoices: LocalInvoice[];
  invoice_items: LocalInvoiceItem[];
  credit_notes: Array<{
    id: string;
    organization_id: string;
    invoice_id: string;
    note_number: string;
    reason: string;
    total_amount: number;
    created_at: string;
  }>;
  purchases: LocalPurchase[];
  payments: LocalPayment[];
  expense_categories: LocalExpenseCategory[];
  expenses: LocalExpense[];
  subscriptions: Array<{
    id: string;
    organization_id: string;
    plan_id: string;
    status: string;
  }>;
}

const DEFAULT_PLANS = [
  { id: 'free', name: 'Free', annual_price_inr: 0, max_invoices_per_month: 50, max_users: 1, max_branches: 1 },
  { id: 'starter', name: 'Starter', annual_price_inr: 999, max_invoices_per_month: 500, max_users: 3, max_branches: 1 },
  { id: 'business', name: 'Business', annual_price_inr: 1999, max_invoices_per_month: null, max_users: 10, max_branches: 5 },
  { id: 'enterprise', name: 'Enterprise', annual_price_inr: 3999, max_invoices_per_month: null, max_users: null, max_branches: null },
];

export { DEFAULT_PLANS };

function emptyStore(): LocalStoreData {
  return {
    users: [],
    organizations: [],
    organization_users: [],
    branches: [],
    warehouses: [],
    products: [],
    stock_balances: [],
    inventory_movements: [],
    customers: [],
    suppliers: [],
    invoice_sequences: [],
    invoices: [],
    invoice_items: [],
    credit_notes: [],
    purchases: [],
    payments: [],
    expense_categories: [],
    expenses: [],
    subscriptions: [],
  };
}

function getStoreFilePath(): string {
  return path.join(process.cwd(), '.local-data', 'techmithra-store.json');
}

const globalForStore = globalThis as unknown as {
  __techmithraLocalStore?: LocalStoreData;
};

export function readLocalStore(): LocalStoreData {
  if (globalForStore.__techmithraLocalStore) {
    return globalForStore.__techmithraLocalStore;
  }
  const filePath = getStoreFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as LocalStoreData;
      globalForStore.__techmithraLocalStore = { ...emptyStore(), ...parsed };
      return globalForStore.__techmithraLocalStore;
    }
  } catch {
    // Fall back to empty store if file unreadable
  }
  globalForStore.__techmithraLocalStore = emptyStore();
  return globalForStore.__techmithraLocalStore;
}

export function writeLocalStore(data: LocalStoreData): void {
  globalForStore.__techmithraLocalStore = data;
  const filePath = getStoreFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch {
    // Keep in-memory state if filesystem is read-only
  }
}

export function newUuid(): string {
  return crypto.randomUUID();
}
