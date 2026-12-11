import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMonthlyRecordedCashMovement, summariseBankReconciliation, summariseExpensesByCategory } from '../src/lib/finance-reporting.ts';

const date = (value: string) => new Date(value);

test('monthly recorded cash movement keeps USD and KES separate and respects the reporting window', () => {
  const result = buildMonthlyRecordedCashMovement([
    { status: 'PAID', currency: 'KES', amountCents: 250000, paidAt: date('2026-12-03T10:00:00Z'), createdAt: date('2026-11-30T10:00:00Z') },
    { status: 'SENT', currency: 'KES', amountCents: 90000, paidAt: null, createdAt: date('2026-12-04T10:00:00Z') },
    { status: 'PAID', currency: 'USD', amountCents: 10000, paidAt: date('2026-12-05T10:00:00Z'), createdAt: date('2026-12-01T10:00:00Z') },
    { status: 'PAID', currency: 'KES', amountCents: 50000, paidAt: null, createdAt: date('2026-12-01T10:00:00Z') },
    { status: 'PAID', currency: null, amountCents: 70000, paidAt: date('2026-12-06T10:00:00Z'), createdAt: date('2026-12-01T10:00:00Z') },
  ], [
    { currency: 'KES', amountCents: 75000, expenseDate: date('2026-12-07T10:00:00Z') },
    { currency: 'USD', amountCents: 2500, expenseDate: date('2026-12-08T10:00:00Z') },
    { currency: 'KES', amountCents: 10000, expenseDate: date('2026-11-30T10:00:00Z') },
  ], date('2026-12-01T00:00:00Z'), date('2026-12-31T23:59:59Z'));

  assert.equal(result.length, 1);
  assert.equal(result[0].month, '2026-12');
  assert.deepEqual(result[0].KES, { inflowCents: 250000, outflowCents: 75000, netCents: 175000 });
  assert.deepEqual(result[0].USD, { inflowCents: 10000, outflowCents: 2500, netCents: 7500 });
});

test('bank reconciliation summaries count matched, unmatched and ignored lines by currency', () => {
  const result = summariseBankReconciliation([
    { currency: 'KES', transactionDate: date('2026-12-01T10:00:00Z'), direction: 'CREDIT', amountCents: 100000, matchType: 'PAYMENT' },
    { currency: 'KES', transactionDate: date('2026-12-02T10:00:00Z'), direction: 'CREDIT', amountCents: 50000, matchType: 'UNMATCHED' },
    { currency: 'KES', transactionDate: date('2026-12-03T10:00:00Z'), direction: 'DEBIT', amountCents: 20000, matchType: 'IGNORED' },
    { currency: 'USD', transactionDate: date('2026-12-04T10:00:00Z'), direction: 'DEBIT', amountCents: 3000, matchType: 'EXPENSE' },
    { currency: 'USD', transactionDate: date('2026-11-30T10:00:00Z'), direction: 'CREDIT', amountCents: 9000, matchType: 'UNMATCHED' },
  ], date('2026-12-01T00:00:00Z'), date('2026-12-31T23:59:59Z'));

  const kes = result.find((row) => row.currency === 'KES')!;
  const usd = result.find((row) => row.currency === 'USD')!;
  assert.deepEqual(
    { imported: kes.importedCount, matched: kes.matchedCount, unmatched: kes.unmatchedCount, ignored: kes.ignoredCount, credits: kes.creditCents, debits: kes.debitCents, unmatchedCredits: kes.unmatchedCreditCents },
    { imported: 3, matched: 1, unmatched: 1, ignored: 1, credits: 150000, debits: 20000, unmatchedCredits: 50000 },
  );
  assert.equal(usd.importedCount, 1);
  assert.equal(usd.matchedCount, 1);
  assert.equal(usd.debitCents, 3000);
});

test('expense category totals stay separated by currency and date range', () => {
  const result = summariseExpensesByCategory([
    { category: 'SOFTWARE', currency: 'USD', amountCents: 5000, expenseDate: date('2026-12-01T12:00:00Z') },
    { category: 'SOFTWARE', currency: 'USD', amountCents: 2500, expenseDate: date('2026-12-02T12:00:00Z') },
    { category: 'SOFTWARE', currency: 'KES', amountCents: 80000, expenseDate: date('2026-12-03T12:00:00Z') },
    { category: 'RENT', currency: 'KES', amountCents: 90000, expenseDate: date('2026-11-30T12:00:00Z') },
  ], date('2026-12-01T00:00:00Z'), date('2026-12-31T23:59:59Z'));
  assert.deepEqual(result, [
    { category: 'SOFTWARE', currency: 'KES', amountCents: 80000, count: 1 },
    { category: 'SOFTWARE', currency: 'USD', amountCents: 7500, count: 2 },
  ]);
});
