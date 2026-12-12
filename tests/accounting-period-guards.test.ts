import assert from 'node:assert/strict';
import test from 'node:test';
import { getPgClient, initDbSchema } from '../src/db/index.ts';

test('PGlite enforces closed-period journal immutability and same-workspace journal lines', async () => {
  process.env.NODE_ENV = 'test';
  await initDbSchema();
  const client = getPgClient();
  const [org] = (await client.query(
    "INSERT INTO organizations (name, slug) VALUES ('Accounting Guard Test', 'accounting-guard-test') RETURNING id",
  )).rows as Array<{ id: number }>;
  const [otherOrg] = (await client.query(
    "INSERT INTO organizations (name, slug) VALUES ('Other Guard Test', 'other-accounting-guard-test') RETURNING id",
  )).rows as Array<{ id: number }>;
  const [cash] = (await client.query(
    "INSERT INTO chart_of_accounts (organization_id, code, name, account_type, normal_balance) VALUES ($1, '1010', 'Bank', 'ASSET', 'DEBIT') RETURNING id",
    [org.id],
  )).rows as Array<{ id: number }>;
  const [capital] = (await client.query(
    "INSERT INTO chart_of_accounts (organization_id, code, name, account_type, normal_balance) VALUES ($1, '3000', 'Capital', 'EQUITY', 'CREDIT') RETURNING id",
    [org.id],
  )).rows as Array<{ id: number }>;
  const [foreignAccount] = (await client.query(
    "INSERT INTO chart_of_accounts (organization_id, code, name, account_type, normal_balance) VALUES ($1, '1010', 'Foreign bank', 'ASSET', 'DEBIT') RETURNING id",
    [otherOrg.id],
  )).rows as Array<{ id: number }>;
  const [entry] = (await client.query(
    "INSERT INTO journal_entries (organization_id, entry_number, entry_date, description, currency) VALUES ($1, 'JE-TEST-001', '2026-12-05', 'Opening capital', 'KES') RETURNING id",
    [org.id],
  )).rows as Array<{ id: number }>;
  await client.query(
    "INSERT INTO journal_entry_lines (organization_id, journal_entry_id, account_id, debit_cents, credit_cents) VALUES ($1, $2, $3, 10000, 0), ($1, $2, $4, 0, 10000)",
    [org.id, entry.id, cash.id, capital.id],
  );

  await assert.rejects(
    client.query(
      "INSERT INTO journal_entry_lines (organization_id, journal_entry_id, account_id, debit_cents, credit_cents) VALUES ($1, $2, $3, 100, 0)",
      [org.id, entry.id, foreignAccount.id],
    ),
    /JOURNAL_LINE_ORGANIZATION_MISMATCH/,
  );

  await client.query(
    "INSERT INTO accounting_periods (organization_id, period_start, period_end, status) VALUES ($1, '2026-12-01', '2027-01-01', 'CLOSED')",
    [org.id],
  );
  await assert.rejects(
    client.query("UPDATE journal_entry_lines SET debit_cents = 9000 WHERE journal_entry_id = $1", [entry.id]),
    /ACCOUNTING_PERIOD_CLOSED/,
  );
  await assert.rejects(
    client.query("DELETE FROM journal_entry_lines WHERE journal_entry_id = $1", [entry.id]),
    /ACCOUNTING_PERIOD_CLOSED/,
  );
  await assert.rejects(
    client.query("UPDATE journal_entries SET description = 'Changed after close' WHERE id = $1", [entry.id]),
    /ACCOUNTING_PERIOD_CLOSED/,
  );
  await assert.rejects(
    client.query("DELETE FROM journal_entries WHERE id = $1", [entry.id]),
    /ACCOUNTING_PERIOD_CLOSED/,
  );
});
