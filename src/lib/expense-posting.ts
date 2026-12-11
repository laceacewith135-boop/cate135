export interface ExpensePostingAccounts {
  expenseCode: string;
  paymentCode: string;
}

const EXPENSE_ACCOUNT_CODES: Record<string, string> = {
  ADVERTISING: '5000',
  SOFTWARE: '5100',
  PAYROLL: '5200',
  CONTRACTORS: '5300',
  TRAVEL: '5400',
  OFFICE: '5500',
  EQUIPMENT: '5600',
  TAXES: '5700',
  FEES: '5800',
  OTHER: '5900',
};

export function getExpensePostingAccounts(category: string, paymentMethod: string): ExpensePostingAccounts | null {
  const expenseCode = EXPENSE_ACCOUNT_CODES[category];
  const paymentCode = paymentMethod === 'CASH'
    ? '1000'
    : ['CARD', 'BANK_TRANSFER', 'MOBILE_MONEY'].includes(paymentMethod)
      ? '1010'
      : null;
  return expenseCode && paymentCode ? { expenseCode, paymentCode } : null;
}
