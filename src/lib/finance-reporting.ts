export type ReportCurrency = 'USD' | 'KES';

export interface RecordedInvoiceForCashMovement {
  status: string;
  currency: string | null;
  amountCents: number;
  paidAt: Date | null;
  createdAt: Date;
}

export interface RecordedExpenseForCashMovement {
  currency: string;
  amountCents: number;
  expenseDate: Date;
}

export interface MonthlyCashMovement {
  month: string;
  USD: { inflowCents: number; outflowCents: number; netCents: number };
  KES: { inflowCents: number; outflowCents: number; netCents: number };
}

export function buildMonthlyRecordedCashMovement(
  invoices: RecordedInvoiceForCashMovement[],
  expenses: RecordedExpenseForCashMovement[],
  start: Date,
  end: Date,
): MonthlyCashMovement[] {
  const months = new Map<string, MonthlyCashMovement>();
  const inRange = (date: Date) => date >= start && date <= end;
  const ensure = (date: Date) => {
    const month = date.toISOString().slice(0, 7);
    if (!months.has(month)) months.set(month, {
      month,
      USD: { inflowCents: 0, outflowCents: 0, netCents: 0 },
      KES: { inflowCents: 0, outflowCents: 0, netCents: 0 },
    });
    return months.get(month)!;
  };
  for (const invoice of invoices) {
    const date = invoice.paidAt ?? invoice.createdAt;
    if (invoice.status === 'PAID' && (invoice.currency === 'USD' || invoice.currency === 'KES') && inRange(date)) {
      ensure(date)[invoice.currency].inflowCents += invoice.amountCents;
    }
  }
  for (const expense of expenses) {
    if ((expense.currency === 'USD' || expense.currency === 'KES') && inRange(expense.expenseDate)) {
      ensure(expense.expenseDate)[expense.currency].outflowCents += expense.amountCents;
    }
  }
  return Array.from(months.values()).sort((a, b) => a.month.localeCompare(b.month)).map((row) => {
    row.USD.netCents = row.USD.inflowCents - row.USD.outflowCents;
    row.KES.netCents = row.KES.inflowCents - row.KES.outflowCents;
    return row;
  });
}

export interface BankStatementForReport {
  currency: string;
  transactionDate: Date;
  direction: string;
  amountCents: number;
  matchType: string;
}

export function summariseBankReconciliation(
  transactions: BankStatementForReport[],
  start: Date,
  end: Date,
) {
  return (['USD', 'KES'] as const).map((currency) => {
    const rows = transactions.filter((row) => row.currency === currency && row.transactionDate >= start && row.transactionDate <= end);
    const credits = rows.filter((row) => row.direction === 'CREDIT');
    const debits = rows.filter((row) => row.direction === 'DEBIT');
    return {
      currency,
      importedCount: rows.length,
      matchedCount: rows.filter((row) => ['PAYMENT', 'INVOICE', 'EXPENSE'].includes(row.matchType)).length,
      unmatchedCount: rows.filter((row) => row.matchType === 'UNMATCHED').length,
      ignoredCount: rows.filter((row) => row.matchType === 'IGNORED').length,
      creditCents: credits.reduce((sum, row) => sum + row.amountCents, 0),
      debitCents: debits.reduce((sum, row) => sum + row.amountCents, 0),
      unmatchedCreditCents: credits.filter((row) => row.matchType === 'UNMATCHED').reduce((sum, row) => sum + row.amountCents, 0),
      unmatchedDebitCents: debits.filter((row) => row.matchType === 'UNMATCHED').reduce((sum, row) => sum + row.amountCents, 0),
    };
  });
}

export function summariseExpensesByCategory(
  expenses: RecordedExpenseForCashMovement[],
  start: Date,
  end: Date,
) {
  const grouped = new Map<string, { category: string; currency: ReportCurrency; amountCents: number; count: number }>();
  for (const expense of expenses as Array<RecordedExpenseForCashMovement & { category?: string }>) {
    if (expense.expenseDate < start || expense.expenseDate > end) continue;
    if (expense.currency !== 'USD' && expense.currency !== 'KES') continue;
    const category = (expense.category ?? 'OTHER').trim() || 'OTHER';
    const key = category + '|' + expense.currency;
    const row = grouped.get(key) ?? { category, currency: expense.currency, amountCents: 0, count: 0 };
    row.amountCents += expense.amountCents;
    row.count += 1;
    grouped.set(key, row);
  }
  return Array.from(grouped.values()).sort((a, b) => a.currency.localeCompare(b.currency) || b.amountCents - a.amountCents || a.category.localeCompare(b.category));
}
