import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDaysOverdue, getVendorBillExpenseCode, getVendorBillPaymentAccountCode, validateVendorBillPayment } from '../src/lib/payables.ts';

test('supplier bill payments allow partial settlement and exact final settlement', () => {
  assert.deepEqual(validateVendorBillPayment({amountCents:3000,currency:'KES',billAmountCents:10000,alreadyPaidCents:2000,billCurrency:'KES',billStatus:'UNPAID'}),{valid:true,remainingCents:5000,status:'PARTIALLY_PAID'});
  assert.deepEqual(validateVendorBillPayment({amountCents:5000,currency:'KES',billAmountCents:10000,alreadyPaidCents:5000,billCurrency:'KES',billStatus:'PARTIALLY_PAID'}),{valid:true,remainingCents:0,status:'PAID'});
});

test('supplier bill payment rejects overpayment, invalid cents, currency mismatch and void bills', () => {
  const base={amountCents:10001,currency:'KES',billAmountCents:10000,alreadyPaidCents:0,billCurrency:'KES',billStatus:'UNPAID'};
  assert.equal(validateVendorBillPayment(base).valid,false);
  assert.equal(validateVendorBillPayment({...base,amountCents:0}).valid,false);
  assert.equal(validateVendorBillPayment({...base,amountCents:100,currency:'USD'}).valid,false);
  assert.equal(validateVendorBillPayment({...base,amountCents:100,billStatus:'VOID'}).valid,false);
  assert.equal(validateVendorBillPayment({...base,amountCents:100,billStatus:'PAID'}).valid,false);
});

test('bill ageing excludes paid and void bills and counts whole overdue days', () => {
  const due=new Date('2026-12-01T12:00:00.000Z');
  assert.equal(calculateDaysOverdue(due,new Date('2026-12-11T09:00:00.000Z'),500,'PARTIALLY_PAID'),10);
  assert.equal(calculateDaysOverdue(due,new Date('2026-12-11T09:00:00.000Z'),0,'PAID'),0);
  assert.equal(calculateDaysOverdue(due,new Date('2026-12-11T09:00:00.000Z'),500,'VOID'),0);
});

test('supplier bill expense categories map to the intended ledger accounts', () => {
  assert.equal(getVendorBillExpenseCode('SOFTWARE'),'5100');
  assert.equal(getVendorBillExpenseCode('CONTRACTORS'),'5300');
  assert.equal(getVendorBillExpenseCode('OTHER'),'5900');
  assert.equal(getVendorBillExpenseCode('UNKNOWN'),'5900');
});

test('supplier bill payment methods map to cash or bank ledger accounts', () => {
  assert.equal(getVendorBillPaymentAccountCode('CASH'),'1000');
  assert.equal(getVendorBillPaymentAccountCode('MOBILE_MONEY'),'1010');
  assert.equal(getVendorBillPaymentAccountCode('BANK_TRANSFER'),'1010');
});
