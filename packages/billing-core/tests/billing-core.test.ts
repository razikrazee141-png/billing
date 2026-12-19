import assert from 'node:assert/strict';
import test from 'node:test';
import {
  amountInWordsINR,
  extractStateCodeFromGstin,
  getIndianFinancialYear,
  hasPermission,
  isInvoiceMutable,
} from '../src/index.ts';

test('getIndianFinancialYear calculates April-March financial years accurately', () => {
  assert.equal(getIndianFinancialYear('2026-04-01T00:00:00Z'), '2026-27');
  assert.equal(getIndianFinancialYear('2026-03-31T00:00:00Z'), '2025-26');
  assert.equal(getIndianFinancialYear('2026-12-18T00:00:00Z'), '2026-27');
});

test('extractStateCodeFromGstin validates GSTIN state prefixes', () => {
  assert.equal(extractStateCodeFromGstin('29ABCDE1234F1Z5'), '29');
  assert.equal(extractStateCodeFromGstin('99ABCDE1234F1Z5'), null);
});

test('amountInWordsINR formats Indian Lakh/Crore numbering', () => {
  assert.equal(amountInWordsINR(125450.5), 'One Lakh Twenty Five Thousand Four Hundred Fifty Rupees and Fifty Paise Only');
});

test('RBAC permission matrix restricts cashier vs owner and enforces immutability', () => {
  assert.equal(hasPermission('owner', 'subscription:manage'), true);
  assert.equal(hasPermission('cashier', 'subscription:manage'), false);
  assert.equal(hasPermission('cashier', 'invoice:create'), true);
  assert.equal(hasPermission('inventory_manager', 'inventory:manage'), true);
  assert.equal(isInvoiceMutable('draft'), true);
  assert.equal(isInvoiceMutable('finalized'), false);
});
