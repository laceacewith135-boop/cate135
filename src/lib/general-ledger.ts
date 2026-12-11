export interface JournalLineInput {
  accountId: number;
  debitCents: number;
  creditCents: number;
  description?: string;
}

export interface JournalLineValidation {
  valid: boolean;
  error?: string;
  totalDebitCents: number;
  totalCreditCents: number;
}

export function validateJournalLines(lines: JournalLineInput[]): JournalLineValidation {
  if (!Array.isArray(lines) || lines.length < 2 || lines.length > 50) {
    return { valid: false, error: 'A journal entry must contain between 2 and 50 lines.', totalDebitCents: 0, totalCreditCents: 0 };
  }
  let totalDebitCents = 0;
  let totalCreditCents = 0;
  for (const line of lines) {
    if (!Number.isSafeInteger(line.accountId) || line.accountId <= 0 ||
        !Number.isSafeInteger(line.debitCents) || line.debitCents < 0 ||
        !Number.isSafeInteger(line.creditCents) || line.creditCents < 0) {
      return { valid: false, error: 'Each line needs a valid account and non-negative whole-cent amounts.', totalDebitCents, totalCreditCents };
    }
    const hasDebit = line.debitCents > 0;
    const hasCredit = line.creditCents > 0;
    if (hasDebit === hasCredit) {
      return { valid: false, error: 'Each line must have either a debit or a credit, never both or neither.', totalDebitCents, totalCreditCents };
    }
    totalDebitCents += line.debitCents;
    totalCreditCents += line.creditCents;
    if (!Number.isSafeInteger(totalDebitCents) || !Number.isSafeInteger(totalCreditCents)) {
      return { valid: false, error: 'Journal totals exceed the supported amount.', totalDebitCents, totalCreditCents };
    }
  }
  if (totalDebitCents !== totalCreditCents) {
    return { valid: false, error: 'Journal entry is not balanced: total debits must equal total credits.', totalDebitCents, totalCreditCents };
  }
  return { valid: true, totalDebitCents, totalCreditCents };
}

export interface TrialBalanceLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: string;
  currency: 'USD' | 'KES';
  debitCents: number;
  creditCents: number;
}

export function calculateTrialBalance(lines: TrialBalanceLine[]) {
  const grouped = new Map<string, TrialBalanceLine>();
  for (const line of lines) {
    const key = line.accountId + '|' + line.currency;
    const row = grouped.get(key) ?? { ...line, debitCents: 0, creditCents: 0 };
    row.debitCents += line.debitCents;
    row.creditCents += line.creditCents;
    grouped.set(key, row);
  }
  const rows = Array.from(grouped.values()).map((row) => {
    const netDebit = row.debitCents - row.creditCents;
    return {
      ...row,
      debitBalanceCents: Math.max(netDebit, 0),
      creditBalanceCents: Math.max(-netDebit, 0),
    };
  }).sort((a, b) => a.currency.localeCompare(b.currency) || a.accountCode.localeCompare(b.accountCode));
  const currencies = (['KES', 'USD'] as const).map((currency) => {
    const selected = rows.filter((row) => row.currency === currency);
    return {
      currency,
      totalDebitCents: selected.reduce((sum, row) => sum + row.debitBalanceCents, 0),
      totalCreditCents: selected.reduce((sum, row) => sum + row.creditBalanceCents, 0),
      isBalanced: selected.reduce((sum, row) => sum + row.debitBalanceCents, 0) === selected.reduce((sum, row) => sum + row.creditBalanceCents, 0),
    };
  });
  return { rows, currencies };
}

export function reverseJournalLines<T extends { accountId: number; debitCents: number; creditCents: number; description?: string }>(lines: T[]): T[] {
  return lines.map((line) => ({
    ...line,
    debitCents: line.creditCents,
    creditCents: line.debitCents,
    description: line.description ? 'Reversal: ' + line.description : 'Reversal',
  }));
}
