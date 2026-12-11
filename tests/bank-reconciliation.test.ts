import assert from 'node:assert/strict';
import test from 'node:test';
import { bankMatchIsCompatible, ledgerPostingMatchesBankRow, parseBankStatementCsv } from '../src/lib/bank-reconciliation.ts';

test('parses quoted bank CSV rows, KES values, credits and debits', () => {
  const result = parseBankStatementCsv(
    'date,description,amount,reference\n11/12/2026,"Client, invoice 104",12500.00,MPESA-1\n2026-12-10,Office rent,-3500.50,RENT-1',
    'KES',
  );
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].direction, 'CREDIT');
  assert.equal(result.rows[0].amountCents, 1_250_000);
  assert.equal(result.rows[0].reference, 'MPESA-1');
  assert.equal(result.rows[1].direction, 'DEBIT');
  assert.equal(result.rows[1].amountCents, 350_050);
});

test('parses common M-PESA style Paid In and Withdrawn statement columns', () => {
  const csv = [
    'Completion Time,Details,Receipt No.,Paid In,Withdrawn,Balance',
    '11/12/2026 10:35:22,"Customer payment, invoice 10",ABC123,5000.00,0.00,15000.00',
    '11/12/2026 11:02:05,Office purchase,XYZ123,0.00,1250.50,13749.50',
  ].join('\n');
  const result = parseBankStatementCsv(csv, 'KES');
  assert.equal(result.errors.length, 0);
  assert.equal(result.rows.length, 2);
  assert.equal(result.rows[0].reference, 'ABC123');
  assert.equal(result.rows[0].direction, 'CREDIT');
  assert.equal(result.rows[0].amountCents, 500000);
  assert.equal(result.rows[1].direction, 'DEBIT');
  assert.equal(result.rows[1].amountCents, 125050);
  assert.equal(result.rows[0].transactionDate.getUTCHours(), 10);
});

test('rejects malformed rows, unsupported currency and invalid amount precision', () => {
  const result = parseBankStatementCsv(
    'date,description,amount,currency\n2026-12-11,Client payment,100.001,KES\n2026-12-11,Wrong currency,20,USD\nnot-a-date,Missing date,10,KES',
    'KES',
  );
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 3);
});

test('requires mandatory CSV columns and caps import size', () => {
  assert.equal(parseBankStatementCsv('date,amount\n2026-12-11,10', 'USD').errors.length, 1);
  assert.match(parseBankStatementCsv('x'.repeat(1_000_001), 'USD').errors[0].message, /1 MB/);
});

test('duplicate statement rows receive the same fingerprint', () => {
  const csv = 'date,description,amount,reference\n2026-12-11,Client payment,125.00,ABC';
  const first = parseBankStatementCsv(csv, 'USD').rows[0].fingerprint;
  const second = parseBankStatementCsv(csv, 'USD').rows[0].fingerprint;
  assert.equal(first, second);
});

test('does not collapse identical same-day transactions without unique bank references', () => {
  const csv = 'date,description,amount\n2026-12-11,Cash deposit,100.00\n2026-12-11,Cash deposit,100.00';
  const first = parseBankStatementCsv(csv, 'KES').rows;
  const second = parseBankStatementCsv(csv, 'KES').rows;
  assert.equal(first.length, 2);
  assert.notEqual(first[0].fingerprint, first[1].fingerprint);
  assert.deepEqual(first.map((row) => row.fingerprint), second.map((row) => row.fingerprint));
});

test('only exact same-currency credits match successful payments', () => {
  const bank = { direction: 'CREDIT' as const, amountCents: 50000, currency: 'KES' };
  assert.equal(bankMatchIsCompatible(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES', status: 'SUCCESS' }), true);
  assert.equal(bankMatchIsCompatible(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES', status: 'PENDING' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'PAYMENT', amountCents: 49999, currency: 'KES', status: 'SUCCESS' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'USD', status: 'SUCCESS' }), false);
});

test('bank credits may reconcile only to paid invoices with exact amount and currency', () => {
  const bank = { direction: 'CREDIT' as const, amountCents: 250000, currency: 'KES' };
  assert.equal(bankMatchIsCompatible(bank, { type: 'INVOICE', amountCents: 250000, currency: 'KES', status: 'PAID' }), true);
  assert.equal(bankMatchIsCompatible(bank, { type: 'INVOICE', amountCents: 250000, currency: 'KES', status: 'SENT' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'INVOICE', amountCents: 250000, currency: 'USD', status: 'PAID' }), false);
});

test('only exact same-currency debits match expenses', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 9000, currency: 'USD' };
  assert.equal(bankMatchIsCompatible(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'USD', paymentMethod: 'BANK_TRANSFER' }), true);
  assert.equal(bankMatchIsCompatible(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'USD', paymentMethod: 'CASH' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'KES', paymentMethod: 'BANK_TRANSFER' }), false);
  assert.equal(bankMatchIsCompatible({ ...bank, direction: 'CREDIT' }, { type: 'EXPENSE', amountCents: 9000, currency: 'USD', paymentMethod: 'BANK_TRANSFER' }), false);
});


