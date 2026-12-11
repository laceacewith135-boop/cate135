import assert from 'node:assert/strict';
import test from 'node:test';
import { validateCustomerRefund } from '../src/lib/customer-refunds.ts';

const base = { amountCents: 2500, creditNoteAmountCents: 5000, alreadyRefundedForCreditNoteCents: 1000, verifiedPaymentsCents: 8000, totalCreditedCents: 6000, totalRefundedCents: 1000, currency: 'KES', creditNoteCurrency: 'KES', method: 'BANK_TRANSFER' };

test('allows a partial refund within posted credit and verified receipts', () => {
  assert.deepEqual(validateCustomerRefund(base), { valid: true, remainingCreditNoteRefundCents: 1500, remainingCustomerRefundCapacityCents: 2500 });
});
test('rejects refunds beyond credit note, received funds or total credits', () => {
  assert.equal(validateCustomerRefund({ ...base, amountCents: 4001 }).valid, false);
  assert.equal(validateCustomerRefund({ ...base, verifiedPaymentsCents: 2000, totalRefundedCents: 1000, amountCents: 1500 }).valid, false);
  assert.equal(validateCustomerRefund({ ...base, totalCreditedCents: 2000, totalRefundedCents: 1000, amountCents: 1500 }).valid, false);
});
test('rejects unsupported currencies, methods and unsafe amounts', () => {
  assert.equal(validateCustomerRefund({ ...base, currency: 'EUR' }).valid, false);
  assert.equal(validateCustomerRefund({ ...base, method: 'CRYPTO' }).valid, false);
  for (const amountCents of [0, -1, 1.2, Number.MAX_SAFE_INTEGER + 1]) assert.equal(validateCustomerRefund({ ...base, amountCents }).valid, false);
});
