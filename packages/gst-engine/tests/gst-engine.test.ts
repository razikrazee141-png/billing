import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateGstInvoice } from '../src/index.ts';

test('intra-state tax-exclusive invoice splits GST equally into CGST and SGST', () => {
  const result = calculateGstInvoice({
    invoiceType: 'tax_invoice',
    supplierStateCode: '29', // Karnataka
    placeOfSupplyStateCode: '29',
    roundingMode: 'none',
    items: [
      {
        description: 'Cotton T-Shirt',
        hsnSac: '6109',
        quantity: 2,
        unitPrice: 500,
        gstRate: 12,
      },
    ],
  });

  assert.equal(result.isInterState, false);
  assert.equal(result.taxableAmount, '1000.00');
  assert.equal(result.cgstAmount, '60.00');
  assert.equal(result.sgstAmount, '60.00');
  assert.equal(result.igstAmount, '0.00');
  assert.equal(result.totalTaxAmount, '120.00');
  assert.equal(result.grandTotal, '1120.00');
});

test('inter-state tax-exclusive invoice applies IGST', () => {
  const result = calculateGstInvoice({
    invoiceType: 'tax_invoice',
    supplierStateCode: '29', // Karnataka
    placeOfSupplyStateCode: '27', // Maharashtra
    roundingMode: 'none',
    items: [
      {
        description: 'LED Monitor',
        hsnSac: '8528',
        quantity: 1,
        unitPrice: 10000,
        gstRate: 18,
      },
    ],
  });

  assert.equal(result.isInterState, true);
  assert.equal(result.taxableAmount, '10000.00');
  assert.equal(result.cgstAmount, '0.00');
  assert.equal(result.sgstAmount, '0.00');
  assert.equal(result.igstAmount, '1800.00');
  assert.equal(result.grandTotal, '11800.00');
});

test('tax-inclusive pricing extracts exact base value without JS float drift', () => {
  const result = calculateGstInvoice({
    invoiceType: 'tax_invoice',
    supplierStateCode: '33',
    placeOfSupplyStateCode: '33',
    defaultTaxMode: 'inclusive',
    roundingMode: 'none',
    items: [
      {
        description: 'Retail Item',
        hsnSac: '3926',
        quantity: 1,
        unitPrice: 118,
        gstRate: 18,
      },
    ],
  });

  assert.equal(result.taxableAmount, '100.00');
  assert.equal(result.cgstAmount, '9.00');
  assert.equal(result.sgstAmount, '9.00');
  assert.equal(result.grandTotal, '118.00');
});

test('supports line discounts, invoice discounts, cess, and nearest_rupee rounding', () => {
  const result = calculateGstInvoice({
    invoiceType: 'tax_invoice',
    supplierStateCode: '07',
    placeOfSupplyStateCode: '07',
    invoiceDiscountType: 'flat',
    invoiceDiscountValue: 100,
    roundingMode: 'nearest_rupee',
    items: [
      {
        description: 'Beverage Pack',
        hsnSac: '2202',
        quantity: 2,
        unitPrice: 550,
        discountType: 'percentage',
        discountValue: 10,
        gstRate: 28,
        cessRate: 12,
      },
    ],
  });

  // Gross = 1100, 10% line discount = 110 => 990, invoice discount = 100 => taxable = 890
  assert.equal(result.taxableAmount, '890.00');
  // CGST 14% = 124.60, SGST 14% = 124.60, Cess 12% = 106.80 => tax = 356.00
  assert.equal(result.cgstAmount, '124.60');
  assert.equal(result.sgstAmount, '124.60');
  assert.equal(result.cessAmount, '106.80');
  assert.equal(result.totalTaxAmount, '356.00');
  assert.equal(result.grandTotal, '1246.00');
  assert.equal(result.roundOff, '0.00');
});

test('bill_of_supply and non_gst enforce zero GST regardless of product rate', () => {
  const result = calculateGstInvoice({
    invoiceType: 'bill_of_supply',
    supplierStateCode: '29',
    placeOfSupplyStateCode: '27',
    roundingMode: 'none',
    items: [
      {
        description: 'Composition Supply',
        quantity: 3,
        unitPrice: 250,
        gstRate: 18,
      },
    ],
  });

  assert.equal(result.isGstApplicable, false);
  assert.equal(result.totalTaxAmount, '0.00');
  assert.equal(result.grandTotal, '750.00');
});

test('nearest_rupee rounding records exact roundOff delta', () => {
  const result = calculateGstInvoice({
    invoiceType: 'tax_invoice',
    supplierStateCode: '29',
    placeOfSupplyStateCode: '29',
    roundingMode: 'nearest_rupee',
    items: [
      {
        description: 'Precision Part',
        quantity: 1,
        unitPrice: 101.25,
        gstRate: 18,
      },
    ],
  });

  // 101.25 * 9% = 9.1125 -> 9.11 CGST + 9.11 SGST = 18.22; total = 119.47 -> rounds to 119.00 (-0.47)
  assert.equal(result.preRoundTotal, '119.47');
  assert.equal(result.roundOff, '-0.47');
  assert.equal(result.grandTotal, '119.00');
});
