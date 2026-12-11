import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTrialBalance, reverseJournalLines, validateJournalLines } from '../src/lib/general-ledger.ts';

test('journal validation accepts balanced whole-cent double-entry journals', () => {
  const result = validateJournalLines([
    { accountId: 1010, debitCents: 125000, creditCents: 0 },
    { accountId: 4000, debitCents: 0, creditCents: 125000 },
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.totalDebitCents, 125000);
  assert.equal(result.totalCreditCents, 125000);
});

test('journal validation rejects unbalanced entries and lines with both sides', () => {
  const unbalanced = validateJournalLines([
    { accountId: 1010, debitCents: 10000, creditCents: 0 },
    { accountId: 4000, debitCents: 0, creditCents: 9999 },
  ]);
  assert.equal(unbalanced.valid, false);
  assert.match(unbalanced.error ?? '', /not balanced/i);

  const invalidLine = validateJournalLines([
    { accountId: 1010, debitCents: 10000, creditCents: 1 },
    { accountId: 4000, debitCents: 0, creditCents: 10001 },
  ]);
  assert.equal(invalidLine.valid, false);
  assert.match(invalidLine.error ?? '', /either a debit or a credit/i);
});

test('journal validation rejects zero-value, negative, unsafe and too-short journals', () => {
  assert.equal(validateJournalLines([]).valid, false);
  assert.equal(validateJournalLines([{ accountId: 1, debitCents: 0, creditCents: 0 }, { accountId: 2, debitCents: 1, creditCents: 0 }]).valid, false);
  assert.equal(validateJournalLines([{ accountId: 1, debitCents: -1, creditCents: 0 }, { accountId: 2, debitCents: 0, creditCents: 1 }]).valid, false);
  assert.equal(validateJournalLines([{ accountId: 1, debitCents: Number.MAX_SAFE_INTEGER, creditCents: 0 }, { accountId: 2, debitCents: 0, creditCents: Number.MAX_SAFE_INTEGER }]).valid, true);
});

test('trial balance calculates account-side balances and keeps currencies separate', () => {
  const result = calculateTrialBalance([
    { accountId: 1010, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 200000, creditCents: 0 },
    { accountId: 1010, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 0, creditCents: 50000 },
    { accountId: 4000, accountCode: '4000', accountName: 'Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 150000 },
    { accountId: 1010, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'USD', debitCents: 50000, creditCents: 0 },
    { accountId: 4000, accountCode: '4000', accountName: 'Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'USD', debitCents: 0, creditCents: 50000 },
  ]);
  assert.equal(result.currencies.find((row) => row.currency === 'KES')?.isBalanced, true);
  assert.equal(result.currencies.find((row) => row.currency === 'USD')?.isBalanced, true);
  assert.equal(result.rows.find((row) => row.accountId === 1010 && row.currency === 'KES')?.debitBalanceCents, 150000);
  assert.equal(result.rows.find((row) => row.accountId === 4000 && row.currency === 'KES')?.creditBalanceCents, 150000);
  assert.equal(result.currencies.find((row) => row.currency === 'KES')?.totalDebitCents, 150000);
  assert.equal(result.currencies.find((row) => row.currency === 'KES')?.totalCreditCents, 150000);
});

test('journal reversal swaps every debit and credit without changing accounts or amounts', () => {
  const original = [
    { accountId: 1010, debitCents: 125000, creditCents: 0, description: 'Bank received' },
    { accountId: 4000, debitCents: 0, creditCents: 100000, description: 'Service revenue' },
    { accountId: 2100, debitCents: 0, creditCents: 25000, description: 'Tax payable' },
  ];
  const reversed = reverseJournalLines(original);
  assert.deepEqual(reversed, [
    { accountId: 1010, debitCents: 0, creditCents: 125000, description: 'Reversal: Bank received' },
    { accountId: 4000, debitCents: 100000, creditCents: 0, description: 'Reversal: Service revenue' },
    { accountId: 2100, debitCents: 25000, creditCents: 0, description: 'Reversal: Tax payable' },
  ]);
  assert.equal(validateJournalLines(reversed).valid, true);
});
