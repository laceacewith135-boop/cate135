import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema.ts';
import path from 'node:path';
import fs from 'node:fs';

declare global {
  var _activePgClient: any | undefined;
}

function wrapPgClient(client: PGlite): PGlite {
  const origQuery = client.query.bind(client);
  client.query = ((queryTextOrConfig: any, params?: any[], options?: any) => {
    if (
      typeof queryTextOrConfig === 'object' &&
      queryTextOrConfig !== null &&
      typeof queryTextOrConfig.text === 'string'
    ) {
      return origQuery(queryTextOrConfig.text, queryTextOrConfig.values || params, options);
    }
    return origQuery(queryTextOrConfig, params, options);
  }) as any;

  (client as any).on = (_event: string, _fn: (...args: any[]) => void) => client;
  return client;
}

export const getPgClient = () => {
  if (!global._activePgClient) {
    const isTestProcess =
      process.env['NODE_ENV'] === 'test' ||
      process.argv.includes('--test') ||
      process.execArgv.some((a) => a.includes('--test'));

    let client: PGlite;
    if (isTestProcess) {
      client = new PGlite();
    } else {
      const dataDir = path.resolve(process.cwd(), 'localgrowth_pgdata');
      if (!fs.existsSync(dataDir)) {
        try {
          fs.mkdirSync(dataDir, { recursive: true });
        } catch {
          // ignore
        }
      }
      client = new PGlite(dataDir);
    }

    global._activePgClient = wrapPgClient(client);
  }
  return global._activePgClient;
};

export const createPool = () => getPgClient();

