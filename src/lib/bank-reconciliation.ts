import { createHash } from 'node:crypto';

export type BankCurrency = 'USD' | 'KES';
export type BankDirection = 'CREDIT' | 'DEBIT';
export interface ParsedBankRow {
  fingerprint: string;
  transactionDate: Date;
  description: string;
  reference: string;
  direction: BankDirection;
  amountCents: number;
  currency: BankCurrency;
}
export interface BankCsvParseResult {
  rows: ParsedBankRow[];
  errors: Array<{ line: number; message: string }>;
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      values.push(value.trim());
      value = '';
    } else {
      value += char;
    }
  }
  if (quoted) throw new Error('Unclosed quoted CSV field.');
  values.push(value.trim());
  return values;
}

function parseStatementDate(raw: string): Date | null {
  const value = raw.trim();
  let date: Date;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value);
  if (dmy) {
    // Bank statements commonly use DD/MM/YYYY; do not guess US MM/DD/YYYY.
    const hour = dmy[4] ? Number(dmy[4]) : 12;
    const minute = dmy[5] ? Number(dmy[5]) : 0;
    const second = dmy[6] ? Number(dmy[6]) : 0;
    if (hour > 23 || minute > 59 || second > 59) return null;
    date = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), hour, minute, second));
    if (date.getUTCDate() !== Number(dmy[1]) || date.getUTCMonth() !== Number(dmy[2]) - 1) return null;
  } else {
    date = new Date(value);
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseMagnitude(raw: string): number | null {
  const normalized = raw.replace(/[\s,]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const amountCents = Math.round(Number(normalized) * 100);
  if (!Number.isSafeInteger(amountCents) || amountCents < 0 || amountCents > 2_000_000_000) return null;
  return amountCents;
}

function parseSignedAmount(raw: string): { amountCents: number; direction: BankDirection } | null {
  const normalized = raw.replace(/[\s,]/g, '');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const amount = Number(normalized);
  if (!Number.isFinite(amount) || amount === 0) return null;
  const amountCents = Math.round(Math.abs(amount) * 100);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 2_000_000_000) return null;
  return { amountCents, direction: amount > 0 ? 'CREDIT' : 'DEBIT' };
}

export function parseBankStatementCsv(csv: string, accountCurrency: BankCurrency): BankCsvParseResult {
  const errors: BankCsvParseResult['errors'] = [];
  const rows: ParsedBankRow[] = [];
  if (csv.length > 1_000_000) return { rows, errors: [{ line: 1, message: 'CSV exceeds the 1 MB import limit.' }] };
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return { rows, errors: [{ line: 1, message: 'CSV needs a header and at least one transaction.' }] };
  if (lines.length > 1001) return { rows, errors: [{ line: 1, message: 'CSV is limited to 1,000 transactions per import.' }] };

  let headers: string[];
  try {
    headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase().replace(/[\s-]+/g, '_').replace(/[^a-z0-9_]/g, ''));
  } catch {
    return { rows, errors: [{ line: 1, message: 'Invalid CSV header row.' }] };
  }
  const find = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const dateIndex = find('date', 'transaction_date', 'transactiondate', 'completion_time', 'completion_date', 'value_date');
  const descriptionIndex = find('description', 'details', 'narration', 'transaction_details');
  const amountIndex = find('amount', 'signed_amount');
  const creditIndex = find('credit', 'paid_in', 'deposit', 'deposits', 'money_in');
  const debitIndex = find('debit', 'withdrawn', 'withdrawal', 'withdrawals', 'money_out');
  const currencyIndex = find('currency');
  const referenceIndex = find('reference', 'transaction_id', 'ref', 'receipt_no', 'receipt_number');
  if (dateIndex < 0 || descriptionIndex < 0 || (amountIndex < 0 && creditIndex < 0 && debitIndex < 0)) {
    return { rows, errors: [{ line: 1, message: 'Required columns: date, description, and either signed amount or credit/debit columns. Optional: reference, currency.' }] };
  }

  const fingerprintOccurrences = new Map<string, number>();
  for (let i = 1; i < lines.length; i += 1) {
    let values: string[];
    try {
      values = parseCsvLine(lines[i]);
    } catch {
      errors.push({ line: i + 1, message: 'Malformed quoted CSV row.' });
      continue;
    }
    const date = parseStatementDate(values[dateIndex] ?? '');
    const description = (values[descriptionIndex] ?? '').trim();
    let signed = amountIndex >= 0 && (values[amountIndex] ?? '').trim()
      ? parseSignedAmount(values[amountIndex] ?? '')
      : null;
    if (!signed && (amountIndex < 0 || !(values[amountIndex] ?? '').trim())) {
      const creditRaw = creditIndex >= 0 ? (values[creditIndex] ?? '').trim() : '';
      const debitRaw = debitIndex >= 0 ? (values[debitIndex] ?? '').trim() : '';
      const credit = creditRaw ? parseMagnitude(creditRaw) : 0;
      const debit = debitRaw ? parseMagnitude(debitRaw) : 0;
      if (credit !== null && debit !== null && ((credit > 0 && debit > 0) || credit + debit > 0)) {
        if (credit > 0 && debit === 0) signed = { amountCents: credit, direction: 'CREDIT' };
        else if (debit > 0 && credit === 0) signed = { amountCents: debit, direction: 'DEBIT' };
      }
    }
    const rowCurrency = currencyIndex >= 0 ? (values[currencyIndex] ?? '').trim().toUpperCase() : accountCurrency;
    if (!date) errors.push({ line: i + 1, message: 'Invalid date; use ISO date/time or DD/MM/YYYY with optional time.' });
    if (!description || description.length > 500) errors.push({ line: i + 1, message: 'Description is required and must be at most 500 characters.' });
    if (!signed) errors.push({ line: i + 1, message: 'Enter one non-zero credit or debit amount with at most two decimal places. For signed amount columns, negative values are debits.' });
    if (rowCurrency !== accountCurrency) errors.push({ line: i + 1, message: 'Transaction currency does not match the selected bank account currency.' });
    if (!date || !signed || !description || description.length > 500 || rowCurrency !== accountCurrency) continue;

    const reference = referenceIndex >= 0 ? (values[referenceIndex] ?? '').trim().slice(0, 180) : '';
    const canonical = [date.toISOString(), description.toLowerCase(), reference, signed.direction, signed.amountCents, accountCurrency].join('|');
    const occurrence = fingerprintOccurrences.get(canonical) ?? 0;
    fingerprintOccurrences.set(canonical, occurrence + 1);
    const fingerprint = createHash('sha256').update(canonical + '|' + occurrence).digest('hex');
    rows.push({ fingerprint, transactionDate: date, description, reference, direction: signed.direction, amountCents: signed.amountCents, currency: accountCurrency });
  }
  return { rows, errors };
}

