import Decimal from 'decimal.js';
import type {
  DiscountType,
  InvoiceType,
  RoundingMode,
  TaxMode,
} from '@techmithra/shared-types';

// Configure high-precision decimal arithmetic globally for GST calculations
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export const GST_ENGINE_VERSION = '1.0.0';

export interface GstLineInput {
  id?: string;
  productId?: string | null;
  description: string;
  hsnSac?: string | null;
  quantity: number | string;
  unitPrice: number | string;
  discountType?: DiscountType;
  discountValue?: number | string;
  gstRate: number | string;
  cessRate?: number | string;
  taxMode?: TaxMode;
}

export interface GstInvoiceInput {
  invoiceType: InvoiceType;
  supplierStateCode: string;
  placeOfSupplyStateCode: string;
  defaultTaxMode?: TaxMode;
  invoiceDiscountType?: DiscountType;
  invoiceDiscountValue?: number | string;
  roundingMode?: RoundingMode;
  isSezSupply?: boolean;
  items: GstLineInput[];
}

export interface GstLineBreakdown {
  index: number;
  id?: string;
  productId?: string | null;
  description: string;
  hsnSac: string | null;
  quantity: string;
  unitPrice: string;
  taxMode: TaxMode;
  grossAmount: string;
  lineDiscountAmount: string;
  invoiceDiscountShare: string;
  taxableValue: string;
  gstRate: string;
  cessRate: string;
  cgstRate: string;
  sgstRate: string;
  igstRate: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  cessAmount: string;
  totalTaxAmount: string;
  lineTotal: string;
}

export interface GstHsnSummaryRow {
  hsnSac: string;
  gstRate: string;
  taxableValue: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  cessAmount: string;
  totalTaxAmount: string;
}

export interface GstCalculationResult {
  engineVersion: string;
  invoiceType: InvoiceType;
  isInterState: boolean;
  isGstApplicable: boolean;
  supplierStateCode: string;
  placeOfSupplyStateCode: string;
  roundingMode: RoundingMode;
  subtotalBeforeDiscounts: string;
  lineDiscountTotal: string;
  invoiceDiscountTotal: string;
  totalDiscountAmount: string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  cessAmount: string;
  totalTaxAmount: string;
  preRoundTotal: string;
  roundOff: string;
  grandTotal: string;
  lines: GstLineBreakdown[];
  hsnSummary: GstHsnSummaryRow[];
}

function toDec(value: number | string | undefined | null): Decimal {
  if (value === undefined || value === null || value === '') {
    return new Decimal(0);
  }
  const d = new Decimal(value);
  if (!d.isFinite()) {
    throw new Error(`Invalid numeric value: ${String(value)}`);
  }
  return d;
}

