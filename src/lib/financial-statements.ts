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

export interface CashFlowJournalLine extends FinancialStatementLine {
  entryId: number;
  entryDate: Date | string;
}

export interface CashFlowRow {
  accountCode: string;
  accountName: string;
  amountCents: number;
}

function cashMovementForEntry(lines: CashFlowJournalLine[]) {
  const cashLines = lines.filter((line) => line.accountCode === '1000' || line.accountCode === '1010');
  const cashDelta = cashLines.reduce((sum, line) => sum + line.debitCents - line.creditCents, 0);
  return { cashDelta, counterpartLines: lines.filter((line) => line.accountCode !== '1000' && line.accountCode !== '1010') };
}

function cashFlowCategory(line: FinancialStatementLine): 'OPERATING' | 'INVESTING' | 'FINANCING' | 'UNCLASSIFIED' {
  if (line.accountType === 'REVENUE' || line.accountType === 'EXPENSE' || ['1100', '2000', '2100'].includes(line.accountCode)) return 'OPERATING';
  if (line.accountType === 'EQUITY' || (line.accountType === 'LIABILITY' && !['2000', '2100'].includes(line.accountCode))) return 'FINANCING';
  if (line.accountType === 'ASSET' && line.accountCode !== '1100') return 'INVESTING';
  return 'UNCLASSIFIED';
}

export function buildCashFlowStatement(lines: CashFlowJournalLine[], fromDate: Date, asOf: Date) {
  const entries = new Map<number, CashFlowJournalLine[]>();
  for (const line of lines) {
    const current = entries.get(line.entryId) ?? [];
    current.push(line);
    entries.set(line.entryId, current);
  }
  return (['KES', 'USD'] as const).map((currency) => {
    const totals: Record<'OPERATING' | 'INVESTING' | 'FINANCING' | 'UNCLASSIFIED', Map<string, CashFlowRow>> = {
      OPERATING: new Map(), INVESTING: new Map(), FINANCING: new Map(), UNCLASSIFIED: new Map(),
    };
    let openingCashCents = 0;
    let netChangeCents = 0;
    let ledgerCashBalanceCents = 0;
    for (const entryLines of entries.values()) {
      const currencyLines = entryLines.filter((line) => line.currency === currency);
      if (!currencyLines.length) continue;
      const { cashDelta, counterpartLines } = cashMovementForEntry(currencyLines);
      const entryDate = new Date(currencyLines[0]!.entryDate);
      if (entryDate <= asOf) ledgerCashBalanceCents += cashDelta;
      if (cashDelta === 0) continue;
      if (entryDate < fromDate) {
        openingCashCents += cashDelta;
        continue;
      }
      if (entryDate > asOf) continue;
      netChangeCents += cashDelta;
      for (const line of counterpartLines) {
        const amountCents = line.creditCents - line.debitCents;
        if (amountCents === 0) continue;
        const category = cashFlowCategory(line);
        const key = line.accountCode + '|' + line.accountName;
        const row = totals[category].get(key) ?? { accountCode: line.accountCode, accountName: line.accountName, amountCents: 0 };
        row.amountCents += amountCents;
        totals[category].set(key, row);
      }
    }
    const rows = (category: keyof typeof totals) => [...totals[category].values()]
      .filter((row) => row.amountCents !== 0)
      .sort((a, b) => a.accountCode.localeCompare(b.accountCode));
    const operating = rows('OPERATING');
    const investing = rows('INVESTING');
    const financing = rows('FINANCING');
    const unclassified = rows('UNCLASSIFIED');
    return {
      currency,
      operating,
      investing,
      financing,
      unclassified,
      operatingNetCents: operating.reduce((sum, row) => sum + row.amountCents, 0),
      investingNetCents: investing.reduce((sum, row) => sum + row.amountCents, 0),
      financingNetCents: financing.reduce((sum, row) => sum + row.amountCents, 0),
      unclassifiedNetCents: unclassified.reduce((sum, row) => sum + row.amountCents, 0),
      openingCashCents,
      netChangeCents,
      closingCashCents: openingCashCents + netChangeCents,
      ledgerCashBalanceCents,
      isReconciled: openingCashCents + netChangeCents === ledgerCashBalanceCents,
    };
  });
}
