import assert from 'node:assert/strict';
import test from 'node:test';
import { buildBalanceSheet, buildIncomeStatement, type FinancialStatementLine } from '../src/lib/financial-statements.ts';

const lines: FinancialStatementLine[] = [
  { accountId: 1, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'KES', debitCents: 170000, creditCents: 0 },
  { accountId: 2, accountCode: '3000', accountName: 'Capital', accountType: 'EQUITY', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 100000 },
  { accountId: 3, accountCode: '4000', accountName: 'Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 80000 },
  { accountId: 4, accountCode: '5500', accountName: 'Office expense', accountType: 'EXPENSE', normalBalance: 'DEBIT', currency: 'KES', debitCents: 30000, creditCents: 0 },
  { accountId: 5, accountCode: '2000', accountName: 'Payables', accountType: 'LIABILITY', normalBalance: 'CREDIT', currency: 'KES', debitCents: 0, creditCents: 20000 },
  { accountId: 1, accountCode: '1010', accountName: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT', currency: 'USD', debitCents: 100000, creditCents: 0 },
  { accountId: 6, accountCode: '4000', accountName: 'USD Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT', currency: 'USD', debitCents: 0, creditCents: 50000 },
  { accountId: 7, accountCode: '3000', accountName: 'USD Capital', accountType: 'EQUITY', normalBalance: 'CREDIT', currency: 'USD', debitCents: 0, creditCents: 50000 },
];

test('income statement totals revenue, expenses and net income separately by currency', () => {
  const result = buildIncomeStatement(lines);
  const kes = result.find((row) => row.currency === 'KES')!;
  const usd = result.find((row) => row.currency === 'USD')!;
  assert.equal(kes.totalRevenueCents, 80000);
  assert.equal(kes.totalExpenseCents, 30000);
  assert.equal(kes.netIncomeCents, 50000);
  assert.equal(usd.netIncomeCents, 50000);
});

test('balance sheet includes current earnings and balances separately by currency', () => {
  const result = buildBalanceSheet(lines);
  const kes = result.find((row) => row.currency === 'KES')!;
  const usd = result.find((row) => row.currency === 'USD')!;
  assert.equal(kes.totalAssetsCents, 170000);
  assert.equal(kes.totalLiabilitiesAndEquityCents, 170000);
  assert.equal(kes.isBalanced, true);
  assert.equal(usd.isBalanced, true);
});

test('unbalanced ledger is disclosed rather than forced to balance', () => {
  const broken = lines.map((line) => ({ ...line }));
  broken[0]!.debitCents = 171000;
  const kes = buildBalanceSheet(broken).find((row) => row.currency === 'KES')!;
  assert.equal(kes.isBalanced, false);
  assert.equal(kes.differenceCents, 1000);
});
