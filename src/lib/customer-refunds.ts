export interface CustomerRefundInput {
  amountCents: number;
  creditNoteAmountCents: number;
  alreadyRefundedForCreditNoteCents: number;
  verifiedPaymentsCents: number;
  totalCreditedCents: number;
  totalRefundedCents: number;
  currency: string;
  creditNoteCurrency: string;
  method: string;
}
export type CustomerRefundResult =
  | { valid: true; remainingCreditNoteRefundCents: number; remainingCustomerRefundCapacityCents: number }
  | { valid: false; error: string };

export function validateCustomerRefund(input: CustomerRefundInput): CustomerRefundResult {
  const amounts = [input.amountCents, input.creditNoteAmountCents, input.alreadyRefundedForCreditNoteCents, input.verifiedPaymentsCents, input.totalCreditedCents, input.totalRefundedCents];
  if (amounts.some(value => !Number.isSafeInteger(value) || value < 0) || input.amountCents <= 0 || input.creditNoteAmountCents <= 0) {
    return { valid: false, error: 'Refund amounts must be positive safe integer cents.' };
  }
  if (!['KES', 'USD'].includes(input.currency) || input.currency !== input.creditNoteCurrency) {
    return { valid: false, error: 'Refund currency must match the posted credit note.' };
  }
  if (!['CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY'].includes(input.method)) {
    return { valid: false, error: 'Choose a supported refund method.' };
  }
  const noteCapacity = input.creditNoteAmountCents - input.alreadyRefundedForCreditNoteCents;
  const customerCapacity = Math.min(input.verifiedPaymentsCents, input.totalCreditedCents) - input.totalRefundedCents;
  if (noteCapacity <= 0 || customerCapacity <= 0) return { valid: false, error: 'There is no verified refundable balance.' };
  if (input.amountCents > noteCapacity || input.amountCents > customerCapacity) {
    return { valid: false, error: 'Refund exceeds the remaining verified credit or amount received from the customer.' };
  }
  return { valid: true, remainingCreditNoteRefundCents: noteCapacity - input.amountCents, remainingCustomerRefundCapacityCents: customerCapacity - input.amountCents };
}
