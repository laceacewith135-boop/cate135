import assert from 'node:assert/strict';
import test from 'node:test';
import { getExpensePostingAccounts } from '../src/lib/expense-posting.ts';

test('expense categories map to the intended expense accounts', () => {
  const cases: Array<[string, string]> = [
    ['ADVERTISING', '5000'], ['SOFTWARE', '5100'], ['PAYROLL', '5200'],
    ['CONTRACTORS', '5300'], ['TRAVEL', '5400'], ['OFFICE', '5500'],
    ['EQUIPMENT', '5600'], ['TAXES', '5700'], ['FEES', '5800'], ['OTHER', '5900'],
  ];
  for (const [category, expected] of cases) {
    assert.equal(getExpensePostingAccounts(category, 'BANK_TRANSFER')?.expenseCode, expected);
  }
});

test('cash expenses credit cash; electronic methods credit bank', () => {
  assert.deepEqual(getExpensePostingAccounts('OFFICE', 'CASH'), { expenseCode: '5500', paymentCode: '1000' });
  for (const method of ['CARD', 'BANK_TRANSFER', 'MOBILE_MONEY']) {
    assert.deepEqual(getExpensePostingAccounts('OFFICE', method), { expenseCode: '5500', paymentCode: '1010' });
  }
});

test('unsupported category or payment method is not silently classified', () => {
  assert.equal(getExpensePostingAccounts('UNKNOWN', 'CASH'), null);
  assert.equal(getExpensePostingAccounts('OFFICE', 'OTHER'), null);
});
