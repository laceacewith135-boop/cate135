import assert from 'node:assert/strict';
import test from 'node:test';
import { validateManualReceipt } from '../src/lib/manual-receipts.ts';

test('manual receipts support partial payments and final settlement', () => {
  const partial = validateManualReceipt({ amountCents: 3000, currency: 'KES', invoiceAmountCents: 10000, alreadyReceivedCents: 2000, invoiceCurrency: 'KES', method: 'MOBILE_MONEY' });
  assert.deepEqual(partial, { valid: true, remainingCents: 5000, invoiceStatus: 'PARTIALLY_PAID' });
  const final = validateManualReceipt({ amountCents: 5000, currency: 'KES', invoiceAmountCents: 10000, alreadyReceivedCents: 5000, invoiceCurrency: 'KES', method: 'CASH' });
  assert.deepEqual(final, { valid: true, remainingCents: 0, invoiceStatus: 'PAID' });
});

test('manual receipts reject overpayment, wrong currency, invalid cents and unsupported methods', () => {
  const base = { amountCents: 10001, currency: 'KES', invoiceAmountCents: 10000, alreadyReceivedCents: 0, invoiceCurrency: 'KES', method: 'CASH' };
  assert.equal(validateManualReceipt(base).valid, false);
  assert.equal(validateManualReceipt({ ...base, amountCents: 1000, currency: 'USD' }).valid, false);
  assert.equal(validateManualReceipt({ ...base, amountCents: 0 }).valid, false);
  assert.equal(validateManualReceipt({ ...base, amountCents: 1000, method: 'CRYPTO' }).valid, false);
});
