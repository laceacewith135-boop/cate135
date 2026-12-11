export type LedgerCurrency = 'KES' | 'USD';
export type LedgerAccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';

export interface FinancialStatementLine {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: LedgerAccountType;
  normalBalance: 'DEBIT' | 'CREDIT';
  currency: LedgerCurrency;
  debitCents: number;
  creditCents: number;
}

export interface StatementAccountRow {
  accountId: number;
  accountCode: string;
  accountName: string;
  amountCents: number;
}

function groupedBalances(lines: FinancialStatementLine[]) {
  const grouped = new Map<string, { line: FinancialStatementLine; debit: number; credit: number }>();
  for (const line of lines) {
    const key = line.accountId + '|' + line.currency;
    const row = grouped.get(key) ?? { line, debit: 0, credit: 0 };
    row.debit += line.debitCents;
    row.credit += line.creditCents;
    grouped.set(key, row);
  }
  return [...grouped.values()].map(({ line, debit, credit }) => ({
    ...line,
    debitCents: debit,
    creditCents: credit,
    balanceCents: line.normalBalance === 'DEBIT' ? debit - credit : credit - debit,
  }));
}

function rowsFor(lines: ReturnType<typeof groupedBalances>, type: LedgerAccountType, currency: LedgerCurrency): StatementAccountRow[] {
  return lines.filter((line) => line.accountType === type && line.currency === currency && line.balanceCents !== 0)
    .sort((a, b) => a.accountCode.localeCompare(b.accountCode))
    .map((line) => ({ accountId: line.accountId, accountCode: line.accountCode, accountName: line.accountName, amountCents: line.balanceCents }));
}

function sumRows(rows: StatementAccountRow[]) {
  return rows.reduce((sum, row) => sum + row.amountCents, 0);
}

export function buildIncomeStatement(lines: FinancialStatementLine[]) {
  const balances = groupedBalances(lines);
  return (['KES', 'USD'] as const).map((currency) => {
    const revenue = rowsFor(balances, 'REVENUE', currency);
    const expenses = rowsFor(balances, 'EXPENSE', currency);
    const totalRevenueCents = sumRows(revenue);
    const totalExpenseCents = sumRows(expenses);
    return {
      currency,
      revenue,
      expenses,
      totalRevenueCents,
      totalExpenseCents,
      netIncomeCents: totalRevenueCents - totalExpenseCents,
    };
  });
}

export function buildBalanceSheet(lines: FinancialStatementLine[]) {
  const balances = groupedBalances(lines);
  return (['KES', 'USD'] as const).map((currency) => {
    const assets = rowsFor(balances, 'ASSET', currency);
    const liabilities = rowsFor(balances, 'LIABILITY', currency);
    const equity = rowsFor(balances, 'EQUITY', currency);
    const revenue = sumRows(rowsFor(balances, 'REVENUE', currency));
    const expenses = sumRows(rowsFor(balances, 'EXPENSE', currency));
    const currentEarningsCents = revenue - expenses;
    const totalAssetsCents = sumRows(assets);
    const totalLiabilitiesCents = sumRows(liabilities);
    const totalEquityCents = sumRows(equity) + currentEarningsCents;
    const totalLiabilitiesAndEquityCents = totalLiabilitiesCents + totalEquityCents;
    return {
      currency,
      assets,
      liabilities,
      equity,
      currentEarningsCents,
      totalAssetsCents,
      totalLiabilitiesCents,
      totalEquityCents,
      totalLiabilitiesAndEquityCents,
      differenceCents: totalAssetsCents - totalLiabilitiesAndEquityCents,
      isBalanced: totalAssetsCents === totalLiabilitiesAndEquityCents,
    };
  });
}
