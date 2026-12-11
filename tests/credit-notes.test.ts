import assert from 'node:assert/strict';
import test from 'node:test';
import { validateCreditNote } from '../src/lib/credit-notes.ts';

const base = {
  amountCents: 2500,
  invoiceAmountCents: 10000,
  alreadyCreditedCents: 1000,
  paidCents: 2000,
  currency: 'KES',
  invoiceCurrency: 'KES',
  invoiceStatus: 'PARTIALLY_PAID',
};

test('credit note reduces remaining receivable without changing the original invoice amount', () => {
  assert.deepEqual(validateCreditNote(base), {
    valid: true,
    remainingReceivableCents: 4500,
    remainingCreditableCents: 6500,
  });
});

test('credit notes can fully credit the remaining invoice value', () => {
  assert.deepEqual(validateCreditNote({ ...base, amountCents: 9000, alreadyCreditedCents: 1000, paidCents: 0 }), {
    valid: true,
    remainingReceivableCents: 0,
    remainingCreditableCents: 0,
  });
});

test('credit notes reject over-crediting, currency mismatch, unclassified currency and draft/void invoices', () => {
  assert.equal(validateCreditNote({ ...base, amountCents: 9001 }).valid, false);
  assert.equal(validateCreditNote({ ...base, currency: 'USD' }).valid, false);
  assert.equal(validateCreditNote({ ...base, currency: null, invoiceCurrency: null }).valid, false);
  assert.equal(validateCreditNote({ ...base, invoiceStatus: 'DRAFT' }).valid, false);
  assert.equal(validateCreditNote({ ...base, invoiceStatus: 'VOID' }).valid, false);
});

test('credit notes reject zero, negative, fractional and unsafe cent values', () => {
  for (const amountCents of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validateCreditNote({ ...base, amountCents }).valid, false);
  }
});
