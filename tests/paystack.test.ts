import assert from 'node:assert/strict';
import test from 'node:test';
import { matchesPaystackTransaction } from '../src/lib/paystack.ts';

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