export function bankMatchIsCompatible(
  bank: Pick<ParsedBankRow, 'direction' | 'amountCents' | 'currency'>,
  target: { type: 'PAYMENT' | 'INVOICE' | 'EXPENSE' | 'SUPPLIER_PAYMENT' | 'CUSTOMER_REFUND'; amountCents: number; currency: string; status?: string; paymentMethod?: string },
): boolean {
  const expectedDirection = target.type === 'EXPENSE' || target.type === 'SUPPLIER_PAYMENT' || target.type === 'CUSTOMER_REFUND' ? 'DEBIT' : 'CREDIT';
  if (bank.direction !== expectedDirection || bank.amountCents !== target.amountCents || bank.currency !== target.currency) return false;
  if (target.type === 'PAYMENT' && target.status !== 'SUCCESS') return false;
  if (target.type === 'INVOICE' && target.status !== 'PAID') return false;
  if (target.type === 'EXPENSE' && !['BANK_TRANSFER', 'CARD', 'MOBILE_MONEY'].includes(target.paymentMethod ?? '')) return false;
  if (target.type === 'SUPPLIER_PAYMENT' && !['BANK_TRANSFER', 'CARD', 'MOBILE_MONEY'].includes(target.paymentMethod ?? '')) return false;
  if (target.type === 'CUSTOMER_REFUND' && !['BANK_TRANSFER', 'CARD', 'MOBILE_MONEY'].includes(target.paymentMethod ?? '')) return false;
  return true;
}

export interface LedgerPostingLine {
  accountCode: string;
  debitCents: number;
  creditCents: number;
}

export function ledgerPostingMatchesBankRow(
  bank: Pick<ParsedBankRow, 'direction' | 'amountCents' | 'currency'>,
  target: { type: 'PAYMENT' | 'EXPENSE' | 'SUPPLIER_PAYMENT' | 'CUSTOMER_REFUND'; amountCents: number; currency: string },
  sourceType: string | null,
  entryCurrency: string,
  lines: LedgerPostingLine[],
): boolean {
  if (!Number.isSafeInteger(target.amountCents) || target.amountCents <= 0 ||
      target.amountCents !== bank.amountCents || target.currency !== bank.currency ||
      entryCurrency !== bank.currency || lines.length !== 2) return false;
  const debitTotal = lines.reduce((sum, line) => sum + line.debitCents, 0);
  const creditTotal = lines.reduce((sum, line) => sum + line.creditCents, 0);
  if (debitTotal !== target.amountCents || creditTotal !== target.amountCents) return false;
  if (target.type === 'PAYMENT') {
    return bank.direction === 'CREDIT' && (sourceType === 'PAYSTACK_PAYMENT' || sourceType === 'MANUAL_RECEIPT') &&
      lines.some((line) => line.accountCode === '1010' && line.debitCents === target.amountCents && line.creditCents === 0) &&
      lines.some((line) => line.accountCode === '1100' && line.creditCents === target.amountCents && line.debitCents === 0);
  }
  if (target.type === 'CUSTOMER_REFUND') {
    return bank.direction === 'DEBIT' && sourceType === 'CUSTOMER_REFUND' &&
      lines.some((line) => line.accountCode === '1100' && line.debitCents === target.amountCents && line.creditCents === 0) &&
      lines.some((line) => line.accountCode === '1010' && line.creditCents === target.amountCents && line.debitCents === 0);
  }
  if (target.type === 'SUPPLIER_PAYMENT') {
    return bank.direction === 'DEBIT' && sourceType === 'VENDOR_BILL_PAYMENT' &&
      lines.some((line) => line.accountCode === '2000' && line.debitCents === target.amountCents && line.creditCents === 0) &&
      lines.some((line) => line.accountCode === '1010' && line.creditCents === target.amountCents && line.debitCents === 0);
  }
  return bank.direction === 'DEBIT' && sourceType === 'EXPENSE' &&
    lines.some((line) => line.accountCode === '1010' && line.creditCents === target.amountCents && line.debitCents === 0) &&
    lines.some((line) => /^5[0-9]{3}$/.test(line.accountCode) && line.debitCents === target.amountCents && line.creditCents === 0);
}
