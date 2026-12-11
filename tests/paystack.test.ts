import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesInvoiceCurrency, matchesPaystackTransaction } from '../src/lib/paystack.ts';

const expected = {
  reference: 'lg_12_inv_34_1730000000000',
  amountCents: 12500,
  currency: 'KES',
};

test('Paystack transaction must match the exact reference, amount and currency', () => {
  assert.equal(matchesPaystackTransaction(expected, { ...expected }), true);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, currency: 'kes' }), true);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, amountCents: 12499 }), false);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, amountCents: 12501 }), false);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, currency: 'USD' }), false);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, reference: 'other-ref' }), false);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, amountCents: 12500.5 }), false);
  assert.equal(matchesPaystackTransaction(expected, { ...expected, reference: '' }), false);
});


test('Paystack checkout currency must match the persisted invoice currency', () => {
  assert.equal(matchesInvoiceCurrency('KES', 'KES'), true);
  assert.equal(matchesInvoiceCurrency('USD', 'USD'), true);
  assert.equal(matchesInvoiceCurrency('KES', 'USD'), false);
  assert.equal(matchesInvoiceCurrency('USD', 'KES'), false);
  assert.equal(matchesInvoiceCurrency(null, 'KES'), false);
  assert.equal(matchesInvoiceCurrency(null, 'USD'), false);
});
