export type ReceiptMethod = 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'MOBILE_MONEY';

export function validateManualReceipt(input: {
  amountCents: number;
  currency: string;
  invoiceAmountCents: number;
  alreadyReceivedCents: number;
  invoiceCurrency: string | null;
  method: string;
}): { valid: true; remainingCents: number; invoiceStatus: 'PARTIALLY_PAID' | 'PAID' } | { valid: false; error: string } {
  const { amountCents, currency, invoiceAmountCents, alreadyReceivedCents, invoiceCurrency, method } = input;
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return { valid: false, error: 'Receipt amount must be a positive whole number of cents.' };
  if (!Number.isSafeInteger(invoiceAmountCents) || invoiceAmountCents <= 0 ||
      !Number.isSafeInteger(alreadyReceivedCents) || alreadyReceivedCents < 0) return { valid: false, error: 'Invoice balance is invalid.' };
  if (currency !== 'KES' && currency !== 'USD' || invoiceCurrency !== currency) return { valid: false, error: 'Receipt currency must match the invoice currency.' };
  if (!['CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY'].includes(method)) return { valid: false, error: 'Choose a supported receipt method.' };
  const remainingCents = invoiceAmountCents - alreadyReceivedCents;
  if (remainingCents <= 0 || amountCents > remainingCents) return { valid: false, error: 'Receipt exceeds the outstanding invoice balance.' };
  return { valid: true, remainingCents: remainingCents - amountCents, invoiceStatus: amountCents === remainingCents ? 'PAID' : 'PARTIALLY_PAID' };
}
