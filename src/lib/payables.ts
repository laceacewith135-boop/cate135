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
