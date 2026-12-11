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
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (dmy) {
    // Bank statements commonly use DD/MM/YYYY; do not guess US MM/DD/YYYY.
    date = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12));
    if (date.getUTCDate() !== Number(dmy[1]) || date.getUTCMonth() !== Number(dmy[2]) - 1) return null;
  } else {
    date = new Date(value);
  }
  return Number.isNaN(date.getTime()) ? null : date;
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
    headers = parseCsvLine(lines[0]).map((header) => header.toLowerCase().replace(/[\s-]+/g, '_'));
  } catch {
    return { rows, errors: [{ line: 1, message: 'Invalid CSV header row.' }] };
  }
  const find = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const dateIndex = find('date', 'transaction_date', 'transactiondate');
  const descriptionIndex = find('description', 'details', 'narration', 'transaction_details');
  const amountIndex = find('amount', 'signed_amount');
  const currencyIndex = find('currency');
  const referenceIndex = find('reference', 'transaction_id', 'ref');
  if (dateIndex < 0 || descriptionIndex < 0 || amountIndex < 0) {
    return { rows, errors: [{ line: 1, message: 'Required columns: date, description, amount. Optional: reference, currency.' }] };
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
    const signed = parseSignedAmount(values[amountIndex] ?? '');
    const rowCurrency = currencyIndex >= 0 ? (values[currencyIndex] ?? '').trim().toUpperCase() : accountCurrency;
    if (!date) errors.push({ line: i + 1, message: 'Invalid date; use YYYY-MM-DD or DD/MM/YYYY.' });
    if (!description || description.length > 500) errors.push({ line: i + 1, message: 'Description is required and must be at most 500 characters.' });
    if (!signed) errors.push({ line: i + 1, message: 'Amount must be a non-zero number with at most two decimal places; negative values are debits.' });
    if (rowCurrency !== accountCurrency) errors.push({ line: i + 1, message: 'Transaction currency does not match the selected bank account currency.' });
    if (!date || !signed || !description || description.length > 500 || rowCurrency !== accountCurrency) continue;

    const reference = referenceIndex >= 0 ? (values[referenceIndex] ?? '').trim().slice(0, 180) : '';
    const canonical = [date.toISOString().slice(0, 10), description.toLowerCase(), reference, signed.direction, signed.amountCents, accountCurrency].join('|');
    const occurrence = fingerprintOccurrences.get(canonical) ?? 0;
    fingerprintOccurrences.set(canonical, occurrence + 1);
    const fingerprint = createHash('sha256').update(canonical + '|' + occurrence).digest('hex');
    rows.push({ fingerprint, transactionDate: date, description, reference, direction: signed.direction, amountCents: signed.amountCents, currency: accountCurrency });
  }
  return { rows, errors };
}

export function bankMatchIsCompatible(
  bank: Pick<ParsedBankRow, 'direction' | 'amountCents' | 'currency'>,
  target: { type: 'PAYMENT' | 'EXPENSE'; amountCents: number; currency: string; status?: string },
): boolean {
  const expectedDirection = target.type === 'PAYMENT' ? 'CREDIT' : 'DEBIT';
  if (bank.direction !== expectedDirection || bank.amountCents !== target.amountCents || bank.currency !== target.currency) return false;
  if (target.type === 'PAYMENT' && target.status !== 'SUCCESS') return false;
  return true;
}
