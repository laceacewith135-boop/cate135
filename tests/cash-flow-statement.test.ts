import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCashFlowStatement, type CashFlowJournalLine } from '../src/lib/financial-statements.ts';

const cashLines: CashFlowJournalLine[] = [
  { entryId: 1, entryDate: '2026-01-01T12:00:00.000Z', accountId: 1, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 100000, creditCents: 0 },
  { entryId: 1, entryDate: '2026-01-01T12:00:00.000Z', accountId: 3, accountCode: '4000', accountName: 'Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 100000 },
  { entryId: 2, entryDate: '2026-01-10T12:00:00.000Z', accountId: 4, accountCode: '5500', accountName: 'Office expense', accountType: 'EXPENSE', normalBalance: 'DEBIT', currency: 'KES', debitCents: 20000, creditCents: 0 },
  { entryId: 2, entryDate: '2026-01-10T12:00:00.000Z', accountId: 1, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 0, creditCents: 20000 },
  { entryId: 3, entryDate: '2025-12-15T12:00:00.000Z', accountId: 1, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 50000, creditCents: 0 },
  { entryId: 3, entryDate: '2025-12-15T12:00:00.000Z', accountId: 2, accountCode: '3000', accountName: 'Capital', accountType: 'EQUITY', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 50000 },
  { entryId: 4, entryDate: '2026-01-05T12:00:00.000Z', accountId: 1, accountCode: '1000', accountName: 'Cash', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'USD', debitCents: 40000, creditCents: 0 },
  { entryId: 4, entryDate: '2026-01-05T12:00:00.000Z', accountId: 7, accountCode: '4000', accountName: 'USD Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'USD', debitCents: 0, creditCents: 40000 },
];

test('cash flow classifies receipts and payments and carries opening cash', () => {
  const reports = buildCashFlowStatement(cashLines, new Date('2026-01-01T00:00:00.000Z'), new Date('2026-01-31T23:59:59.999Z'));
  const kes = reports.find((row) => row.currency === 'KES')!;
  assert.equal(kes.openingCashCents, 50000);
  assert.equal(kes.operatingNetCents, 80000);
  assert.equal(kes.netChangeCents, 80000);
  assert.equal(kes.closingCashCents, 130000);
  assert.equal(kes.ledgerCashBalanceCents, 130000);
  assert.equal(kes.isReconciled, true);
});

test('cash flow keeps currencies separate and excludes internal cash transfers', () => {
  const transfer: CashFlowJournalLine[] = [
    { entryId: 9, entryDate: '2026-01-12T12:00:00.000Z', accountId: 1, accountCode: '1000', accountName: 'Cash', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 0, creditCents: 5000 },
    { entryId: 9, entryDate: '2026-01-12T12:00:00.000Z', accountId: 2, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 5000, creditCents: 0 },
  ];
  const reports = buildCashFlowStatement([...cashLines, ...transfer], new Date('2026-01-01T00:00:00.000Z'), new Date('2026-01-31T23:59:59.999Z'));
  assert.equal(reports.find((row) => row.currency === 'KES')?.netChangeCents, 80000);
  assert.equal(reports.find((row) => row.currency === 'USD')?.netChangeCents, 40000);
});
