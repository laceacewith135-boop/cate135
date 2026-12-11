export interface CreditNoteValidationInput {
  amountCents: number;
  invoiceAmountCents: number;
  alreadyCreditedCents: number;
  paidCents: number;
  currency: string | null;
  invoiceCurrency: string | null;
  invoiceStatus: string;
}
export type CreditNoteValidation =
  | { valid: true; remainingReceivableCents: number; remainingCreditableCents: number }
  | { valid: false; error: string };

export function validateCreditNote(input: CreditNoteValidationInput): CreditNoteValidation {
  const values = [input.amountCents, input.invoiceAmountCents, input.alreadyCreditedCents, input.paidCents];
  if (values.some(value => !Number.isSafeInteger(value) || value < 0) ||
      input.amountCents <= 0 || input.invoiceAmountCents <= 0) {
    return { valid: false, error: 'Amounts must be positive safe integer cents.' };
  }
  if (input.currency !== 'KES' && input.currency !== 'USD') {
    return { valid: false, error: 'Choose a supported credit-note currency.' };
  }
  if (input.invoiceCurrency !== input.currency) {
    return { valid: false, error: 'Credit-note currency must match the original invoice.' };
  }
  if (['DRAFT', 'VOID'].includes(input.invoiceStatus)) {
    return { valid: false, error: 'Only issued invoices can receive a credit note.' };
  }
  if (input.alreadyCreditedCents > input.invoiceAmountCents) {
    return { valid: false, error: 'Existing credits exceed the invoice amount; review the ledger.' };
  }
  const remainingCreditableCents = input.invoiceAmountCents - input.alreadyCreditedCents;
  if (input.amountCents > remainingCreditableCents) {
    return { valid: false, error: 'A credit note cannot exceed the remaining uncredited invoice value.' };
  }
  const remainingReceivableCents = Math.max(0,
    input.invoiceAmountCents - input.alreadyCreditedCents - input.paidCents - input.amountCents);
  return { valid: true, remainingReceivableCents, remainingCreditableCents: remainingCreditableCents - input.amountCents };
}
