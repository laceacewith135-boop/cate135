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


test('AP control compares posted bills and payments with the ledger by currency', () => {
  const control = calculatePayablesControl({
    bills: [
      { id: 1, amountCents: 10000, currency: 'KES', status: 'UNPAID', posted: true },
      { id: 2, amountCents: 5000, currency: 'USD', status: 'PARTIALLY_PAID', posted: true },
      { id: 3, amountCents: 7000, currency: 'KES', status: 'UNPAID', posted: false },
      { id: 4, amountCents: 9000, currency: 'KES', status: 'VOID', posted: false },
    ],
    payments: [
      { billId: 1, amountCents: 2500, currency: 'KES', posted: true },
      { billId: 2, amountCents: 1000, currency: 'USD', posted: true },
      { billId: 1, amountCents: 500, currency: 'KES', posted: false },
    ],
    ledgerLines: [
      { currency: 'KES', debitCents: 2500, creditCents: 10000 },
      { currency: 'USD', debitCents: 1000, creditCents: 5000 },
    ],
  });
  assert.equal(control.KES.subledgerCents, 7500);
  assert.equal(control.KES.ledgerCents, 7500);
  assert.equal(control.KES.differenceCents, 0);
  assert.equal(control.USD.subledgerCents, 4000);
  assert.equal(control.USD.ledgerCents, 4000);
  assert.equal(control.USD.differenceCents, 0);
  assert.equal(control.unpostedBillCount, 1);
  assert.equal(control.unpostedPaymentCount, 1);
});

test('AP control reports currency mismatches and unexplained ledger differences', () => {
  const control = calculatePayablesControl({
    bills: [{ id: 1, amountCents: 10000, currency: 'KES', status: 'UNPAID', posted: true }],
    payments: [{ billId: 1, amountCents: 2000, currency: 'USD', posted: true }],
    ledgerLines: [{ currency: 'KES', debitCents: 0, creditCents: 9000 }],
  });
  assert.equal(control.currencyMismatchPaymentCount, 1);
  assert.equal(control.KES.subledgerCents, 10000);
  assert.equal(control.KES.ledgerCents, 9000);
  assert.equal(control.KES.differenceCents, -1000);
  assert.equal(control.USD.subledgerCents, 0);
});