function round2(value: Decimal): Decimal {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function fmt2(value: Decimal): string {
  return round2(value).toFixed(2);
}

function fmtQty(value: Decimal): string {
  // Preserve up to 4 decimals without trailing zeros beyond 2 if whole
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toString();
}

export function isGstApplicableForInvoiceType(invoiceType: InvoiceType): boolean {
  return invoiceType !== 'bill_of_supply' && invoiceType !== 'non_gst';
}

export function determineInterState(
  supplierStateCode: string,
  placeOfSupplyStateCode: string,
  isSezSupply = false,
): boolean {
  if (isSezSupply) return true;
  const sup = supplierStateCode.trim();
  const pos = placeOfSupplyStateCode.trim();
  if (!sup || !pos) {
    throw new Error('Supplier state code and place of supply state code are required.');
  }
  return sup !== pos;
}

function applyRounding(amount: Decimal, mode: RoundingMode): { rounded: Decimal; roundOff: Decimal } {
  let rounded: Decimal;
  switch (mode) {
    case 'none':
      rounded = round2(amount);
      break;
    case 'round_up':
      rounded = amount.ceil();
      break;
    case 'round_down':
      rounded = amount.floor();
      break;
    case 'nearest_rupee':
    default:
      rounded = amount.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      break;
  }
  const roundOff = round2(rounded.minus(amount));
  return { rounded: round2(rounded), roundOff };
}

/**
 * Computes authoritative Indian GST invoice totals using Decimal arithmetic.
 * All intermediate calculations preserve high precision; monetary fields are rounded HALF_UP to 2 decimals.
 */
export function calculateGstInvoice(input: GstInvoiceInput): GstCalculationResult {
  if (!input.items || input.items.length === 0) {
    throw new Error('At least one line item is required for GST calculation.');
  }

  const isGstApplicable = isGstApplicableForInvoiceType(input.invoiceType);
  const isInterState = determineInterState(
    input.supplierStateCode,
    input.placeOfSupplyStateCode,
    Boolean(input.isSezSupply),
  );
  const defaultTaxMode: TaxMode = input.defaultTaxMode ?? 'exclusive';
  const roundingMode: RoundingMode = input.roundingMode ?? 'nearest_rupee';

  interface WorkingLine {
    index: number;
    raw: GstLineInput;
    qty: Decimal;
    unitPrice: Decimal;
    taxMode: TaxMode;
    gstRate: Decimal;
    cessRate: Decimal;
    grossAmount: Decimal;
    lineDiscountAmount: Decimal;
    baseBeforeInvoiceDiscount: Decimal;
  }

  const workingLines: WorkingLine[] = input.items.map((item, index) => {
    const qty = toDec(item.quantity);
    const unitPrice = toDec(item.unitPrice);
    if (qty.lte(0)) {
      throw new Error(`Line ${index + 1}: quantity must be greater than zero.`);
    }
    if (unitPrice.lt(0)) {
      throw new Error(`Line ${index + 1}: unitPrice cannot be negative.`);
    }

    const taxMode: TaxMode = item.taxMode ?? defaultTaxMode;
    const gstRate = isGstApplicable ? toDec(item.gstRate) : new Decimal(0);
    const cessRate = isGstApplicable ? toDec(item.cessRate) : new Decimal(0);
    if (gstRate.lt(0) || gstRate.gt(100) || cessRate.lt(0) || cessRate.gt(100)) {
      throw new Error(`Line ${index + 1}: tax rates must be between 0 and 100.`);
    }

    const rawGross = qty.times(unitPrice);
    const discountType: DiscountType = item.discountType ?? 'flat';
    const discountVal = toDec(item.discountValue);
    if (discountVal.lt(0)) {
      throw new Error(`Line ${index + 1}: discount cannot be negative.`);
    }

    let lineDiscount =
      discountType === 'percentage'
        ? rawGross.times(discountVal).div(100)
        : discountVal;

    if (lineDiscount.gt(rawGross)) {
      throw new Error(`Line ${index + 1}: line discount exceeds gross line amount.`);
    }

    const netEntered = rawGross.minus(lineDiscount);
    const combinedRate = gstRate.plus(cessRate);

    let grossBase: Decimal;
    let discountBase: Decimal;
    let baseBeforeInvoiceDiscount: Decimal;

    if (taxMode === 'inclusive' && combinedRate.gt(0)) {
      const divisor = new Decimal(1).plus(combinedRate.div(100));
      grossBase = rawGross.div(divisor);
      baseBeforeInvoiceDiscount = netEntered.div(divisor);
      discountBase = grossBase.minus(baseBeforeInvoiceDiscount);
    } else {
      grossBase = rawGross;
      discountBase = lineDiscount;
      baseBeforeInvoiceDiscount = netEntered;
    }

    return {
      index,
      raw: item,
      qty,
      unitPrice,
      taxMode,
      gstRate,
      cessRate,
      grossAmount: grossBase,
      lineDiscountAmount: discountBase,
      baseBeforeInvoiceDiscount,
    };
  });

  const totalBaseBeforeInvoiceDiscount = workingLines.reduce(
    (acc, line) => acc.plus(line.baseBeforeInvoiceDiscount),
    new Decimal(0),
  );

  // Invoice-level discount distributed proportionally across lines by taxable base
  const invDiscountType: DiscountType = input.invoiceDiscountType ?? 'flat';
  const invDiscountVal = toDec(input.invoiceDiscountValue);
  if (invDiscountVal.lt(0)) {
    throw new Error('Invoice discount cannot be negative.');
  }

  let totalInvoiceDiscount =
    invDiscountType === 'percentage'
      ? totalBaseBeforeInvoiceDiscount.times(invDiscountVal).div(100)
      : invDiscountVal;

  if (totalInvoiceDiscount.gt(totalBaseBeforeInvoiceDiscount)) {
    throw new Error('Invoice discount cannot exceed total taxable subtotal.');
  }
  totalInvoiceDiscount = round2(totalInvoiceDiscount);

  let allocatedInvoiceDiscount = new Decimal(0);
  const breakdowns: GstLineBreakdown[] = [];

  let subtotalBeforeDiscounts = new Decimal(0);
  let lineDiscountTotal = new Decimal(0);
  let taxableAmountSum = new Decimal(0);
  let cgstSum = new Decimal(0);
  let sgstSum = new Decimal(0);
  let igstSum = new Decimal(0);
  let cessSum = new Decimal(0);

  const hsnMap = new Map<
    string,
    {
      hsnSac: string;
      gstRate: Decimal;
      taxableValue: Decimal;
      cgstAmount: Decimal;
      sgstAmount: Decimal;
      igstAmount: Decimal;
      cessAmount: Decimal;
    }
  >();

  workingLines.forEach((line, idx) => {
    let invoiceDiscountShare = new Decimal(0);
    if (totalInvoiceDiscount.gt(0) && totalBaseBeforeInvoiceDiscount.gt(0)) {
      if (idx === workingLines.length - 1) {
        invoiceDiscountShare = totalInvoiceDiscount.minus(allocatedInvoiceDiscount);
      } else {
        invoiceDiscountShare = round2(
          totalInvoiceDiscount
            .times(line.baseBeforeInvoiceDiscount)
            .div(totalBaseBeforeInvoiceDiscount),
        );
        allocatedInvoiceDiscount = allocatedInvoiceDiscount.plus(invoiceDiscountShare);
      }
    }

    const taxableValue = round2(line.baseBeforeInvoiceDiscount.minus(invoiceDiscountShare));
    const grossRounded = round2(line.grossAmount);
    const lineDiscountRounded = round2(line.lineDiscountAmount);

    let cgstRate = new Decimal(0);
    let sgstRate = new Decimal(0);
    let igstRate = new Decimal(0);
    let cgstAmount = new Decimal(0);
    let sgstAmount = new Decimal(0);
    let igstAmount = new Decimal(0);

    if (isGstApplicable && line.gstRate.gt(0)) {
      if (isInterState) {
        igstRate = line.gstRate;
        igstAmount = round2(taxableValue.times(igstRate).div(100));
      } else {
        cgstRate = line.gstRate.div(2);
        sgstRate = line.gstRate.div(2);
        cgstAmount = round2(taxableValue.times(cgstRate).div(100));
        sgstAmount = round2(taxableValue.times(sgstRate).div(100));
      }
    }

    const cessAmount =
      isGstApplicable && line.cessRate.gt(0)
        ? round2(taxableValue.times(line.cessRate).div(100))
        : new Decimal(0);

    const totalTaxAmount = round2(cgstAmount.plus(sgstAmount).plus(igstAmount).plus(cessAmount));
    const lineTotal = round2(taxableValue.plus(totalTaxAmount));

    subtotalBeforeDiscounts = subtotalBeforeDiscounts.plus(grossRounded);
    lineDiscountTotal = lineDiscountTotal.plus(lineDiscountRounded);
    taxableAmountSum = taxableAmountSum.plus(taxableValue);
    cgstSum = cgstSum.plus(cgstAmount);
    sgstSum = sgstSum.plus(sgstAmount);
    igstSum = igstSum.plus(igstAmount);
    cessSum = cessSum.plus(cessAmount);

    const hsnKey = `${line.raw.hsnSac ?? 'UNSPECIFIED'}|${line.gstRate.toFixed(2)}`;
    const existingHsn = hsnMap.get(hsnKey);
    if (existingHsn) {
      existingHsn.taxableValue = existingHsn.taxableValue.plus(taxableValue);
      existingHsn.cgstAmount = existingHsn.cgstAmount.plus(cgstAmount);
      existingHsn.sgstAmount = existingHsn.sgstAmount.plus(sgstAmount);
      existingHsn.igstAmount = existingHsn.igstAmount.plus(igstAmount);
      existingHsn.cessAmount = existingHsn.cessAmount.plus(cessAmount);
    } else {
      hsnMap.set(hsnKey, {
        hsnSac: line.raw.hsnSac ?? 'UNSPECIFIED',
        gstRate: line.gstRate,
        taxableValue,
        cgstAmount,
        sgstAmount,
        igstAmount,
        cessAmount,
      });
    }

    breakdowns.push({
      index: line.index,
      id: line.raw.id,
      productId: line.raw.productId ?? null,
      description: line.raw.description,
      hsnSac: line.raw.hsnSac ?? null,
      quantity: fmtQty(line.qty),
      unitPrice: fmt2(line.unitPrice),
      taxMode: line.taxMode,
      grossAmount: fmt2(grossRounded),
      lineDiscountAmount: fmt2(lineDiscountRounded),
      invoiceDiscountShare: fmt2(invoiceDiscountShare),
      taxableValue: fmt2(taxableValue),
      gstRate: line.gstRate.toFixed(2),
      cessRate: line.cessRate.toFixed(2),
      cgstRate: cgstRate.toFixed(2),
      sgstRate: sgstRate.toFixed(2),
      igstRate: igstRate.toFixed(2),
      cgstAmount: fmt2(cgstAmount),
      sgstAmount: fmt2(sgstAmount),
      igstAmount: fmt2(igstAmount),
      cessAmount: fmt2(cessAmount),
      totalTaxAmount: fmt2(totalTaxAmount),
      lineTotal: fmt2(lineTotal),
    });
  });

  const totalTaxSum = round2(cgstSum.plus(sgstSum).plus(igstSum).plus(cessSum));
  const preRoundTotal = round2(taxableAmountSum.plus(totalTaxSum));
  const { rounded: grandTotal, roundOff } = applyRounding(preRoundTotal, roundingMode);

  const hsnSummary: GstHsnSummaryRow[] = Array.from(hsnMap.values()).map((row) => ({
    hsnSac: row.hsnSac,
    gstRate: row.gstRate.toFixed(2),
    taxableValue: fmt2(row.taxableValue),
    cgstAmount: fmt2(row.cgstAmount),
    sgstAmount: fmt2(row.sgstAmount),
    igstAmount: fmt2(row.igstAmount),
    cessAmount: fmt2(row.cessAmount),
    totalTaxAmount: fmt2(
      row.cgstAmount.plus(row.sgstAmount).plus(row.igstAmount).plus(row.cessAmount),
    ),
  }));

  return {
    engineVersion: GST_ENGINE_VERSION,
    invoiceType: input.invoiceType,
    isInterState,
    isGstApplicable,
    supplierStateCode: input.supplierStateCode.trim(),
    placeOfSupplyStateCode: input.placeOfSupplyStateCode.trim(),
    roundingMode,
    subtotalBeforeDiscounts: fmt2(subtotalBeforeDiscounts),
    lineDiscountTotal: fmt2(lineDiscountTotal),
    invoiceDiscountTotal: fmt2(totalInvoiceDiscount),
    totalDiscountAmount: fmt2(lineDiscountTotal.plus(totalInvoiceDiscount)),
    taxableAmount: fmt2(taxableAmountSum),
    cgstAmount: fmt2(cgstSum),
    sgstAmount: fmt2(sgstSum),
    igstAmount: fmt2(igstSum),
    cessAmount: fmt2(cessSum),
    totalTaxAmount: fmt2(totalTaxSum),
    preRoundTotal: fmt2(preRoundTotal),
    roundOff: fmt2(roundOff),
    grandTotal: fmt2(grandTotal),
    lines: breakdowns,
    hsnSummary,
  };
}
