import type {
  IndianState,
  InvoiceStatus,
  OrganizationRole,
  PermissionKey,
} from '@techmithra/shared-types';

export const INDIAN_STATES: readonly IndianState[] = [
  { code: '01', name: 'Jammu and Kashmir', isUnionTerritory: true },
  { code: '02', name: 'Himachal Pradesh', isUnionTerritory: false },
  { code: '03', name: 'Punjab', isUnionTerritory: false },
  { code: '04', name: 'Chandigarh', isUnionTerritory: true },
  { code: '05', name: 'Uttarakhand', isUnionTerritory: false },
  { code: '06', name: 'Haryana', isUnionTerritory: false },
  { code: '07', name: 'Delhi', isUnionTerritory: true },
  { code: '08', name: 'Rajasthan', isUnionTerritory: false },
  { code: '09', name: 'Uttar Pradesh', isUnionTerritory: false },
  { code: '10', name: 'Bihar', isUnionTerritory: false },
  { code: '11', name: 'Sikkim', isUnionTerritory: false },
  { code: '12', name: 'Arunachal Pradesh', isUnionTerritory: false },
  { code: '13', name: 'Nagaland', isUnionTerritory: false },
  { code: '14', name: 'Manipur', isUnionTerritory: false },
  { code: '15', name: 'Mizoram', isUnionTerritory: false },
  { code: '16', name: 'Tripura', isUnionTerritory: false },
  { code: '17', name: 'Meghalaya', isUnionTerritory: false },
  { code: '18', name: 'Assam', isUnionTerritory: false },
  { code: '19', name: 'West Bengal', isUnionTerritory: false },
  { code: '20', name: 'Jharkhand', isUnionTerritory: false },
  { code: '21', name: 'Odisha', isUnionTerritory: false },
  { code: '22', name: 'Chhattisgarh', isUnionTerritory: false },
  { code: '23', name: 'Madhya Pradesh', isUnionTerritory: false },
  { code: '24', name: 'Gujarat', isUnionTerritory: false },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', isUnionTerritory: true },
  { code: '27', name: 'Maharashtra', isUnionTerritory: false },
  { code: '29', name: 'Karnataka', isUnionTerritory: false },
  { code: '30', name: 'Goa', isUnionTerritory: false },
  { code: '31', name: 'Lakshadweep', isUnionTerritory: true },
  { code: '32', name: 'Kerala', isUnionTerritory: false },
  { code: '33', name: 'Tamil Nadu', isUnionTerritory: false },
  { code: '34', name: 'Puducherry', isUnionTerritory: true },
  { code: '35', name: 'Andaman and Nicobar Islands', isUnionTerritory: true },
  { code: '36', name: 'Telangana', isUnionTerritory: false },
  { code: '37', name: 'Andhra Pradesh', isUnionTerritory: false },
  { code: '38', name: 'Ladakh', isUnionTerritory: true },
  { code: '97', name: 'Other Territory', isUnionTerritory: true },
] as const;

export function getStateName(code: string): string {
  return INDIAN_STATES.find((s) => s.code === code)?.name ?? `State ${code}`;
}

export function extractStateCodeFromGstin(gstin: string | null | undefined): string | null {
  if (!gstin) return null;
  const normalized = gstin.trim().toUpperCase();
  if (normalized.length < 2) return null;
  const prefix = normalized.slice(0, 2);
  return INDIAN_STATES.some((s) => s.code === prefix) ? prefix : null;
}

/**
 * Returns Indian financial year label (e.g., "2026-27") for a given date.
 */
export function getIndianFinancialYear(dateInput: Date | string = new Date(), fyStartMonth = 4): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const startYear = month >= fyStartMonth ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export function formatINR(value: number | string): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const tens = TENS[Math.floor(n / 10)] ?? '';
  const ones = ONES[n % 10] ?? '';
  return ones ? `${tens} ${ones}` : tens;
}

function integerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const remainder = n % 100;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred] ?? ''} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));

  return parts.join(' ').trim();
}

export function amountInWordsINR(amount: number | string): string {
  const num = Math.abs(typeof amount === 'string' ? Number(amount) : amount);
  if (!Number.isFinite(num)) return 'Zero Rupees Only';
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  const rupeePart = `${integerToIndianWords(rupees)} ${rupees === 1 ? 'Rupee' : 'Rupees'}`;
  if (paise > 0) {
    return `${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `${rupeePart} Only`;
}

export const ROLE_PERMISSIONS: Record<OrganizationRole, readonly PermissionKey[]> = {
  owner: [
    'invoice:create',
    'invoice:finalize',
    'invoice:cancel',
    'product:manage',
    'customer:manage',
    'supplier:manage',
    'purchase:manage',
    'inventory:manage',
    'payment:record',
    'expense:manage',
    'report:view_financial',
    'report:view_inventory',
    'staff:manage',
    'subscription:manage',
    'business:manage',
  ],
  admin: [
    'invoice:create',
    'invoice:finalize',
    'invoice:cancel',
    'product:manage',
    'customer:manage',
    'supplier:manage',
    'purchase:manage',
    'inventory:manage',
    'payment:record',
    'expense:manage',
    'report:view_financial',
    'report:view_inventory',
    'staff:manage',
    'business:manage',
  ],
  manager: [
    'invoice:create',
    'invoice:finalize',
    'product:manage',
    'customer:manage',
    'supplier:manage',
    'purchase:manage',
    'inventory:manage',
    'payment:record',
    'expense:manage',
    'report:view_financial',
    'report:view_inventory',
  ],
  accountant: [
    'invoice:create',
    'invoice:finalize',
    'customer:manage',
    'supplier:manage',
    'purchase:manage',
    'payment:record',
    'expense:manage',
    'report:view_financial',
    'report:view_inventory',
  ],
  salesperson: [
    'invoice:create',
    'invoice:finalize',
    'customer:manage',
    'payment:record',
  ],
  cashier: [
    'invoice:create',
    'invoice:finalize',
    'customer:manage',
    'payment:record',
  ],
  inventory_manager: [
    'product:manage',
    'supplier:manage',
    'purchase:manage',
    'inventory:manage',
    'report:view_inventory',
  ],
  viewer: [
    'report:view_financial',
    'report:view_inventory',
  ],
};

export function hasPermission(role: OrganizationRole, permission: PermissionKey): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isInvoiceMutable(status: InvoiceStatus): boolean {
  return status === 'draft' || status === 'validated';
}
