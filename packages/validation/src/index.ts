import { z } from 'zod';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const INDIAN_PHONE_REGEX = /^(\+91)?[6-9][0-9]{9}$/;
export const PINCODE_REGEX = /^[1-9][0-9]{5}$/;

export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(GSTIN_REGEX, 'Invalid 15-character GSTIN format');

export const optionalGstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((val) => val === '' || GSTIN_REGEX.test(val), {
    message: 'Invalid 15-character GSTIN format',
  })
  .optional()
  .nullable();

export const businessCategorySchema = z.enum([
  'retail',
  'wholesale',
  'clothing',
  'electronics',
  'supermarket',
  'hardware',
  'distributor',
  'manufacturing',
  'service',
  'restaurant',
]);

export const gstRegistrationTypeSchema = z.enum([
  'regular',
  'composition',
  'unregistered',
  'sez',
]);

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Business name must be at least 2 characters').max(120),
  legalName: z.string().trim().max(150).optional().nullable(),
  businessCategory: businessCategorySchema,
  gstRegistrationType: gstRegistrationTypeSchema.default('regular'),
  gstin: optionalGstinSchema,
  stateCode: z.string().trim().length(2, 'State code must be 2 digits'),
  addressLine1: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  pincode: z
    .string()
    .trim()
    .refine((v) => v === '' || PINCODE_REGEX.test(v), 'Invalid 6-digit PIN code')
    .optional()
    .nullable(),
  phone: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email('Invalid business email').optional().or(z.literal('')).nullable(),
  invoicePrefix: z.string().trim().min(1).max(12).default('TM'),
  financialYearStartMonth: z.number().int().min(1).max(12).default(4),
  defaultBranchName: z.string().trim().min(2).max(80).default('Main Branch'),
  defaultWarehouseName: z.string().trim().min(2).max(80).default('Main Warehouse'),
});

export const productInputSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required').max(160),
  sku: z.string().trim().max(64).optional().nullable(),
  barcode: z.string().trim().max(64).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid().optional().nullable(),
  brand: z.string().trim().max(80).optional().nullable(),
  hsnSac: z.string().trim().max(12).optional().nullable(),
  gstRate: z.coerce.number().min(0).max(100).default(18),
  cessRate: z.coerce.number().min(0).max(100).default(0),
  taxInclusive: z.boolean().default(false),
  purchasePrice: z.coerce.number().min(0).default(0),
  sellingPrice: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0).optional().nullable(),
  openingStock: z.coerce.number().min(0).default(0),
  minStock: z.coerce.number().min(0).default(0),
  trackInventory: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export const customerInputSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(150),
  phone: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  gstin: optionalGstinSchema,
  stateCode: z.string().trim().length(2),
  billingAddress: z.string().trim().max(400).optional().nullable(),
  shippingAddress: z.string().trim().max(400).optional().nullable(),
  creditLimit: z.coerce.number().min(0).default(0),
  openingBalance: z.coerce.number().default(0),
});

export const supplierInputSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(150),
  phone: z.string().trim().max(20).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal('')).nullable(),
  gstin: optionalGstinSchema,
  stateCode: z.string().trim().length(2),
  address: z.string().trim().max(400).optional().nullable(),
  openingBalance: z.coerce.number().default(0),
});

export const invoiceItemInputSchema = z.object({
  productId: z.string().uuid().optional().nullable(),
  description: z.string().trim().min(1, 'Item description is required').max(250),
  hsnSac: z.string().trim().max(12).optional().nullable(),
  quantity: z.coerce.number().positive('Quantity must be positive'),
  unitPrice: z.coerce.number().min(0, 'Rate cannot be negative'),
  discountType: z.enum(['percentage', 'flat']).default('flat'),
  discountValue: z.coerce.number().min(0).default(0),
  gstRate: z.coerce.number().min(0).max(100),
  cessRate: z.coerce.number().min(0).max(100).default(0),
  taxMode: z.enum(['exclusive', 'inclusive']).optional(),
});

export const createInvoiceSchema = z.object({
  branchId: z.string().uuid().optional().nullable(),
  warehouseId: z.string().uuid().optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
  invoiceType: z
    .enum(['tax_invoice', 'bill_of_supply', 'non_gst', 'proforma', 'credit_note', 'debit_note'])
    .default('tax_invoice'),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  placeOfSupplyStateCode: z.string().trim().length(2),
  taxMode: z.enum(['exclusive', 'inclusive']).default('exclusive'),
  invoiceDiscountType: z.enum(['percentage', 'flat']).default('flat'),
  invoiceDiscountValue: z.coerce.number().min(0).default(0),
  roundingMode: z.enum(['nearest_rupee', 'none', 'round_up', 'round_down']).default('nearest_rupee'),
  notes: z.string().trim().max(1000).optional().nullable(),
  termsAndConditions: z.string().trim().max(1500).optional().nullable(),
  items: z.array(invoiceItemInputSchema).min(1, 'At least one item is required'),
});

export const recordPaymentSchema = z.object({
  partyType: z.enum(['customer', 'supplier']),
  customerId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  invoiceId: z.string().uuid().optional().nullable(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other']),
  amount: z.coerce.number().positive('Payment amount must be positive'),
  reference: z.string().trim().max(100).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const createExpenseSchema = z.object({
  categoryId: z.string().uuid().optional().nullable(),
  categoryName: z.string().trim().max(80).optional().nullable(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.coerce.number().positive('Expense amount must be positive'),
  paymentMethod: z.enum(['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other']).default('cash'),
  description: z.string().trim().min(1).max(400),
  reference: z.string().trim().max(100).optional().nullable(),
});

export const inventoryAdjustmentSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  direction: z.enum(['in', 'out']),
  quantity: z.coerce.number().positive('Adjustment quantity must be positive'),
  notes: z.string().trim().min(2).max(400),
});