test('bank reconciliation requires an exact posted payment journal', () => {
  const bank = { direction: 'CREDIT' as const, amountCents: 50000, currency: 'KES' };
  const lines = [
    { accountCode: '1010', debitCents: 50000, creditCents: 0 },
    { accountCode: '1100', debitCents: 0, creditCents: 50000 },
  ];
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES' }, 'PAYSTACK_PAYMENT', 'KES', lines), true);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES' }, null, 'KES', lines), false);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES' }, 'PAYSTACK_PAYMENT', 'USD', lines), false);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'PAYMENT', amountCents: 50000, currency: 'KES' }, 'PAYSTACK_PAYMENT', 'KES', [lines[0]!, { ...lines[1]!, creditCents: 49999 }]), false);
});

test('supplier payments match only exact bank debits with bank payment methods', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 72500, currency: 'KES' };
  assert.equal(bankMatchIsCompatible(bank, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES', paymentMethod: 'BANK_TRANSFER' }), true);
  assert.equal(bankMatchIsCompatible(bank, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES', paymentMethod: 'CASH' }), false);
  assert.equal(bankMatchIsCompatible({ ...bank, direction: 'CREDIT' }, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES', paymentMethod: 'BANK_TRANSFER' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'USD', paymentMethod: 'BANK_TRANSFER' }), false);
});

test('supplier payment reconciliation requires the posted AP-to-bank journal', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 72500, currency: 'KES' };
  const lines = [
    { accountCode: '2000', debitCents: 72500, creditCents: 0 },
    { accountCode: '1010', debitCents: 0, creditCents: 72500 },
  ];
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES' }, 'VENDOR_BILL_PAYMENT', 'KES', lines), true);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES' }, 'EXPENSE', 'KES', lines), false);
  assert.equal(ledgerPostingMatchesBankRow({ ...bank, amountCents: 72501 }, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES' }, 'VENDOR_BILL_PAYMENT', 'KES', lines), false);
  assert.equal(ledgerPostingMatchesBankRow({ ...bank, direction: 'CREDIT' }, { type: 'SUPPLIER_PAYMENT', amountCents: 72500, currency: 'KES' }, 'VENDOR_BILL_PAYMENT', 'KES', lines), false);
});

test('bank reconciliation requires an exact posted bank-paid expense journal', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 9000, currency: 'USD' };
  const lines = [
    { accountCode: '5400', debitCents: 9000, creditCents: 0 },
    { accountCode: '1010', debitCents: 0, creditCents: 9000 },
  ];
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'USD' }, 'EXPENSE', 'USD', lines), true);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'USD' }, null, 'USD', lines), false);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'EXPENSE', amountCents: 9000, currency: 'USD' }, 'EXPENSE', 'USD', [lines[0]!, { ...lines[1]!, accountCode: '1000' }]), false);
  assert.equal(ledgerPostingMatchesBankRow({ ...bank, direction: 'CREDIT' }, { type: 'EXPENSE', amountCents: 9000, currency: 'USD' }, 'EXPENSE', 'USD', lines), false);
});


test('customer refunds match only exact bank debits and non-cash refund methods', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 42500, currency: 'KES' };
  assert.equal(bankMatchIsCompatible(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES', paymentMethod: 'BANK_TRANSFER' }), true);
  assert.equal(bankMatchIsCompatible(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES', paymentMethod: 'CASH' }), false);
  assert.equal(bankMatchIsCompatible({ ...bank, direction: 'CREDIT' }, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES', paymentMethod: 'CARD' }), false);
  assert.equal(bankMatchIsCompatible(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'USD', paymentMethod: 'MOBILE_MONEY' }), false);
});

test('customer refund reconciliation requires the posted AR-to-bank refund journal', () => {
  const bank = { direction: 'DEBIT' as const, amountCents: 42500, currency: 'KES' };
  const lines = [
    { accountCode: '1100', debitCents: 42500, creditCents: 0 },
    { accountCode: '1010', debitCents: 0, creditCents: 42500 },
  ];
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES' }, 'CUSTOMER_REFUND', 'KES', lines), true);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES' }, 'EXPENSE', 'KES', lines), false);
  assert.equal(ledgerPostingMatchesBankRow({ ...bank, direction: 'CREDIT' }, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES' }, 'CUSTOMER_REFUND', 'KES', lines), false);
  assert.equal(ledgerPostingMatchesBankRow(bank, { type: 'CUSTOMER_REFUND', amountCents: 42500, currency: 'KES' }, 'CUSTOMER_REFUND', 'KES', [lines[0]!, { ...lines[1]!, creditCents: 42499 }]), false);
});