export async function initDbSchema(): Promise<void> {
  let client = getPgClient();
  try {
    await client.waitReady;
  } catch (initErr) {
    console.warn(
      'PGlite data directory failed to initialize; attempting recovery:',
      initErr instanceof Error ? initErr.message : initErr,
    );
    global._activePgClient = undefined;
    const dataDir = path.resolve(process.cwd(), 'localgrowth_pgdata');
    // Do not remove database lock files automatically; another process may own them.
    try {
      // Retry against the existing data directory only. Never delete or replace
      // a user's database automatically: a failed open may be recoverable.
      const retried = wrapPgClient(new PGlite(dataDir));
      await retried.waitReady;
      global._activePgClient = retried;
      client = retried;
    } catch (retryErr) {
      global._activePgClient = undefined;
      throw new Error(
        `Local database could not be opened. Existing data was left untouched at "${dataDir}". Stop the app, make a copy of that directory, then follow the documented recovery/restore procedure. Original error: ${retryErr instanceof Error ? retryErr.message : String(retryErr)}`,
      );
    }
  }

  try {
    const check = await client.query(
      "SELECT 1 FROM information_schema.tables WHERE table_name = 'organizations'",
    );
    if (!check.rows || check.rows.length === 0) {
      const sqlPath = path.resolve(process.cwd(), 'drizzle/0000_adorable_nitro.sql');
      if (fs.existsSync(sqlPath)) {
        const sqlContent = fs.readFileSync(sqlPath, 'utf8');
        const stmts = sqlContent.split('--> statement-breakpoint');
        for (const s of stmts) {
          const trimmed = s.trim();
          if (trimmed) {
            try {
              await client.query(trimmed);
            } catch (migrationError) {
              // Never continue with a partially-created schema. Preserve the data
              // directory and stop so the operator can back it up and investigate.
              throw new Error(
                `Initial schema statement failed; database startup stopped without deleting existing data. Statement: ${trimmed.slice(0, 120)}. Cause: ${migrationError instanceof Error ? migrationError.message : String(migrationError)}`,
              );
            }
          }
        }
      }
    }

    // Ensure idempotent schema upgrades for both existing PGlite data dirs and fresh test DBs
    await client.query(`
      ALTER TABLE websites
        ADD COLUMN IF NOT EXISTS chatbot_config jsonb NOT NULL DEFAULT '{}'::jsonb;
    `);

    // Legacy invoices remain unclassified until an operator explicitly sets a currency.
    // Do not infer a currency from a user's locale or a previous Paystack checkout.
    await client.query(`
      ALTER TABLE invoices ADD COLUMN IF NOT EXISTS currency TEXT;
    `);

    // Customer credit notes are separate immutable source records; original invoices remain intact.
    await client.query(`
      CREATE TABLE IF NOT EXISTS credit_notes (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
        credit_note_number TEXT NOT NULL,
        reason TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        credit_date TIMESTAMP NOT NULL,
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, credit_note_number)
      );
      CREATE INDEX IF NOT EXISTS idx_credit_notes_org_invoice ON credit_notes (organization_id, invoice_id, credit_date);
    `);

    // Customer cash/bank refunds remain separate from receivable credit notes.
    await client.query(`
      CREATE TABLE IF NOT EXISTS customer_refunds (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
        credit_note_id INTEGER NOT NULL REFERENCES credit_notes(id) ON DELETE RESTRICT,
        refund_number TEXT NOT NULL,
        reason TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        method TEXT NOT NULL CHECK (method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY')),
        reference TEXT NOT NULL DEFAULT '',
        refund_date TIMESTAMP NOT NULL,
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, refund_number)
      );
      CREATE INDEX IF NOT EXISTS idx_customer_refunds_org_invoice ON customer_refunds (organization_id, invoice_id, refund_date);
      CREATE INDEX IF NOT EXISTS idx_customer_refunds_org_credit_note ON customer_refunds (organization_id, credit_note_id, refund_date);
    `);

    // Organization-scoped expense ledger. Existing installations are upgraded safely.
    await client.query(`
      CREATE TABLE IF NOT EXISTS expenses (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        description TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'OTHER',
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL DEFAULT 'USD',
        expense_date TIMESTAMP NOT NULL,
        payment_method TEXT NOT NULL DEFAULT 'OTHER',
        vendor TEXT NOT NULL DEFAULT '',
        reference TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_expenses_org_date ON expenses (organization_id, expense_date DESC);
    `);

    // Bank statement reconciliation tables. Currency and direction constraints
    // prevent cross-currency and credit/debit matching mistakes at the storage layer.
    await client.query(`
      CREATE TABLE IF NOT EXISTS bank_accounts (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        bank_name TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        account_last4 TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_bank_accounts_org ON bank_accounts (organization_id, is_active);

      CREATE TABLE IF NOT EXISTS bank_statement_transactions (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        bank_account_id INTEGER NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
        fingerprint TEXT NOT NULL,
        transaction_date TIMESTAMP NOT NULL,
        description TEXT NOT NULL,
        reference TEXT NOT NULL DEFAULT '',
        direction TEXT NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        match_type TEXT NOT NULL DEFAULT 'UNMATCHED',
        matched_record_id INTEGER,
        matched_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (bank_account_id, fingerprint)
      );
      ALTER TABLE bank_statement_transactions DROP CONSTRAINT IF EXISTS bank_statement_transactions_match_type_check;
      ALTER TABLE bank_statement_transactions ADD CONSTRAINT bank_statement_transactions_match_type_check CHECK (match_type IN ('UNMATCHED', 'PAYMENT', 'INVOICE', 'EXPENSE', 'SUPPLIER_PAYMENT', 'CUSTOMER_REFUND', 'IGNORED'));
      CREATE INDEX IF NOT EXISTS idx_bank_statement_org_date ON bank_statement_transactions (organization_id, transaction_date DESC);
      CREATE INDEX IF NOT EXISTS idx_bank_statement_account_match ON bank_statement_transactions (bank_account_id, match_type);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_bank_statement_unique_ledger_match_v3 ON bank_statement_transactions (organization_id, match_type, matched_record_id) WHERE match_type IN ('PAYMENT', 'INVOICE', 'EXPENSE', 'SUPPLIER_PAYMENT', 'CUSTOMER_REFUND') AND matched_record_id IS NOT NULL;
    `);

    // Organization-scoped double-entry general ledger. Posted journal lines are
    // immutable through the API; database checks enforce valid account and line values.
    await client.query(`
      CREATE TABLE IF NOT EXISTS chart_of_accounts (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        account_type TEXT NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
        normal_balance TEXT NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
        is_system BOOLEAN NOT NULL DEFAULT TRUE,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, code)
      );
      CREATE TABLE IF NOT EXISTS journal_entries (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        entry_number TEXT NOT NULL,
        entry_date TIMESTAMP NOT NULL,
        description TEXT NOT NULL,
        reference TEXT NOT NULL DEFAULT '',
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, entry_number)
      );
      CREATE TABLE IF NOT EXISTS journal_entry_lines (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        journal_entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
        account_id INTEGER NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
        description TEXT NOT NULL DEFAULT '',
        debit_cents INTEGER NOT NULL DEFAULT 0,
        credit_cents INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CHECK ((debit_cents > 0 AND credit_cents = 0) OR (credit_cents > 0 AND debit_cents = 0))
      );
      CREATE INDEX IF NOT EXISTS idx_journal_entries_org_date ON journal_entries (organization_id, entry_date DESC);
      CREATE INDEX IF NOT EXISTS idx_journal_lines_org_account ON journal_entry_lines (organization_id, account_id, journal_entry_id);
      CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_entry_lines (journal_entry_id);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS source_type TEXT;
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS source_id INTEGER;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_entries_source_once ON journal_entries (organization_id, source_type, source_id);
      ALTER TABLE journal_entries ADD COLUMN IF NOT EXISTS reversal_of_id INTEGER;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_journal_entries_reversal_once ON journal_entries (organization_id, reversal_of_id) WHERE reversal_of_id IS NOT NULL;
      CREATE TABLE IF NOT EXISTS accounting_periods (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        period_start TIMESTAMP NOT NULL,
        period_end TIMESTAMP NOT NULL,
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
        closed_at TIMESTAMP,
        closed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        reopened_at TIMESTAMP,
        reopened_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CHECK (period_end > period_start),
        UNIQUE (organization_id, period_start)
      );
      CREATE TABLE IF NOT EXISTS accounting_period_events (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        accounting_period_id INTEGER NOT NULL REFERENCES accounting_periods(id) ON DELETE CASCADE,
        action TEXT NOT NULL CHECK (action IN ('CLOSED', 'REOPENED')),
        reason TEXT NOT NULL,
        performed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_accounting_period_events_org_created ON accounting_period_events (organization_id, created_at DESC);
      CREATE OR REPLACE FUNCTION prevent_journal_entry_in_closed_period() RETURNS TRIGGER AS $period_guard$
      BEGIN
        IF TG_OP IN ('UPDATE', 'DELETE') AND EXISTS (
          SELECT 1 FROM accounting_periods p
          WHERE p.organization_id = OLD.organization_id
            AND p.status = 'CLOSED'
            AND OLD.entry_date >= p.period_start
            AND OLD.entry_date < p.period_end
        ) THEN
          RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED';
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') AND EXISTS (
          SELECT 1 FROM accounting_periods p
          WHERE p.organization_id = NEW.organization_id
            AND p.status = 'CLOSED'
            AND NEW.entry_date >= p.period_start
            AND NEW.entry_date < p.period_end
        ) THEN
          RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED';
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END;
      $period_guard$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS trg_prevent_journal_entry_in_closed_period ON journal_entries;
      CREATE TRIGGER trg_prevent_journal_entry_in_closed_period
        BEFORE INSERT OR UPDATE OR DELETE ON journal_entries
        FOR EACH ROW EXECUTE FUNCTION prevent_journal_entry_in_closed_period();
      CREATE OR REPLACE FUNCTION prevent_journal_line_change_in_closed_period() RETURNS TRIGGER AS $line_period_guard$
      DECLARE
        entry_org INTEGER;
        account_org INTEGER;
        entry_date_value TIMESTAMP;
      BEGIN
        IF TG_OP IN ('UPDATE', 'DELETE') AND EXISTS (
          SELECT 1 FROM journal_entries e
          INNER JOIN accounting_periods p ON p.organization_id = e.organization_id
          WHERE e.id = OLD.journal_entry_id
            AND e.organization_id = OLD.organization_id
            AND p.status = 'CLOSED'
            AND e.entry_date >= p.period_start
            AND e.entry_date < p.period_end
        ) THEN
          RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED';
        END IF;
        IF TG_OP IN ('INSERT', 'UPDATE') THEN
          SELECT e.organization_id, e.entry_date INTO entry_org, entry_date_value
            FROM journal_entries e WHERE e.id = NEW.journal_entry_id;
          SELECT a.organization_id INTO account_org
            FROM chart_of_accounts a WHERE a.id = NEW.account_id;
          IF entry_org IS NULL OR account_org IS NULL
            OR entry_org <> NEW.organization_id
            OR account_org <> NEW.organization_id THEN
            RAISE EXCEPTION 'JOURNAL_LINE_ORGANIZATION_MISMATCH';
          END IF;
          IF EXISTS (
            SELECT 1 FROM accounting_periods p
            WHERE p.organization_id = NEW.organization_id
              AND p.status = 'CLOSED'
              AND entry_date_value >= p.period_start
              AND entry_date_value < p.period_end
          ) THEN
            RAISE EXCEPTION 'ACCOUNTING_PERIOD_CLOSED';
          END IF;
        END IF;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END;
      $line_period_guard$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS trg_prevent_journal_line_change_in_closed_period ON journal_entry_lines;
      CREATE TRIGGER trg_prevent_journal_line_change_in_closed_period
        BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines
        FOR EACH ROW EXECUTE FUNCTION prevent_journal_line_change_in_closed_period();
    `);

    // Supplier records and accounts-payable bills. Existing records are never inferred or backfilled.
    await client.query(`
      CREATE TABLE IF NOT EXISTS suppliers (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        contact_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        tax_number TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, name)
      );
      CREATE TABLE IF NOT EXISTS vendor_bills (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
        bill_number TEXT NOT NULL,
        description TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        bill_date TIMESTAMP NOT NULL,
        due_at TIMESTAMP NOT NULL,
        status TEXT NOT NULL DEFAULT 'UNPAID' CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOID')),
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, supplier_id, bill_number)
      );
      CREATE INDEX IF NOT EXISTS idx_vendor_bills_org_due ON vendor_bills (organization_id, due_at, status);
      CREATE TABLE IF NOT EXISTS vendor_bill_payments (
        id SERIAL PRIMARY KEY,
        organization_id INTEGER NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        bill_id INTEGER NOT NULL REFERENCES vendor_bills(id) ON DELETE RESTRICT,
        reference TEXT NOT NULL,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
        currency TEXT NOT NULL CHECK (currency IN ('USD', 'KES')),
        payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY')),
        paid_at TIMESTAMP NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE (organization_id, reference)
      );
      CREATE INDEX IF NOT EXISTS idx_vendor_bill_payments_org_bill ON vendor_bill_payments (organization_id, bill_id, paid_at);
    `);

    await client.query(`ALTER TABLE vendor_bills ADD COLUMN IF NOT EXISTS expense_category TEXT NOT NULL DEFAULT 'OTHER'`);

    // Align persisted defaults with the supported local-first Ollama model.
    // This also upgrades existing databases whose original defaults referenced Gemini.
    await client.query(`
      ALTER TABLE ai_conversations ALTER COLUMN model SET DEFAULT 'qwen3:1.7b';
      ALTER TABLE ai_messages ALTER COLUMN model SET DEFAULT 'qwen3:1.7b';
      ALTER TABLE ai_runs ALTER COLUMN model SET DEFAULT 'qwen3:1.7b';
      ALTER TABLE ai_runs ALTER COLUMN provider SET DEFAULT 'OLLAMA';
    `);

    // Ensure multi-tenant and lookup indexes exist on both PGlite and PostgreSQL
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_sessions_user_expires ON sessions (user_id, expires_at);
      CREATE INDEX IF NOT EXISTS idx_org_memberships_user_org ON organization_memberships (user_id, organization_id);
      CREATE INDEX IF NOT EXISTS idx_businesses_org_status ON businesses (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_contacts_org_created ON contacts (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_contacts_org_status ON contacts (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_pipeline_stages_org_pos ON pipeline_stages (organization_id, position);
      CREATE INDEX IF NOT EXISTS idx_deals_org_status_stage ON deals (organization_id, status, stage_id);
      CREATE INDEX IF NOT EXISTS idx_appointments_org_starts ON appointments (organization_id, starts_at);
      CREATE INDEX IF NOT EXISTS idx_tasks_org_status_due ON tasks (organization_id, status, due_at);
      CREATE INDEX IF NOT EXISTS idx_invoices_org_status ON invoices (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_campaigns_org_created ON campaigns (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_reviews_org_reviewed ON reviews (organization_id, reviewed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_conversations_org_last_msg ON conversations (organization_id, last_message_at DESC);
      CREATE INDEX IF NOT EXISTS idx_messages_conv_created ON messages (conversation_id, created_at ASC);
      CREATE INDEX IF NOT EXISTS idx_notifications_org_created ON notifications (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_activity_logs_org_created ON activity_logs (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_website_pages_site_sort ON website_pages (website_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_website_media_org_created ON website_media (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_forms_org_updated ON forms (organization_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_form_submissions_form_created ON form_submissions (form_id, created_at DESC);
    `);

    // New installations create their first owner through the registration flow.
    // Never create a predictable administrator account or password during startup.

  } catch (err) {
    console.error('Failed to initialize database schema:', err);
    throw err;
  }
}

const dynamicPgClient = new Proxy({} as PGlite, {
  get(_target, prop) {
    const active = getPgClient();
    const val = Reflect.get(active, prop, active);
    return typeof val === 'function' ? val.bind(active) : val;
  },
});

export const db = drizzle(dynamicPgClient, { schema });
