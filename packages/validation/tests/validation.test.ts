import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInvoiceSchema,
  createOrganizationSchema,
  gstinSchema,
} from '../src/index.ts';

test('gstinSchema accepts valid Indian GSTIN and rejects invalid checksum/format', () => {
  assert.equal(gstinSchema.safeParse('29ABCDE1234F1Z5').success, true);
  assert.equal(gstinSchema.safeParse('INVALID123').success, false);
});

test('createOrganizationSchema validates onboarding payload', () => {
  const parsed = createOrganizationSchema.safeParse({
    name: 'Sri Lakshmi Traders',
    businessCategory: 'wholesale',
    gstRegistrationType: 'regular',
    gstin: '29ABCDE1234F1Z5',
    stateCode: '29',
    city: 'Bengaluru',
    pincode: '560001',
  });
  assert.equal(parsed.success, true);
});

test('createInvoiceSchema rejects empty items list', () => {
  const parsed = createInvoiceSchema.safeParse({
    invoiceType: 'tax_invoice',
    invoiceDate: '2026-12-18',
    placeOfSupplyStateCode: '29',
    items: [],
  });
  assert.equal(parsed.success, false);
});
