export type VendorBillCurrency = 'KES' | 'USD';
export type VendorBillStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'VOID';

export function validateVendorBillPayment(input: {
  amountCents: number;
  currency: string;
  billAmountCents: number;
  alreadyPaidCents: number;
  billCurrency: string;
  billStatus: string;
}): { valid: true; remainingCents: number; status: 'PARTIALLY_PAID' | 'PAID' } | { valid: false; error: string } {
  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) return { valid: false, error: 'Payment must be a positive whole number of cents.' };
  if (!Number.isSafeInteger(input.billAmountCents) || input.billAmountCents <= 0 ||
      !Number.isSafeInteger(input.alreadyPaidCents) || input.alreadyPaidCents < 0 ||
      input.alreadyPaidCents > input.billAmountCents) return { valid: false, error: 'Bill balance is invalid.' };
  if (input.billStatus === 'VOID' || input.billStatus === 'PAID') return { valid: false, error: 'This bill is not open for payment.' };
  if (input.currency !== input.billCurrency || !['KES', 'USD'].includes(input.billCurrency)) return { valid: false, error: 'Payment currency must match the bill currency.' };
  const outstandingCents = input.billAmountCents - input.alreadyPaidCents;
  if (input.amountCents > outstandingCents) return { valid: false, error: 'Payment exceeds the outstanding bill balance.' };
  const remainingCents = outstandingCents - input.amountCents;
  return { valid: true, remainingCents, status: remainingCents === 0 ? 'PAID' : 'PARTIALLY_PAID' };
}

export function calculateDaysOverdue(dueAt: Date, asOf: Date, outstandingCents: number, status: string): number {
  if (status === 'VOID' || outstandingCents <= 0 || !Number.isSafeInteger(outstandingCents)) return 0;
  const due = new Date(dueAt);
  const today = new Date(asOf);
  due.setUTCHours(0, 0, 0, 0);
  today.setUTCHours(0, 0, 0, 0);
  return due < today ? Math.floor((today.getTime() - due.getTime()) / 86_400_000) : 0;
}

const BILL_EXPENSE_CODES: Record<string,string> = {
 ADVERTISING:'5000', SOFTWARE:'5100', PAYROLL:'5200', CONTRACTORS:'5300',
 TRAVEL:'5400', OFFICE:'5500', EQUIPMENT:'5600', TAXES:'5700', FEES:'5800', OTHER:'5900',
};
export function getVendorBillExpenseCode(category:string):string { return BILL_EXPENSE_CODES[category] ?? '5900'; }
export function getVendorBillPaymentAccountCode(method:string):string { return method === 'CASH' ? '1000' : '1010'; }


export interface PayablesControlBill {
  id: number;
  amountCents: number;
  currency: string;
  status: string;
  posted: boolean;
}
export interface PayablesControlPayment {
  billId: number;
  amountCents: number;
  currency: string;
  posted: boolean;
}
export interface PayablesControlLine {
  currency: string;
  debitCents: number;
  creditCents: number;
}

/** Compares posted supplier-bill balances with the Accounts Payable control account.
 * Unposted source records are reported separately and never silently included.
 */
export function calculatePayablesControl(input: {
  bills: PayablesControlBill[];
  payments: PayablesControlPayment[];
  ledgerLines: PayablesControlLine[];
}) {
  const currencies = ['KES', 'USD'] as const;
  const result = {
    KES: { subledgerCents: 0, ledgerCents: 0, differenceCents: 0 },
    USD: { subledgerCents: 0, ledgerCents: 0, differenceCents: 0 },
    unpostedBillCount: 0,
    unpostedPaymentCount: 0,
    currencyMismatchPaymentCount: 0,
    invalidSourceCount: 0,
  };
  const bills = new Map<number, PayablesControlBill>();
  const paidByBill = new Map<number, number>();
  for (const bill of input.bills) {
    if (!Number.isSafeInteger(bill.id) || bill.id <= 0 || !Number.isSafeInteger(bill.amountCents) || bill.amountCents <= 0) {
      result.invalidSourceCount += 1;
      continue;
    }
    if (bill.currency !== 'KES' && bill.currency !== 'USD') {
      result.invalidSourceCount += 1;
      continue;
    }
    bills.set(bill.id, bill);
    if (bill.status === 'VOID') continue;
    if (!bill.posted) {
      result.unpostedBillCount += 1;
      continue;
    }
    result[bill.currency].subledgerCents += bill.amountCents;
  }
  for (const payment of input.payments) {
    const bill = bills.get(payment.billId);
    if (!bill || !Number.isSafeInteger(payment.amountCents) || payment.amountCents <= 0) {
      result.invalidSourceCount += 1;
      continue;
    }
    if (!payment.posted) {
      result.unpostedPaymentCount += 1;
      continue;
    }
    if (!bill.posted || bill.status === 'VOID') {
      result.invalidSourceCount += 1;
      continue;
    }
    if (payment.currency !== bill.currency) {
      result.currencyMismatchPaymentCount += 1;
      continue;
    }
    paidByBill.set(payment.billId, (paidByBill.get(payment.billId) ?? 0) + payment.amountCents);
  }
  for (const [billId, paid] of paidByBill) {
    const bill = bills.get(billId)!;
    if (paid > bill.amountCents) {
      result.invalidSourceCount += 1;
      continue;
    }
    result[bill.currency as 'KES' | 'USD'].subledgerCents -= paid;
  }
  for (const line of input.ledgerLines) {
    if (!Number.isSafeInteger(line.debitCents) || !Number.isSafeInteger(line.creditCents) ||
        line.debitCents < 0 || line.creditCents < 0 || (line.debitCents > 0 && line.creditCents > 0)) {
      result.invalidSourceCount += 1;
      continue;
    }
    if (line.currency !== 'KES' && line.currency !== 'USD') {
      result.invalidSourceCount += 1;
      continue;
    }
    result[line.currency].ledgerCents += line.creditCents - line.debitCents;
  }
  for (const currency of currencies) {
    result[currency].differenceCents = result[currency].ledgerCents - result[currency].subledgerCents;
  }
  return result;
}
