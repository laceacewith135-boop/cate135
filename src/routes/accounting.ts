import { and, asc, desc, eq, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { accountingPeriodEvents, accountingPeriods, businesses, chartOfAccounts, contacts, creditNotes, customerRefunds, expenses, invoices, journalEntries, journalEntryLines, paymentTransactions, users } from '../db/schema.ts';
import { calculateTrialBalance, reverseJournalLines, validateJournalLines } from '../lib/general-ledger.ts';
import { buildBalanceSheet, buildCashFlowStatement, buildIncomeStatement, type CashFlowJournalLine, type FinancialStatementLine } from '../lib/financial-statements.ts';
import { getExpensePostingAccounts } from '../lib/expense-posting.ts';
import { validateManualReceipt } from '../lib/manual-receipts.ts';
import { calculateReceivableAging, summarizeReceivables, calculateReceivablesControl } from '../lib/receivables.ts';
import { validateCreditNote } from '../lib/credit-notes.ts';
import { validateCustomerRefund } from '../lib/customer-refunds.ts';
import {
  type AuthRequest,
  requireAuth,
  requireModuleAccess,
  requireOrganization,
  requireRole,
} from '../middleware/auth.ts';

const router = Router();
const WRITE_ROLES = ['OWNER', 'AGENCY_OWNER', 'ADMIN', 'AGENCY_ADMIN', 'ACCOUNT_OWNER', 'ACCOUNT_ADMIN', 'MANAGER'] as const;
const DEFAULT_ACCOUNTS = [
  { code: '1000', name: 'Cash on Hand', accountType: 'ASSET', normalBalance: 'DEBIT' },
  { code: '1010', name: 'Bank', accountType: 'ASSET', normalBalance: 'DEBIT' },
  { code: '1100', name: 'Accounts Receivable', accountType: 'ASSET', normalBalance: 'DEBIT' },
  { code: '2000', name: 'Accounts Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '2100', name: 'Tax Payable', accountType: 'LIABILITY', normalBalance: 'CREDIT' },
  { code: '3000', name: "Owner's Capital", accountType: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '3100', name: 'Retained Earnings', accountType: 'EQUITY', normalBalance: 'CREDIT' },
  { code: '4000', name: 'Service Revenue', accountType: 'REVENUE', normalBalance: 'CREDIT' },
  { code: '4100', name: 'Other Income', accountType: 'REVENUE', normalBalance: 'CREDIT' },
  { code: '5000', name: 'Advertising Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5100', name: 'Software Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5200', name: 'Payroll Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5300', name: 'Contractor Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5400', name: 'Travel Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5500', name: 'Office Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5600', name: 'Equipment Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5700', name: 'Tax Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5800', name: 'Bank and Payment Fees', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
  { code: '5900', name: 'Other Expense', accountType: 'EXPENSE', normalBalance: 'DEBIT' },
] as const;

const journalSchema = z.object({
  entryDate: z.string().min(10).max(30),
  description: z.string().trim().min(3).max(240),
  reference: z.string().trim().max(120).default(''),
  currency: z.enum(['KES', 'USD']),
  lines: z.array(z.object({
    accountId: z.number().int().positive(),
    description: z.string().trim().max(180).default(''),
    debitCents: z.number().int().nonnegative().max(2_000_000_000),
    creditCents: z.number().int().nonnegative().max(2_000_000_000),
  })).min(2).max(50),
});

const customAccountSchema = z.object({
  code: z.string().trim().regex(/^[A-Z0-9-]{3,12}$/i, 'Use 3–12 letters, numbers or hyphens for the account code.'),
  name: z.string().trim().min(2).max(100),
  accountType: z.enum(['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE']),
  normalBalance: z.enum(['DEBIT', 'CREDIT']),
}).superRefine((value, context) => {
  const expected = ['ASSET', 'EXPENSE'].includes(value.accountType) ? 'DEBIT' : 'CREDIT';
  if (value.normalBalance !== expected) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['normalBalance'], message: value.accountType + ' accounts must use a ' + expected.toLowerCase() + ' normal balance.' });
  }
});

function parseAsOf(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T23:59:59.999Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

function isClosedAccountingPeriodError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('ACCOUNTING_PERIOD_CLOSED');
}

async function ensureDefaultAccounts(organizationId: number) {
  await db.insert(chartOfAccounts).values(DEFAULT_ACCOUNTS.map((account) => ({
    ...account,
    organizationId,
    isSystem: true,
  }))).onConflictDoNothing();
}

router.use(requireAuth, requireOrganization, requireModuleAccess('payments', 'read'));

const PERIOD_ADMIN_ROLES = ['OWNER', 'AGENCY_OWNER', 'ADMIN', 'AGENCY_ADMIN'] as const;
const periodActionSchema = z.object({
  periodStart: z.string().regex(/^\d{4}-\d{2}-01$/, 'Choose the first day of a month.'),
  reason: z.string().trim().min(5).max(240),
});

router.get('/periods', async (req: AuthRequest, res) => {
  try {
    const periods = await db.select().from(accountingPeriods)
      .where(eq(accountingPeriods.organizationId, req.activeOrg!.id))
      .orderBy(desc(accountingPeriods.periodStart));
    const events = periods.length ? await db.select({ event: accountingPeriodEvents, performerName: users.fullName })
      .from(accountingPeriodEvents)
      .leftJoin(users, eq(accountingPeriodEvents.performedByUserId, users.id))
      .where(eq(accountingPeriodEvents.organizationId, req.activeOrg!.id))
      .orderBy(desc(accountingPeriodEvents.createdAt)) : [];
    res.json({ periods, events });
  } catch (error) {
    console.error('Load accounting periods failed:', error);
    res.status(500).json({ error: 'Could not load accounting periods.' });
  }
});

router.post('/periods/close', requireModuleAccess('payments', 'write'), requireRole(PERIOD_ADMIN_ROLES), async (req: AuthRequest, res) => {
  const parsed = periodActionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Choose a valid month and provide a reason for closing it.' });
    return;
  }
  const start = new Date(parsed.data.periodStart + 'T00:00:00.000Z');
  if (start.toISOString().slice(0, 10) !== parsed.data.periodStart) {
    res.status(400).json({ error: 'Invalid accounting month.' });
    return;
  }
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const organizationId = req.activeOrg!.id;
  try {
    const entries = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      gte(journalEntries.entryDate, start),
      lt(journalEntries.entryDate, end),
    ));
    if (entries.length) {
      const lines = await db.select().from(journalEntryLines).where(and(
        eq(journalEntryLines.organizationId, organizationId),
        inArray(journalEntryLines.journalEntryId, entries.map((entry) => entry.id)),
      ));
      const totals = new Map<number, { debit: number; credit: number; count: number }>();
      for (const line of lines) {
        const current = totals.get(line.journalEntryId) ?? { debit: 0, credit: 0, count: 0 };
        current.debit += line.debitCents;
        current.credit += line.creditCents;
        current.count += 1;
        totals.set(line.journalEntryId, current);
      }
      const invalid = entries.filter((entry) => {
        const total = totals.get(entry.id);
        return !total || total.count < 2 || total.debit !== total.credit || !Number.isSafeInteger(total.debit);
      });
      if (invalid.length) {
        res.status(409).json({ error: 'This month cannot be closed because one or more journal entries are incomplete or unbalanced.', affectedEntryNumbers: invalid.slice(0, 10).map((entry) => entry.entryNumber), affectedCount: invalid.length });
        return;
      }
    }
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(accountingPeriods).where(and(
        eq(accountingPeriods.organizationId, organizationId),
        eq(accountingPeriods.periodStart, start),
      )).limit(1);
      if (existing?.status === 'CLOSED') return { conflict: true as const, period: existing };
      let period: typeof existing;
      if (existing) {
        [period] = await tx.update(accountingPeriods).set({
          periodEnd: end, status: 'CLOSED', closedAt: new Date(),
          closedByUserId: req.authUser!.id, reopenedAt: null, reopenedByUserId: null, updatedAt: new Date(),
        }).where(and(eq(accountingPeriods.id, existing.id), eq(accountingPeriods.organizationId, organizationId))).returning();
      } else {
        [period] = await tx.insert(accountingPeriods).values({
          organizationId, periodStart: start, periodEnd: end, status: 'CLOSED',
          closedAt: new Date(), closedByUserId: req.authUser!.id,
        }).returning();
      }
      if (!period) throw new Error('ACCOUNTING_PERIOD_CLOSE_WRITE_FAILED');
      await tx.insert(accountingPeriodEvents).values({
        organizationId, accountingPeriodId: period.id, action: 'CLOSED',
        reason: parsed.data.reason, performedByUserId: req.authUser!.id,
      });
      return { conflict: false as const, period };
    });
    if (result.conflict) {
      res.status(409).json({ error: 'This accounting month is already closed.' });
      return;
    }
    res.status(201).json({ period: result.period, entriesChecked: entries.length });
  } catch (error) {
    console.error('Close accounting period failed:', error);
    res.status(500).json({ error: 'Could not close this accounting period.' });
  }
});

router.post('/periods/:periodId/reopen', requireModuleAccess('payments', 'write'), requireRole(PERIOD_ADMIN_ROLES), async (req: AuthRequest, res) => {
  const periodId = Number(req.params.periodId);
  const parsed = z.object({ reason: z.string().trim().min(5).max(240) }).safeParse(req.body);
  if (!Number.isSafeInteger(periodId) || periodId <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Provide a valid accounting period and a reason for reopening it.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const result = await db.transaction(async (tx) => {
      const [period] = await tx.select().from(accountingPeriods).where(and(
        eq(accountingPeriods.id, periodId), eq(accountingPeriods.organizationId, organizationId),
      )).limit(1);
      if (!period) return { missing: true as const };
      if (period.status !== 'CLOSED') return { closed: false as const };
      const [updated] = await tx.update(accountingPeriods).set({
        status: 'OPEN', reopenedAt: new Date(), reopenedByUserId: req.authUser!.id, updatedAt: new Date(),
      }).where(and(eq(accountingPeriods.id, periodId), eq(accountingPeriods.organizationId, organizationId))).returning();
      await tx.insert(accountingPeriodEvents).values({
        organizationId, accountingPeriodId: periodId, action: 'REOPENED',
        reason: parsed.data.reason, performedByUserId: req.authUser!.id,
      });
      return { missing: false as const, closed: true as const, period: updated };
    });
    if (result.missing) { res.status(404).json({ error: 'Accounting period not found in this workspace.' }); return; }
    if (!result.closed) { res.status(409).json({ error: 'This accounting period is already open.' }); return; }
    res.json({ period: result.period });
  } catch (error) {
    console.error('Reopen accounting period failed:', error);
    res.status(500).json({ error: 'Could not reopen this accounting period.' });
  }
});

router.get('/accounts', async (req: AuthRequest, res) => {
  try {
    await ensureDefaultAccounts(req.activeOrg!.id);
    const accounts = await db.select().from(chartOfAccounts)
      .where(eq(chartOfAccounts.organizationId, req.activeOrg!.id))
      .orderBy(asc(chartOfAccounts.code));
    res.json({ accounts });
  } catch (error) {
    console.error('Load chart of accounts failed:', error);
    res.status(500).json({ error: 'Could not load chart of accounts.' });
  }
});

router.post('/accounts', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = customAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid account details.', details: parsed.error.flatten() });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [account] = await db.insert(chartOfAccounts).values({
      organizationId,
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      accountType: parsed.data.accountType,
      normalBalance: parsed.data.normalBalance,
      isSystem: false,
      isActive: true,
    }).returning();
    res.status(201).json({ account });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (/unique|duplicate/i.test(message)) {
      res.status(409).json({ error: 'That account code is already in use in this workspace.' });
      return;
    }
    console.error('Create chart account failed:', error);
    res.status(500).json({ error: 'Could not create the account.' });
  }
});

router.patch('/accounts/:accountId', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const accountId = Number(req.params.accountId);
  if (!Number.isSafeInteger(accountId) || accountId <= 0 || typeof req.body?.isActive !== 'boolean') {
    res.status(400).json({ error: 'Provide a valid account ID and active status.' });
    return;
  }
  try {
    const [existing] = await db.select().from(chartOfAccounts).where(and(
      eq(chartOfAccounts.id, accountId),
      eq(chartOfAccounts.organizationId, req.activeOrg!.id),
    )).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Account not found in this workspace.' });
      return;
    }
    if (existing.isSystem) {
      res.status(409).json({ error: 'Standard system accounts cannot be deactivated.' });
      return;
    }
    const [account] = await db.update(chartOfAccounts).set({ isActive: req.body.isActive })
      .where(and(eq(chartOfAccounts.id, accountId), eq(chartOfAccounts.organizationId, req.activeOrg!.id)))
      .returning();
    res.json({ account });
  } catch (error) {
    console.error('Update chart account failed:', error);
    res.status(500).json({ error: 'Could not update the account.' });
  }
});

router.get('/journal-entries', async (req: AuthRequest, res) => {
  try {
    const entries = await db.select().from(journalEntries)
      .where(eq(journalEntries.organizationId, req.activeOrg!.id))
      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.id))
      .limit(100);
    const lines = entries.length
      ? await db.select({ line: journalEntryLines, account: chartOfAccounts })
          .from(journalEntryLines)
          .innerJoin(chartOfAccounts, and(
            eq(journalEntryLines.accountId, chartOfAccounts.id),
            eq(journalEntryLines.organizationId, chartOfAccounts.organizationId),
            eq(chartOfAccounts.organizationId, req.activeOrg!.id),
          ))
          .where(and(
            eq(journalEntryLines.organizationId, req.activeOrg!.id),
            inArray(journalEntryLines.journalEntryId, entries.map((entry) => entry.id)),
          ))
      : [];
    const byEntry = new Map<number, typeof lines>();
    for (const row of lines) {
      const current = byEntry.get(row.line.journalEntryId) ?? [];
      current.push(row);
      byEntry.set(row.line.journalEntryId, current);
    }
    res.json({ entries: entries.map((entry) => ({ ...entry, lines: (byEntry.get(entry.id) ?? []).map((row) => ({ ...row.line, account: row.account })) })) });
  } catch (error) {
    console.error('Load journal entries failed:', error);
    res.status(500).json({ error: 'Could not load journal entries.' });
  }
});

router.post('/journal-entries', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = journalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid journal entry.', details: parsed.error.flatten() });
    return;
  }
  const entryDate = new Date(parsed.data.entryDate);
  if (Number.isNaN(entryDate.getTime())) {
    res.status(400).json({ error: 'Enter a valid journal date.' });
    return;
  }
  const validation = validateJournalLines(parsed.data.lines);
  if (!validation.valid) {
    res.status(400).json({ error: validation.error, totals: validation });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    await ensureDefaultAccounts(organizationId);
    const accountIds = [...new Set(parsed.data.lines.map((line) => line.accountId))];
    const accounts = await db.select().from(chartOfAccounts)
      .where(and(
        eq(chartOfAccounts.organizationId, organizationId),
        inArray(chartOfAccounts.id, accountIds),
        eq(chartOfAccounts.isActive, true),
      ));
    if (accounts.length !== accountIds.length) {
      res.status(400).json({ error: 'One or more accounts are unavailable in this workspace.' });
      return;
    }
    const result = await db.transaction(async (tx) => {
      const [created] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-' + Date.now() + '-' + Math.floor(Math.random() * 1_000_000),
        entryDate,
        description: parsed.data.description,
        reference: parsed.data.reference,
        currency: parsed.data.currency,
        createdByUserId: req.authUser!.id,
      }).returning();
      const entryNumber = 'JE-' + entryDate.getUTCFullYear() + '-' + String(created.id).padStart(6, '0');
      const [entry] = await tx.update(journalEntries).set({ entryNumber })
        .where(and(eq(journalEntries.id, created.id), eq(journalEntries.organizationId, organizationId)))
        .returning();
      const lines = await tx.insert(journalEntryLines).values(parsed.data.lines.map((line) => ({
        organizationId,
        journalEntryId: entry.id,
        accountId: line.accountId,
        description: line.description,
        debitCents: line.debitCents,
        creditCents: line.creditCents,
      }))).returning();
      return { ...entry, lines };
    });
    res.status(201).json({ entry: result, totals: validation });
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'This journal date falls inside a closed accounting period. Reopen the period with an authorized administrator before posting.' }); return; }
    console.error('Post journal entry failed:', error);
    res.status(500).json({ error: 'Could not post journal entry. No partial journal was saved.' });
  }
});

router.post('/journal-entries/:entryId/reverse', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const entryId = Number(req.params.entryId);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const reversalDateValue = req.body?.reversalDate;
  if (!Number.isSafeInteger(entryId) || entryId <= 0 || reason.length < 3 || reason.length > 240 ||
      typeof reversalDateValue !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(reversalDateValue)) {
    res.status(400).json({ error: 'Provide a valid journal entry, reversal reason and reversal date.' });
    return;
  }
  const reversalDate = new Date(reversalDateValue + 'T12:00:00.000Z');
  if (Number.isNaN(reversalDate.getTime()) || reversalDate.toISOString().slice(0, 10) !== reversalDateValue) {
    res.status(400).json({ error: 'Enter a valid reversal date.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [original] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.id, entryId),
      eq(journalEntries.organizationId, organizationId),
    )).limit(1);
    if (!original) {
      res.status(404).json({ error: 'Journal entry not found in this workspace.' });
      return;
    }
    if (original.reversalOfId) {
      res.status(409).json({ error: 'A reversal entry cannot itself be reversed. Post a correcting journal instead.' });
      return;
    }
    if (original.sourceType) {
      res.status(409).json({ error: 'This journal was generated from a payment, invoice or expense. Reverse or correct the source transaction through its own workflow so the operational records stay aligned.' });
      return;
    }
    const [existingReversal] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      eq(journalEntries.reversalOfId, original.id),
    )).limit(1);
    if (existingReversal) {
      res.status(409).json({ error: 'This journal entry has already been reversed.', reversalEntryNumber: existingReversal.entryNumber });
      return;
    }
    const originalLines = await db.select().from(journalEntryLines).where(and(
      eq(journalEntryLines.organizationId, organizationId),
      eq(journalEntryLines.journalEntryId, original.id),
    ));
    const reversedLines = reverseJournalLines(originalLines);
    const validation = validateJournalLines(reversedLines);
    if (!validation.valid) {
      res.status(409).json({ error: 'The original journal lines are not valid for reversal.', details: validation.error });
      return;
    }
    const result = await db.transaction(async (tx) => {
      const [created] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-REV-' + Date.now() + '-' + original.id,
        entryDate: reversalDate,
        description: 'Reversal of ' + original.entryNumber + ': ' + reason,
        reference: 'REV-' + original.entryNumber,
        currency: original.currency,
        reversalOfId: original.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!created) return null;
      const entryNumber = 'JE-' + reversalDate.getUTCFullYear() + '-' + String(created.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber })
        .where(and(eq(journalEntries.id, created.id), eq(journalEntries.organizationId, organizationId))).returning();
      const lines = await tx.insert(journalEntryLines).values(reversedLines.map((line) => ({
        organizationId,
        journalEntryId: numbered.id,
        accountId: line.accountId,
        description: line.description || '',
        debitCents: line.debitCents,
        creditCents: line.creditCents,
      }))).returning();
      return { ...numbered, lines };
    });
    if (!result) {
      const [existing] = await db.select().from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId),
        eq(journalEntries.reversalOfId, original.id),
      )).limit(1);
      res.status(409).json({ error: 'This journal entry has already been reversed.', reversalEntryNumber: existing?.entryNumber });
      return;
    }
    res.status(201).json({ reversal: result, totals: validation });
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The reversal date falls inside a closed accounting period. Reopen the period with an authorized administrator before posting.' }); return; }
    console.error('Reverse journal entry failed:', error);
    res.status(500).json({ error: 'Could not reverse this journal entry. The original entry was not changed.' });
  }
});

router.post('/journal-entries/post-expense/:expenseId', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const expenseId = Number(req.params.expenseId);
  if (!Number.isSafeInteger(expenseId) || expenseId <= 0) {
    res.status(400).json({ error: 'Invalid expense ID.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [expense] = await db.select().from(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.organizationId, organizationId))).limit(1);
    if (!expense) {
      res.status(404).json({ error: 'Expense not found in this workspace.' });
      return;
    }
    if (!['USD', 'KES'].includes(expense.currency) || !Number.isSafeInteger(expense.amountCents) || expense.amountCents <= 0) {
      res.status(400).json({ error: 'This expense has an invalid amount or currency and cannot be posted.' });
      return;
    }
    const postingAccounts = getExpensePostingAccounts(expense.category, expense.paymentMethod);
    if (!postingAccounts) {
      res.status(400).json({ error: 'Choose a supported expense category and payment method (Cash, Card, Bank Transfer or Mobile Money) before posting.' });
      return;
    }
    await ensureDefaultAccounts(organizationId);
    const [existing] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      eq(journalEntries.sourceType, 'EXPENSE'),
      eq(journalEntries.sourceId, expense.id),
    )).limit(1);
    if (existing) {
      res.json({ entry: existing, alreadyPosted: true });
      return;
    }
    const accounts = await db.select().from(chartOfAccounts).where(and(
      eq(chartOfAccounts.organizationId, organizationId),
      inArray(chartOfAccounts.code, [postingAccounts.expenseCode, postingAccounts.paymentCode]),
      eq(chartOfAccounts.isActive, true),
    ));
    const expenseAccount = accounts.find((account) => account.code === postingAccounts.expenseCode);
    const cashAccount = accounts.find((account) => account.code === postingAccounts.paymentCode);
    if (!expenseAccount || !cashAccount) {
      res.status(409).json({ error: 'The required chart-of-accounts entries are unavailable or inactive.' });
      return;
    }
    const entry = await db.transaction(async (tx) => {
      const [created] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-' + Date.now() + '-' + expense.id,
        entryDate: expense.expenseDate,
        description: 'Expense: ' + expense.description,
        reference: expense.reference || 'EXP-' + expense.id,
        currency: expense.currency,
        sourceType: 'EXPENSE',
        sourceId: expense.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!created) return null;
      const entryNumber = 'JE-' + expense.expenseDate.getUTCFullYear() + '-' + String(created.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber })
        .where(and(eq(journalEntries.id, created.id), eq(journalEntries.organizationId, organizationId))).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: expenseAccount.id, description: expense.description, debitCents: expense.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: cashAccount.id, description: 'Paid by ' + expense.paymentMethod.toLowerCase().replace('_', ' '), debitCents: 0, creditCents: expense.amountCents },
      ]).returning();
      return { ...numbered, lines };
    });
    if (!entry) {
      const [posted] = await db.select().from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId),
        eq(journalEntries.sourceType, 'EXPENSE'),
        eq(journalEntries.sourceId, expense.id),
      )).limit(1);
      if (posted) {
        res.json({ entry: posted, alreadyPosted: true });
        return;
      }
      throw new Error('Expense journal could not be created.');
    }
    res.status(201).json({ entry, alreadyPosted: false });
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The expense date falls inside a closed accounting period. Reopen the period before posting.' }); return; }
    console.error('Post expense to ledger failed:', error);
    res.status(500).json({ error: 'Could not post this expense to the ledger. No partial journal was saved.' });
  }
});

router.get('/trial-balance', async (req: AuthRequest, res) => {
  const asOf = parseAsOf(req.query.asOf);
  if (req.query.asOf && !asOf) {
    res.status(400).json({ error: 'Use an as-of date in YYYY-MM-DD format.' });
    return;
  }
  try {
    await ensureDefaultAccounts(req.activeOrg!.id);
    const accounts = await db.select().from(chartOfAccounts)
      .where(eq(chartOfAccounts.organizationId, req.activeOrg!.id))
      .orderBy(asc(chartOfAccounts.code));
    const filters = [eq(journalEntryLines.organizationId, req.activeOrg!.id)];
    if (asOf) filters.push(lte(journalEntries.entryDate, asOf));
    const lines = await db.select({
      accountId: chartOfAccounts.id,
      accountCode: chartOfAccounts.code,
      accountName: chartOfAccounts.name,
      accountType: chartOfAccounts.accountType,
      normalBalance: chartOfAccounts.normalBalance,
      currency: journalEntries.currency,
      debitCents: journalEntryLines.debitCents,
      creditCents: journalEntryLines.creditCents,
    }).from(journalEntryLines)
      .innerJoin(journalEntries, and(
        eq(journalEntryLines.journalEntryId, journalEntries.id),
        eq(journalEntryLines.organizationId, journalEntries.organizationId),
        eq(journalEntries.organizationId, req.activeOrg!.id),
      ))
      .innerJoin(chartOfAccounts, and(
        eq(journalEntryLines.accountId, chartOfAccounts.id),
        eq(journalEntryLines.organizationId, chartOfAccounts.organizationId),
        eq(chartOfAccounts.organizationId, req.activeOrg!.id),
      ))
      .where(and(...filters));
    const result = calculateTrialBalance(lines as Parameters<typeof calculateTrialBalance>[0]);
    res.json({ asOf: asOf?.toISOString() ?? null, accounts, ...result });
  } catch (error) {
    console.error('Build trial balance failed:', error);
    res.status(500).json({ error: 'Could not build trial balance.' });
  }
});

router.post('/journal-entries/post-invoice/:invoiceId', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const invoiceId = Number(req.params.invoiceId);
  if (!Number.isSafeInteger(invoiceId) || invoiceId <= 0) {
    res.status(400).json({ error: 'Invalid invoice ID.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [invoice] = await db.select().from(invoices).where(and(
      eq(invoices.id, invoiceId), eq(invoices.organizationId, organizationId),
    )).limit(1);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found in this workspace.' });
      return;
    }
    if (['DRAFT', 'VOID'].includes(invoice.status)) {
      res.status(409).json({ error: 'Only issued invoices can be posted to the ledger.' });
      return;
    }
    if (!['USD', 'KES'].includes(invoice.currency ?? '') || !Number.isSafeInteger(invoice.amountCents) || invoice.amountCents <= 0) {
      res.status(400).json({ error: 'This invoice needs a valid currency and amount before it can be posted.' });
      return;
    }
    if (invoice.status === 'PAID') {
      const successful = await db.select().from(paymentTransactions).where(and(
        eq(paymentTransactions.organizationId, organizationId),
        eq(paymentTransactions.invoiceId, invoice.id),
        eq(paymentTransactions.status, 'SUCCESS'),
      ));
      const paidTotal = successful.reduce((sum, tx) => sum + tx.amountCents, 0);
      if (!successful.length || successful.some((tx) => tx.currency !== invoice.currency) || paidTotal !== invoice.amountCents) {
        res.status(409).json({ error: 'This invoice is marked paid, but its verified payment records do not exactly support the invoice total. Reconcile the payment before posting.' });
        return;
      }
    }
    const [existing] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      eq(journalEntries.sourceType, 'INVOICE'),
      eq(journalEntries.sourceId, invoice.id),
    )).limit(1);
    if (existing) {
      res.json({ entry: existing, alreadyPosted: true });
      return;
    }
    await ensureDefaultAccounts(organizationId);
    const accounts = await db.select().from(chartOfAccounts).where(and(
      eq(chartOfAccounts.organizationId, organizationId),
      inArray(chartOfAccounts.code, ['1100', '4000']),
      eq(chartOfAccounts.isActive, true),
    ));
    const receivable = accounts.find((account) => account.code === '1100');
    const revenue = accounts.find((account) => account.code === '4000');
    if (!receivable || !revenue) {
      res.status(409).json({ error: 'Accounts Receivable or Service Revenue is unavailable or inactive.' });
      return;
    }
    const entry = await db.transaction(async (tx) => {
      const [created] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-' + Date.now() + '-INV-' + invoice.id,
        entryDate: invoice.createdAt,
        description: 'Invoice issued: ' + invoice.invoiceNumber + ' · ' + invoice.title,
        reference: invoice.invoiceNumber,
        currency: invoice.currency!,
        sourceType: 'INVOICE',
        sourceId: invoice.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!created) return null;
      const entryNumber = 'JE-' + invoice.createdAt.getUTCFullYear() + '-' + String(created.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber })
        .where(and(eq(journalEntries.id, created.id), eq(journalEntries.organizationId, organizationId))).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: receivable.id, description: invoice.invoiceNumber + ' receivable', debitCents: invoice.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: revenue.id, description: invoice.title, debitCents: 0, creditCents: invoice.amountCents },
      ]).returning();
      return { ...numbered, lines };
    });
    if (!entry) {
      const [posted] = await db.select().from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'INVOICE'), eq(journalEntries.sourceId, invoice.id),
      )).limit(1);
      if (posted) {
        res.json({ entry: posted, alreadyPosted: true });
        return;
      }
      throw new Error('Invoice journal could not be created.');
    }
    res.status(201).json({ entry, alreadyPosted: false });
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The invoice date falls inside a closed accounting period. Reopen the period before posting.' }); return; }
    console.error('Post invoice to ledger failed:', error);
    res.status(500).json({ error: 'Could not post this invoice to the ledger. No partial journal was saved.' });
  }
});

router.post('/journal-entries/post-payment/:transactionId', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const transactionId = Number(req.params.transactionId);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    res.status(400).json({ error: 'Invalid payment transaction ID.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [payment] = await db.select().from(paymentTransactions).where(and(
      eq(paymentTransactions.id, transactionId), eq(paymentTransactions.organizationId, organizationId),
    )).limit(1);
    if (!payment) {
      res.status(404).json({ error: 'Payment transaction not found in this workspace.' });
      return;
    }
    if (payment.provider !== 'PAYSTACK' || payment.status !== 'SUCCESS' || !payment.invoiceId) {
      res.status(409).json({ error: 'Only verified successful Paystack payments linked to an invoice can be posted.' });
      return;
    }
    const [invoice] = await db.select().from(invoices).where(and(
      eq(invoices.id, payment.invoiceId), eq(invoices.organizationId, organizationId),
    )).limit(1);
    if (!invoice || !invoice.currency || payment.currency !== invoice.currency || payment.amountCents <= 0) {
      res.status(409).json({ error: 'The payment does not match a classifiable invoice in this workspace.' });
      return;
    }
    const [invoiceEntry] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'INVOICE'), eq(journalEntries.sourceId, invoice.id),
    )).limit(1);
    if (!invoiceEntry) {
      res.status(409).json({ error: 'Post the invoice to Accounts Receivable before posting its payment.' });
      return;
    }
    const [existing] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      eq(journalEntries.sourceType, 'PAYSTACK_PAYMENT'),
      eq(journalEntries.sourceId, payment.id),
    )).limit(1);
    if (existing) {
      res.json({ entry: existing, alreadyPosted: true });
      return;
    }
    const successfulPayments = await db.select().from(paymentTransactions).where(and(
      eq(paymentTransactions.organizationId, organizationId),
      eq(paymentTransactions.invoiceId, invoice.id),
      eq(paymentTransactions.status, 'SUCCESS'),
    ));
    const paidTotal = successfulPayments.reduce((sum, tx) => sum + tx.amountCents, 0);
    if (successfulPayments.some((tx) => tx.currency !== invoice.currency) || paidTotal > invoice.amountCents) {
      res.status(409).json({ error: 'Verified payment total exceeds the invoice or uses a different currency. Review the transactions before posting.' });
      return;
    }
    await ensureDefaultAccounts(organizationId);
    const accounts = await db.select().from(chartOfAccounts).where(and(
      eq(chartOfAccounts.organizationId, organizationId),
      inArray(chartOfAccounts.code, ['1010', '1100']),
      eq(chartOfAccounts.isActive, true),
    ));
    const bank = accounts.find((account) => account.code === '1010');
    const receivable = accounts.find((account) => account.code === '1100');
    if (!bank || !receivable) {
      res.status(409).json({ error: 'Bank or Accounts Receivable is unavailable or inactive.' });
      return;
    }
    const entry = await db.transaction(async (tx) => {
      const [created] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-' + Date.now() + '-PAY-' + payment.id,
        entryDate: payment.createdAt,
        description: 'Payment received: ' + payment.reference,
        reference: payment.reference,
        currency: payment.currency,
        sourceType: 'PAYSTACK_PAYMENT',
        sourceId: payment.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!created) return null;
      const entryNumber = 'JE-' + payment.createdAt.getUTCFullYear() + '-' + String(created.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber })
        .where(and(eq(journalEntries.id, created.id), eq(journalEntries.organizationId, organizationId))).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: bank.id, description: 'Paystack settlement · ' + payment.channel, debitCents: payment.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: receivable.id, description: 'Clear invoice ' + invoice.invoiceNumber, debitCents: 0, creditCents: payment.amountCents },
      ]).returning();
      return { ...numbered, lines };
    });
    if (!entry) {
      const [posted] = await db.select().from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'PAYSTACK_PAYMENT'), eq(journalEntries.sourceId, payment.id),
      )).limit(1);
      if (posted) {
        res.json({ entry: posted, alreadyPosted: true });
        return;
      }
      throw new Error('Payment journal could not be created.');
    }
    res.status(201).json({ entry, alreadyPosted: false });
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The payment date falls inside a closed accounting period. Reopen the period before posting.' }); return; }
    console.error('Post Paystack payment to ledger failed:', error);
    res.status(500).json({ error: 'Could not post this payment to the ledger. No partial journal was saved.' });
  }
});


const manualReceiptSchema = z.object({
  invoiceId: z.number().int().positive(),
  amountCents: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  currency: z.enum(['KES', 'USD']),
  reference: z.string().trim().min(2).max(100),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY']),
  receivedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().max(500).optional().default(''),
});

router.post('/manual-receipts', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = manualReceiptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid invoice, amount, currency, receipt reference, method and date.' });
    return;
  }
  const input = parsed.data;
  const receivedAt = new Date(input.receivedAt + 'T12:00:00.000Z');
  if (receivedAt.toISOString().slice(0, 10) !== input.receivedAt) {
    res.status(400).json({ error: 'Enter a valid receipt date.' });
    return;
  }
  const organizationId = req.activeOrg!.id;
  try {
    const [invoice] = await db.select().from(invoices).where(and(
      eq(invoices.id, input.invoiceId), eq(invoices.organizationId, organizationId),
    )).limit(1);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found in this workspace.' });
      return;
    }
    if (['DRAFT', 'VOID', 'PAID'].includes(invoice.status)) {
      res.status(409).json({ error: 'Only issued invoices with an outstanding balance can receive a payment.' });
      return;
    }
    const [invoiceEntry] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId),
      eq(journalEntries.sourceType, 'INVOICE'),
      eq(journalEntries.sourceId, invoice.id),
    )).limit(1);
    if (!invoiceEntry) {
      res.status(409).json({ error: 'Post this invoice to Accounts Receivable before recording a receipt.' });
      return;
    }
    const priorReceipts = await db.select().from(paymentTransactions).where(and(
      eq(paymentTransactions.organizationId, organizationId),
      eq(paymentTransactions.invoiceId, invoice.id),
      eq(paymentTransactions.status, 'SUCCESS'),
    ));
    const alreadyReceivedCents = priorReceipts.reduce((sum, receipt) => sum + receipt.amountCents, 0);
    const validation = validateManualReceipt({
      amountCents: input.amountCents,
      currency: input.currency,
      invoiceAmountCents: invoice.amountCents,
      alreadyReceivedCents,
      invoiceCurrency: invoice.currency,
      method: input.method,
    });
    if (!validation.valid) {
      res.status(409).json({ error: validation.error });
      return;
    }
    await ensureDefaultAccounts(organizationId);
    const accounts = await db.select().from(chartOfAccounts).where(and(
      eq(chartOfAccounts.organizationId, organizationId),
      inArray(chartOfAccounts.code, ['1000', '1010', '1100']),
      eq(chartOfAccounts.isActive, true),
    ));
    const cashOrBank = accounts.find((account) => account.code === (input.method === 'CASH' ? '1000' : '1010'));
    const receivable = accounts.find((account) => account.code === '1100');
    if (!cashOrBank || !receivable) {
      res.status(409).json({ error: 'Cash/Bank or Accounts Receivable account is unavailable or inactive.' });
      return;
    }
    const [duplicateReference] = await db.select({ id: paymentTransactions.id }).from(paymentTransactions).where(and(
      eq(paymentTransactions.organizationId, organizationId),
      eq(paymentTransactions.reference, input.reference),
    )).limit(1);
    if (duplicateReference) {
      res.status(409).json({ error: 'This receipt reference already exists in this workspace.' });
      return;
    }
    const created = await db.transaction(async (tx) => {
      // Serialize receipt and credit-note balance changes against the same invoice row.
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${invoice.id} AND organization_id = ${organizationId} FOR UPDATE`);
      const lockedReceipts = await tx.select().from(paymentTransactions).where(and(
        eq(paymentTransactions.organizationId, organizationId), eq(paymentTransactions.invoiceId, invoice.id), eq(paymentTransactions.status, 'SUCCESS'),
      ));
      const lockedValidation = validateManualReceipt({
        amountCents: input.amountCents, currency: input.currency, invoiceAmountCents: invoice.amountCents,
        alreadyReceivedCents: lockedReceipts.reduce((sum, receipt) => sum + receipt.amountCents, 0),
        invoiceCurrency: invoice.currency, method: input.method,
      });
      if (!lockedValidation.valid) throw new Error('RECEIPT_VALIDATION:' + lockedValidation.error);
      const [receipt] = await tx.insert(paymentTransactions).values({
        organizationId,
        invoiceId: invoice.id,
        businessId: invoice.businessId,
        contactId: invoice.contactId,
        provider: 'MANUAL',
        reference: input.reference,
        amountCents: input.amountCents,
        currency: input.currency,
        channel: input.method,
        status: 'SUCCESS',
        customerEmail: '',
        metadata: { notes: input.notes, receivedAt: input.receivedAt, recordedBy: req.authUser!.id },
        createdAt: receivedAt,
        updatedAt: new Date(),
      }).onConflictDoNothing().returning();
      if (!receipt) throw new Error('RECEIPT_REFERENCE_CONFLICT');
      const [entry] = await tx.insert(journalEntries).values({
        organizationId,
        entryNumber: 'PENDING-' + Date.now() + '-MAN-' + receipt.id,
        entryDate: receivedAt,
        description: 'Manual receipt for invoice ' + invoice.invoiceNumber,
        reference: input.reference,
        currency: input.currency,
        sourceType: 'MANUAL_RECEIPT',
        sourceId: receipt.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!entry) throw new Error('RECEIPT_JOURNAL_CONFLICT');
      const entryNumber = 'JE-' + receivedAt.getUTCFullYear() + '-' + String(entry.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber }).where(and(
        eq(journalEntries.id, entry.id), eq(journalEntries.organizationId, organizationId),
      )).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: cashOrBank.id, description: input.method + ' receipt · ' + input.reference, debitCents: input.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: receivable.id, description: 'Apply to invoice ' + invoice.invoiceNumber, debitCents: 0, creditCents: input.amountCents },
      ]).returning();
      await tx.update(invoices).set({
        status: lockedValidation.invoiceStatus,
        paidAt: lockedValidation.invoiceStatus === 'PAID' ? receivedAt : null,
      }).where(and(eq(invoices.id, invoice.id), eq(invoices.organizationId, organizationId)));
      return { receipt, entry: { ...numbered, lines }, remainingCents: lockedValidation.remainingCents, invoiceStatus: lockedValidation.invoiceStatus };
    });
    res.status(201).json(created);
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The receipt date falls inside a closed accounting period. Reopen the period before recording it.' }); return; }
    if (error instanceof Error && error.message.startsWith('RECEIPT_VALIDATION:')) { res.status(409).json({ error: error.message.slice('RECEIPT_VALIDATION:'.length) }); return; }
    if (error instanceof Error && error.message === 'RECEIPT_REFERENCE_CONFLICT') {
      res.status(409).json({ error: 'This receipt reference already exists. Use a unique receipt number.' });
      return;
    }
    console.error('Record manual receipt failed:', error);
    res.status(500).json({ error: 'Could not record this receipt. No partial receipt or journal was saved.' });
  }
});

const creditNoteSchema = z.object({
  invoiceId: z.number().int().positive(),
  creditNoteNumber: z.string().trim().min(2).max(80),
  reason: z.string().trim().min(5).max(240),
  amountCents: z.number().int().positive().max(2_000_000_000),
  currency: z.enum(['KES', 'USD']),
  creditDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

router.post('/credit-notes', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = creditNoteSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter an invoice, credit note number, reason, positive amount, currency and date.' }); return; }
  const input = parsed.data;
  const creditDate = new Date(input.creditDate + 'T12:00:00.000Z');
  if (creditDate.toISOString().slice(0, 10) !== input.creditDate) { res.status(400).json({ error: 'Enter a valid credit note date.' }); return; }
  const organizationId = req.activeOrg!.id;
  try {
    const [invoice] = await db.select().from(invoices).where(and(eq(invoices.id, input.invoiceId), eq(invoices.organizationId, organizationId))).limit(1);
    if (!invoice) { res.status(404).json({ error: 'Invoice not found in this workspace.' }); return; }
    await ensureDefaultAccounts(organizationId);
    const accounts = await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.organizationId, organizationId), inArray(chartOfAccounts.code, ['1100', '4000']), eq(chartOfAccounts.isActive, true)));
    const receivable = accounts.find(account => account.code === '1100');
    const revenue = accounts.find(account => account.code === '4000');
    if (!receivable || !revenue) { res.status(409).json({ error: 'Accounts Receivable or Service Revenue account is unavailable or inactive.' }); return; }
    const result = await db.transaction(async tx => {
      // Serialize credit-note issuance for this invoice before validating cumulative credits.
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${invoice.id} AND organization_id = ${organizationId} FOR UPDATE`);
      const [invoiceEntry] = await tx.select({ id: journalEntries.id }).from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'INVOICE'), eq(journalEntries.sourceId, invoice.id),
      )).limit(1);
      if (!invoiceEntry) throw new Error('CREDIT_NOTE_INVOICE_NOT_POSTED');
      const [priorNotes, successfulPayments, paymentEntries, creditEntries] = await Promise.all([
        tx.select().from(creditNotes).where(and(eq(creditNotes.organizationId, organizationId), eq(creditNotes.invoiceId, invoice.id))),
        tx.select().from(paymentTransactions).where(and(eq(paymentTransactions.organizationId, organizationId), eq(paymentTransactions.invoiceId, invoice.id), eq(paymentTransactions.status, 'SUCCESS'))),
        tx.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), inArray(journalEntries.sourceType, ['PAYSTACK_PAYMENT', 'MANUAL_RECEIPT']))),
        tx.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CREDIT_NOTE'))),
      ]);
      const postedPaymentKeys = new Set(paymentEntries.filter(entry => entry.sourceId !== null).map(entry => entry.sourceType + ':' + entry.sourceId));
      const paidCents = successfulPayments.reduce((sum, payment) => {
        const source = payment.provider === 'MANUAL' ? 'MANUAL_RECEIPT' : payment.provider === 'PAYSTACK' ? 'PAYSTACK_PAYMENT' : null;
        return source && postedPaymentKeys.has(source + ':' + payment.id) && payment.currency === invoice.currency ? sum + payment.amountCents : sum;
      }, 0);
      const postedCreditIds = new Set(creditEntries.filter(entry => entry.sourceId !== null).map(entry => entry.sourceId));
      const alreadyCreditedCents = priorNotes.filter(note => postedCreditIds.has(note.id) && note.currency === invoice.currency).reduce((sum, note) => sum + note.amountCents, 0);
      const validation = validateCreditNote({ amountCents: input.amountCents, invoiceAmountCents: invoice.amountCents, alreadyCreditedCents, paidCents, currency: input.currency, invoiceCurrency: invoice.currency, invoiceStatus: invoice.status });
      if (!validation.valid) throw new Error('CREDIT_NOTE_VALIDATION:' + validation.error);
      const [note] = await tx.insert(creditNotes).values({
        organizationId, invoiceId: invoice.id, creditNoteNumber: input.creditNoteNumber, reason: input.reason,
        amountCents: input.amountCents, currency: input.currency, creditDate, createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!note) throw new Error('CREDIT_NOTE_NUMBER_CONFLICT');
      const [entry] = await tx.insert(journalEntries).values({
        organizationId, entryNumber: 'PENDING-' + Date.now() + '-CN-' + note.id,
        entryDate: creditDate, description: 'Credit note for invoice ' + invoice.invoiceNumber,
        reference: input.creditNoteNumber, currency: input.currency, sourceType: 'CREDIT_NOTE', sourceId: note.id,
        createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!entry) throw new Error('CREDIT_NOTE_JOURNAL_CONFLICT');
      const entryNumber = 'JE-' + creditDate.getUTCFullYear() + '-' + String(entry.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber }).where(and(eq(journalEntries.id, entry.id), eq(journalEntries.organizationId, organizationId))).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: revenue.id, description: 'Credit note ' + input.creditNoteNumber, debitCents: input.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: receivable.id, description: 'Reduce receivable for invoice ' + invoice.invoiceNumber, debitCents: 0, creditCents: input.amountCents },
      ]).returning();
      return { creditNote: note, journalEntry: { ...numbered, lines }, remainingReceivableCents: validation.remainingReceivableCents };
    });
    res.status(201).json(result);
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The credit note date falls inside a closed accounting period. Reopen the period before posting.' }); return; }
    if (error instanceof Error && error.message.startsWith('CREDIT_NOTE_VALIDATION:')) { res.status(409).json({ error: error.message.slice('CREDIT_NOTE_VALIDATION:'.length) }); return; }
    if (error instanceof Error && error.message === 'CREDIT_NOTE_INVOICE_NOT_POSTED') { res.status(409).json({ error: 'Post the original invoice to Accounts Receivable before issuing a credit note.' }); return; }
    if (error instanceof Error && error.message.includes('CREDIT_NOTE_')) { res.status(409).json({ error: 'That credit note could not be posted because its reference or journal already exists.' }); return; }
    console.error('Post customer credit note failed:', error);
    res.status(500).json({ error: 'Could not post this credit note. No partial credit note or journal was saved.' });
  }
});

const customerRefundSchema = z.object({
  creditNoteId: z.number().int().positive(),
  refundNumber: z.string().trim().min(2).max(80),
  reason: z.string().trim().min(5).max(240),
  amountCents: z.number().int().positive().max(2_000_000_000),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY']),
  reference: z.string().trim().max(120).default(''),
  refundDate: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),
});

router.post('/customer-refunds', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = customerRefundSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter a credit note, refund number, reason, positive amount, method and date.' }); return; }
  const input = parsed.data;
  const refundDate = new Date(input.refundDate + 'T12:00:00.000Z');
  if (refundDate.toISOString().slice(0, 10) !== input.refundDate) { res.status(400).json({ error: 'Enter a valid refund date.' }); return; }
  const organizationId = req.activeOrg!.id;
  try {
    const [creditNote] = await db.select().from(creditNotes).where(and(
      eq(creditNotes.id, input.creditNoteId), eq(creditNotes.organizationId, organizationId),
    )).limit(1);
    if (!creditNote) { res.status(404).json({ error: 'Posted credit note not found in this workspace.' }); return; }
    const [invoice] = await db.select().from(invoices).where(and(
      eq(invoices.id, creditNote.invoiceId), eq(invoices.organizationId, organizationId),
    )).limit(1);
    if (!invoice) { res.status(404).json({ error: 'Original invoice not found in this workspace.' }); return; }
    await ensureDefaultAccounts(organizationId);
    const result = await db.transaction(async tx => {
      // Serialize all refund submissions for this invoice before re-reading refundable balances.
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${invoice.id} AND organization_id = ${organizationId} FOR UPDATE`);
      const [freshNote] = await tx.select().from(creditNotes).where(and(
        eq(creditNotes.id, creditNote.id), eq(creditNotes.organizationId, organizationId),
      )).limit(1);
      if (!freshNote) throw new Error('REFUND_CREDIT_NOTE_NOT_FOUND');
      const [noteJournal] = await tx.select({ id: journalEntries.id }).from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CREDIT_NOTE'), eq(journalEntries.sourceId, freshNote.id),
      )).limit(1);
      if (!noteJournal) throw new Error('REFUND_CREDIT_NOTE_NOT_POSTED');
      const [paymentRows, paymentJournalRows, noteRows, noteJournalRows, refundRows] = await Promise.all([
        tx.select().from(paymentTransactions).where(and(eq(paymentTransactions.organizationId, organizationId), eq(paymentTransactions.invoiceId, invoice.id), eq(paymentTransactions.status, 'SUCCESS'))),
        tx.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), inArray(journalEntries.sourceType, ['PAYSTACK_PAYMENT', 'MANUAL_RECEIPT']))),
        tx.select().from(creditNotes).where(and(eq(creditNotes.organizationId, organizationId), eq(creditNotes.invoiceId, invoice.id))),
        tx.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CREDIT_NOTE'))),
        tx.select().from(customerRefunds).where(and(eq(customerRefunds.organizationId, organizationId), eq(customerRefunds.invoiceId, invoice.id))),
      ]);
      const paymentKeys = new Set(paymentJournalRows.filter(row => row.sourceId !== null).map(row => row.sourceType + ':' + row.sourceId));
      const verifiedPaymentsCents = paymentRows.reduce((sum, payment) => {
        const source = payment.provider === 'MANUAL' ? 'MANUAL_RECEIPT' : payment.provider === 'PAYSTACK' ? 'PAYSTACK_PAYMENT' : null;
        return source && paymentKeys.has(source + ':' + payment.id) && payment.currency === freshNote.currency ? sum + payment.amountCents : sum;
      }, 0);
      const postedNoteIds = new Set(noteJournalRows.filter(row => row.sourceId !== null).map(row => row.sourceId));
      const totalCreditedCents = noteRows.filter(note => postedNoteIds.has(note.id) && note.currency === freshNote.currency).reduce((sum, note) => sum + note.amountCents, 0);
      const totalRefundedCents = refundRows.filter(row => row.currency === freshNote.currency).reduce((sum, row) => sum + row.amountCents, 0);
      const alreadyRefundedForCreditNoteCents = refundRows.filter(row => row.creditNoteId === freshNote.id && row.currency === freshNote.currency).reduce((sum, row) => sum + row.amountCents, 0);
      const validation = validateCustomerRefund({
        amountCents: input.amountCents, creditNoteAmountCents: freshNote.amountCents,
        alreadyRefundedForCreditNoteCents, verifiedPaymentsCents, totalCreditedCents,
        totalRefundedCents, currency: freshNote.currency, creditNoteCurrency: freshNote.currency, method: input.method,
      });
      if (!validation.valid) throw new Error('REFUND_VALIDATION:' + validation.error);
      const [duplicate] = await tx.select({ id: customerRefunds.id }).from(customerRefunds).where(and(
        eq(customerRefunds.organizationId, organizationId), eq(customerRefunds.refundNumber, input.refundNumber),
      )).limit(1);
      if (duplicate) throw new Error('REFUND_NUMBER_CONFLICT');
      const accounts = await tx.select().from(chartOfAccounts).where(and(
        eq(chartOfAccounts.organizationId, organizationId), inArray(chartOfAccounts.code, ['1000', '1010', '1100']), eq(chartOfAccounts.isActive, true),
      ));
      const receivable = accounts.find(account => account.code === '1100');
      const cashOrBank = accounts.find(account => account.code === (input.method === 'CASH' ? '1000' : '1010'));
      if (!receivable || !cashOrBank) throw new Error('REFUND_POSTING_ACCOUNT_UNAVAILABLE');
      const [refund] = await tx.insert(customerRefunds).values({
        organizationId, invoiceId: invoice.id, creditNoteId: freshNote.id,
        refundNumber: input.refundNumber, reason: input.reason, amountCents: input.amountCents,
        currency: freshNote.currency, method: input.method, reference: input.reference,
        refundDate, createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!refund) throw new Error('REFUND_NUMBER_CONFLICT');
      const [entry] = await tx.insert(journalEntries).values({
        organizationId, entryNumber: 'PENDING-' + Date.now() + '-RF-' + refund.id,
        entryDate: refundDate, description: 'Customer refund for credit note ' + freshNote.creditNoteNumber,
        reference: input.reference || input.refundNumber, currency: freshNote.currency,
        sourceType: 'CUSTOMER_REFUND', sourceId: refund.id, createdByUserId: req.authUser!.id,
      }).onConflictDoNothing().returning();
      if (!entry) throw new Error('REFUND_JOURNAL_CONFLICT');
      const entryNumber = 'JE-' + refundDate.getUTCFullYear() + '-' + String(entry.id).padStart(6, '0');
      const [numbered] = await tx.update(journalEntries).set({ entryNumber }).where(and(
        eq(journalEntries.id, entry.id), eq(journalEntries.organizationId, organizationId),
      )).returning();
      const lines = await tx.insert(journalEntryLines).values([
        { organizationId, journalEntryId: numbered.id, accountId: receivable.id, description: 'Settle customer credit balance for refund ' + input.refundNumber, debitCents: input.amountCents, creditCents: 0 },
        { organizationId, journalEntryId: numbered.id, accountId: cashOrBank.id, description: input.method + ' refund paid to customer', debitCents: 0, creditCents: input.amountCents },
      ]).returning();
      return { refund, journalEntry: { ...numbered, lines }, remainingCreditNoteRefundCents: validation.remainingCreditNoteRefundCents, remainingCustomerRefundCapacityCents: validation.remainingCustomerRefundCapacityCents };
    });
    res.status(201).json(result);
  } catch (error) {
    if (isClosedAccountingPeriodError(error)) { res.status(409).json({ error: 'The refund date falls inside a closed accounting period. Reopen the period before posting.' }); return; }
    if (error instanceof Error && error.message.startsWith('REFUND_VALIDATION:')) { res.status(409).json({ error: error.message.slice('REFUND_VALIDATION:'.length) }); return; }
    if (error instanceof Error && error.message === 'REFUND_CREDIT_NOTE_NOT_POSTED') { res.status(409).json({ error: 'The credit note must be posted to the ledger before recording a refund.' }); return; }
    if (error instanceof Error && error.message === 'REFUND_NUMBER_CONFLICT') { res.status(409).json({ error: 'That refund number already exists in this workspace.' }); return; }
    if (error instanceof Error && error.message === 'REFUND_POSTING_ACCOUNT_UNAVAILABLE') { res.status(409).json({ error: 'Accounts Receivable or cash/bank account is unavailable or inactive.' }); return; }
    console.error('Record customer refund failed:', error);
    res.status(500).json({ error: 'Could not record this refund. No partial refund or journal was saved.' });
  }
});

router.get('/customer-refunds', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const [refunds, entries] = await Promise.all([
      db.select().from(customerRefunds).where(eq(customerRefunds.organizationId, organizationId)).orderBy(desc(customerRefunds.refundDate)),
      db.select({ id: journalEntries.id, entryNumber: journalEntries.entryNumber, sourceId: journalEntries.sourceId })
        .from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CUSTOMER_REFUND'))),
    ]);
    const postedByRefund = new Map<number, string>();
    for (const entry of entries) if (entry.sourceId !== null) postedByRefund.set(entry.sourceId, entry.entryNumber);
    res.json({ refunds: refunds.map(refund => ({ ...refund, postedJournalEntryNumber: postedByRefund.get(refund.id) ?? null })) });
  } catch (error) {
    console.error('Load customer refund reconciliation candidates failed:', error);
    res.status(500).json({ error: 'Could not load customer refund reconciliation candidates.' });
  }
});

router.get('/customer-statement', async (req: AuthRequest, res) => {
  const businessId = typeof req.query.businessId === 'string' ? Number(req.query.businessId) : null;
  const contactId = typeof req.query.contactId === 'string' ? Number(req.query.contactId) : null;
  if ((businessId !== null && (!Number.isSafeInteger(businessId) || businessId <= 0)) ||
      (contactId !== null && (!Number.isSafeInteger(contactId) || contactId <= 0)) ||
      (businessId === null) === (contactId === null)) {
    res.status(400).json({ error: 'Choose exactly one valid customer business or contact.' });
    return;
  }
  try {
    const organizationId = req.activeOrg!.id;
    const customerInvoices = await db.select().from(invoices).where(and(
      eq(invoices.organizationId, organizationId),
      businessId !== null ? eq(invoices.businessId, businessId) : eq(invoices.contactId, contactId!),
    )).orderBy(asc(invoices.createdAt), asc(invoices.id));
    const business = businessId !== null
      ? (await db.select({ name: businesses.name }).from(businesses).where(and(eq(businesses.id, businessId), eq(businesses.organizationId, organizationId))).limit(1))[0]
      : null;
    const contact = contactId !== null
      ? (await db.select({ firstName: contacts.firstName, lastName: contacts.lastName, businessName: contacts.businessName }).from(contacts).where(and(eq(contacts.id, contactId), eq(contacts.organizationId, organizationId))).limit(1))[0]
      : null;
    if ((businessId !== null && !business) || (contactId !== null && !contact)) {
      res.status(404).json({ error: 'Customer was not found in this workspace.' });
      return;
    }
    const invoiceIds = customerInvoices.map(row => row.id);
    const [invoiceEntries, payments, customerCreditNotes, statementRefunds] = invoiceIds.length ? await Promise.all([
      db.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'INVOICE'), inArray(journalEntries.sourceId, invoiceIds))),
      db.select().from(paymentTransactions).where(and(eq(paymentTransactions.organizationId, organizationId), eq(paymentTransactions.status, 'SUCCESS'), inArray(paymentTransactions.invoiceId, invoiceIds))),
      db.select().from(creditNotes).where(and(eq(creditNotes.organizationId, organizationId), inArray(creditNotes.invoiceId, invoiceIds))),
      db.select().from(customerRefunds).where(and(eq(customerRefunds.organizationId, organizationId), inArray(customerRefunds.invoiceId, invoiceIds))),
    ]) : [[], [], [], []];
    const paymentIds = payments.map(row => row.id);
    const creditNoteIds = customerCreditNotes.map(row => row.id);
    const refundIds = statementRefunds.map(row => row.id);
    const paymentEntries = paymentIds.length ? await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId), inArray(journalEntries.sourceType, ['PAYSTACK_PAYMENT', 'MANUAL_RECEIPT']), inArray(journalEntries.sourceId, paymentIds),
    )) : [];
    const creditNoteEntries = creditNoteIds.length ? await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CREDIT_NOTE'), inArray(journalEntries.sourceId, creditNoteIds),
    )) : [];
    const refundEntries = refundIds.length ? await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CUSTOMER_REFUND'), inArray(journalEntries.sourceId, refundIds),
    )) : [];
    const invoiceEntryById = new Map<number, string>();
    for (const entry of invoiceEntries) if (entry.sourceId !== null) invoiceEntryById.set(entry.sourceId, entry.entryNumber);
    const postedPaymentKeys = new Set(paymentEntries.filter(entry => entry.sourceId !== null).map(entry => entry.sourceType + ':' + entry.sourceId));
    const lines: Array<{ date: string; type: 'INVOICE' | 'RECEIPT' | 'CREDIT_NOTE' | 'REFUND'; reference: string; description: string; currency: 'KES' | 'USD' | null; debitCents: number; creditCents: number; journalEntryNumber: string | null; creditNoteId?: number; refundCents?: number }> = [];
    for (const invoice of customerInvoices) {
      if (!invoiceEntryById.has(invoice.id)) continue;
      lines.push({ date: invoice.createdAt.toISOString().slice(0, 10), type: 'INVOICE', reference: invoice.invoiceNumber, description: invoice.title, currency: invoice.currency === 'KES' || invoice.currency === 'USD' ? invoice.currency : null, debitCents: invoice.amountCents, creditCents: 0, journalEntryNumber: invoiceEntryById.get(invoice.id) ?? null });
    }
    let excludedUnpostedPayments = 0;
    let excludedCurrencyMismatches = 0;
    const invoiceById = new Map(customerInvoices.map(invoice => [invoice.id, invoice]));
    for (const payment of payments) {
      if (payment.invoiceId === null) continue;
      const invoice = invoiceById.get(payment.invoiceId);
      if (!invoice) continue;
      const sourceType = payment.provider === 'MANUAL' ? 'MANUAL_RECEIPT' : payment.provider === 'PAYSTACK' ? 'PAYSTACK_PAYMENT' : null;
      if (!sourceType || !postedPaymentKeys.has(sourceType + ':' + payment.id)) { excludedUnpostedPayments++; continue; }
      if (!invoice.currency || payment.currency !== invoice.currency) { excludedCurrencyMismatches++; continue; }
      const journal = paymentEntries.find(entry => entry.sourceType === sourceType && entry.sourceId === payment.id);
      lines.push({ date: payment.createdAt.toISOString().slice(0, 10), type: 'RECEIPT', reference: payment.reference, description: 'Payment received for ' + invoice.invoiceNumber, currency: payment.currency === 'KES' || payment.currency === 'USD' ? payment.currency : null, debitCents: 0, creditCents: payment.amountCents, journalEntryNumber: journal?.entryNumber ?? null });
    }
    const creditJournalById = new Map<number, string>();
    for (const entry of creditNoteEntries) if (entry.sourceId !== null) creditJournalById.set(entry.sourceId, entry.entryNumber);
    for (const note of customerCreditNotes) {
      const journalNumber = creditJournalById.get(note.id);
      if (!journalNumber) continue;
      lines.push({ date: note.creditDate.toISOString().slice(0, 10), type: 'CREDIT_NOTE', reference: note.creditNoteNumber, description: note.reason, currency: note.currency === 'KES' || note.currency === 'USD' ? note.currency : null, debitCents: 0, creditCents: note.amountCents, journalEntryNumber: journalNumber, creditNoteId: note.id });
    }
    const refundJournalById = new Map<number, string>();
    for (const entry of refundEntries) if (entry.sourceId !== null) refundJournalById.set(entry.sourceId, entry.entryNumber);
    for (const refund of statementRefunds) {
      const journalNumber = refundJournalById.get(refund.id);
      if (!journalNumber) continue;
      lines.push({ date: refund.refundDate.toISOString().slice(0, 10), type: 'REFUND', reference: refund.refundNumber, description: refund.reason + ' · ' + refund.method, currency: refund.currency === 'KES' || refund.currency === 'USD' ? refund.currency : null, debitCents: 0, creditCents: 0, journalEntryNumber: journalNumber, refundCents: refund.amountCents });
    }
    lines.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? a.reference.localeCompare(b.reference) : a.type === 'INVOICE' ? -1 : 1));
    const running = { KES: 0, USD: 0 };
    const statementLines = lines.map(line => {
      const currency = line.currency;
      const balanceCents = currency ? (running[currency] += line.debitCents - line.creditCents) : null;
      return { ...line, balanceCents };
    });
    res.json({
      customerName: business?.name ?? (contact ? (contact.businessName || [contact.firstName, contact.lastName].filter(Boolean).join(' ')) : 'Customer'),
      generatedAt: new Date().toISOString(),
      lines: statementLines,
      totals: {
        KES: { invoicedCents: lines.filter(line => line.currency === 'KES').reduce((sum, line) => sum + line.debitCents, 0), receivedCents: lines.filter(line => line.currency === 'KES' && line.type === 'RECEIPT').reduce((sum, line) => sum + line.creditCents, 0), creditedCents: lines.filter(line => line.currency === 'KES' && line.type === 'CREDIT_NOTE').reduce((sum, line) => sum + line.creditCents, 0), balanceCents: running.KES },
        USD: { invoicedCents: lines.filter(line => line.currency === 'USD').reduce((sum, line) => sum + line.debitCents, 0), receivedCents: lines.filter(line => line.currency === 'USD' && line.type === 'RECEIPT').reduce((sum, line) => sum + line.creditCents, 0), creditedCents: lines.filter(line => line.currency === 'USD' && line.type === 'CREDIT_NOTE').reduce((sum, line) => sum + line.creditCents, 0), balanceCents: running.USD },
      },
      excludedUnpostedPayments,
      excludedCurrencyMismatches,
      unclassifiedInvoices: customerInvoices.filter(invoice => invoiceEntryById.has(invoice.id) && !invoice.currency).length,
      basis: 'posted-invoices-successful-matching-currency-payments-and-posted-credit-notes',
    });
  } catch (error) {
    console.error('Build customer statement failed:', error);
    res.status(500).json({ error: 'Could not build this customer statement.' });
  }
});

router.get('/receivables-aging', async (req: AuthRequest, res) => {
  try {
    const organizationId=req.activeOrg!.id;
    const [invoiceRows,successfulPayments,postedInvoices,postedPaymentEntries,postedCreditNotes,creditNoteEntries]=await Promise.all([
      db.select({
        invoice:invoices,
        businessName:businesses.name,
        contactFirstName:contacts.firstName,
        contactLastName:contacts.lastName,
      }).from(invoices)
        .leftJoin(businesses,and(eq(invoices.businessId,businesses.id),eq(invoices.organizationId,businesses.organizationId)))
        .leftJoin(contacts,and(eq(invoices.contactId,contacts.id),eq(invoices.organizationId,contacts.organizationId)))
        .where(and(eq(invoices.organizationId,organizationId))),
      db.select().from(paymentTransactions).where(and(eq(paymentTransactions.organizationId,organizationId),eq(paymentTransactions.status,'SUCCESS'))),
      db.select().from(journalEntries).where(and(eq(journalEntries.organizationId,organizationId),eq(journalEntries.sourceType,'INVOICE'))),
      db.select().from(journalEntries).where(and(eq(journalEntries.organizationId,organizationId),inArray(journalEntries.sourceType,['PAYSTACK_PAYMENT','MANUAL_RECEIPT']))),
      db.select().from(creditNotes).where(eq(creditNotes.organizationId,organizationId)),
      db.select().from(journalEntries).where(and(eq(journalEntries.organizationId,organizationId),eq(journalEntries.sourceType,'CREDIT_NOTE'))),
    ]);
    const paidByInvoice=new Map<number,number>();
    const currencyMismatchInvoiceIds=new Set<number>();
    const invoiceById=new Map(invoiceRows.map(row=>[row.invoice.id,row.invoice]));
    const postedPaymentKeys=new Set(postedPaymentEntries.filter(entry=>entry.sourceId!==null).map(entry=>entry.sourceType+':'+entry.sourceId));
    let unpostedSuccessfulPaymentCount=0;
    for(const payment of successfulPayments){
      if(payment.invoiceId===null){unpostedSuccessfulPaymentCount++;continue;}
      const paymentSource=payment.provider==='MANUAL'?'MANUAL_RECEIPT':payment.provider==='PAYSTACK'?'PAYSTACK_PAYMENT':null;
      if(!paymentSource||!postedPaymentKeys.has(paymentSource+':'+payment.id)){unpostedSuccessfulPaymentCount++;continue;}
      const invoice=invoiceById.get(payment.invoiceId);
      if(!invoice){unpostedSuccessfulPaymentCount++;continue;}
      if(!invoice.currency||payment.currency!==invoice.currency){currencyMismatchInvoiceIds.add(invoice.id);continue;}
      paidByInvoice.set(invoice.id,(paidByInvoice.get(invoice.id)??0)+payment.amountCents);
    }
    const postedCreditIds = new Set(creditNoteEntries.filter(entry => entry.sourceId !== null).map(entry => entry.sourceId));
    const creditsByInvoice = new Map<number, number>();
    for (const note of postedCreditNotes) {
      if (postedCreditIds.has(note.id) && note.currency === invoiceRows.find(row => row.invoice.id === note.invoiceId)?.invoice.currency) {
        creditsByInvoice.set(note.invoiceId, (creditsByInvoice.get(note.invoiceId) ?? 0) + note.amountCents);
      }
    }
    const postedByInvoice=new Map<number,string>();
    for(const entry of postedInvoices)if(entry.sourceId!==null)postedByInvoice.set(entry.sourceId,entry.entryNumber);
    const asOf=new Date();asOf.setUTCHours(0,0,0,0);
    const receivables=invoiceRows.filter(({invoice})=>!['DRAFT','VOID'].includes(invoice.status)).map(({invoice,businessName,contactFirstName,contactLastName})=>{
      const row=calculateReceivableAging({
        invoiceId:invoice.id,invoiceNumber:invoice.invoiceNumber,title:invoice.title,
        customerName:businessName||[contactFirstName,contactLastName].filter(Boolean).join(' ')||'Unassigned customer',
        amountCents:invoice.amountCents,paidCents:paidByInvoice.get(invoice.id)??0,creditedCents:creditsByInvoice.get(invoice.id)??0,
        currency:invoice.currency,dueAt:invoice.dueAt,status:invoice.status,
        postedJournalEntryNumber:postedByInvoice.get(invoice.id)??null,
      },asOf);
      return {...row,businessId:invoice.businessId,contactId:invoice.contactId,paymentCurrencyMismatch:currencyMismatchInvoiceIds.has(invoice.id)};
    });
    const posted=receivables.filter(row=>row.postedJournalEntryNumber);
    res.json({
      asOf:asOf.toISOString().slice(0,10),
      receivables,
      summary:summarizeReceivables(posted),
      unpostedCount:receivables.filter(row=>!row.postedJournalEntryNumber&&row.outstandingCents>0).length,
      unclassifiedCurrencyCount:receivables.filter(row=>row.outstandingCents>0&&!['KES','USD'].includes(row.currency??'')).length,
      paymentCurrencyMismatchCount:currencyMismatchInvoiceIds.size,
      unpostedSuccessfulPaymentCount,
      basis:'posted-invoices-and-successful-matching-currency-payments',
    });
  }catch(error){
    console.error('Load receivables ageing failed:',error);
    res.status(500).json({error:'Could not build Accounts Receivable ageing.'});
  }
});


router.get('/receivables-control', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const [invoiceRows, payments, notes, refunds, invoiceEntries, paymentEntries, creditEntries, refundEntries, arAccount] = await Promise.all([
      db.select().from(invoices).where(eq(invoices.organizationId, organizationId)),
      db.select().from(paymentTransactions).where(and(eq(paymentTransactions.organizationId, organizationId), eq(paymentTransactions.status, 'SUCCESS'))),
      db.select().from(creditNotes).where(eq(creditNotes.organizationId, organizationId)),
      db.select().from(customerRefunds).where(eq(customerRefunds.organizationId, organizationId)),
      db.select({ sourceId: journalEntries.sourceId }).from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'INVOICE'))),
      db.select({ sourceType: journalEntries.sourceType, sourceId: journalEntries.sourceId }).from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), inArray(journalEntries.sourceType, ['PAYSTACK_PAYMENT', 'MANUAL_RECEIPT']))),
      db.select({ sourceId: journalEntries.sourceId }).from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CREDIT_NOTE'))),
      db.select({ sourceId: journalEntries.sourceId }).from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'CUSTOMER_REFUND'))),
      db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where(and(eq(chartOfAccounts.organizationId, organizationId), eq(chartOfAccounts.code, '1100'))).limit(1),
    ]);
    const invoicePosted = new Set(invoiceEntries.map(entry => entry.sourceId).filter((id): id is number => id !== null));
    const paymentPosted = new Set(paymentEntries.filter(entry => entry.sourceId !== null).map(entry => entry.sourceType + ':' + entry.sourceId));
    const creditPosted = new Set(creditEntries.map(entry => entry.sourceId).filter((id): id is number => id !== null));
    const refundPosted = new Set(refundEntries.map(entry => entry.sourceId).filter((id): id is number => id !== null));
    const ledgerLines = arAccount[0] ? await db.select({
      currency: journalEntries.currency, debitCents: journalEntryLines.debitCents, creditCents: journalEntryLines.creditCents,
    }).from(journalEntryLines).innerJoin(journalEntries, and(
      eq(journalEntryLines.journalEntryId, journalEntries.id),
      eq(journalEntryLines.organizationId, journalEntries.organizationId),
    )).where(and(
      eq(journalEntryLines.organizationId, organizationId),
      eq(journalEntryLines.accountId, arAccount[0].id),
      eq(journalEntries.organizationId, organizationId),
    )) : [];
    const control = calculateReceivablesControl({
      invoices: invoiceRows.map(invoice => ({
        id: invoice.id, amountCents: invoice.amountCents, currency: invoice.currency ?? '',
        status: invoice.status, posted: invoicePosted.has(invoice.id),
      })),
      receipts: payments.filter(payment => payment.invoiceId !== null).map(payment => ({
        invoiceId: payment.invoiceId!, amountCents: payment.amountCents, currency: payment.currency,
        posted: paymentPosted.has((payment.provider === 'MANUAL' ? 'MANUAL_RECEIPT' : payment.provider === 'PAYSTACK' ? 'PAYSTACK_PAYMENT' : 'UNKNOWN') + ':' + payment.id),
      })),
      creditNotes: notes.map(note => ({ invoiceId: note.invoiceId, amountCents: note.amountCents, currency: note.currency, posted: creditPosted.has(note.id) })),
      refunds: refunds.map(refund => ({ invoiceId: refund.invoiceId, amountCents: refund.amountCents, currency: refund.currency, posted: refundPosted.has(refund.id) })),
      ledgerLines,
    });
    res.json({ control, basis: 'posted invoices less posted successful receipts and credit notes plus posted customer refunds, compared with account 1100; manual AR journals and other adjustments appear as differences' });
  } catch (error) {
    console.error('Load accounts receivable control reconciliation failed:', error);
    res.status(500).json({ error: 'Could not reconcile customer receivables to the General Ledger.' });
  }
});

router.get('/financial-statements', async (req: AuthRequest, res) => {
  const fromValue = typeof req.query.from === 'string' ? req.query.from : '';
  const asOfValue = typeof req.query.asOf === 'string' ? req.query.asOf : '';
  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(fromValue) ? new Date(fromValue + 'T00:00:00.000Z') : null;
  const asOf = parseAsOf(asOfValue);
  if (fromDate && fromDate.toISOString().slice(0, 10) !== fromValue) {
    res.status(400).json({ error: 'Provide a valid start date in YYYY-MM-DD format.' });
    return;
  }
  if (!fromDate || !asOf || fromDate > asOf) {
    res.status(400).json({ error: 'Provide valid dates: from=YYYY-MM-DD and asOf=YYYY-MM-DD, with from on or before asOf.' });
    return;
  }
  try {
    const records = await db.select({
      entryId: journalEntries.id,
      accountId: chartOfAccounts.id,
      accountCode: chartOfAccounts.code,
      accountName: chartOfAccounts.name,
      accountType: chartOfAccounts.accountType,
      normalBalance: chartOfAccounts.normalBalance,
      currency: journalEntries.currency,
      debitCents: journalEntryLines.debitCents,
      creditCents: journalEntryLines.creditCents,
      entryDate: journalEntries.entryDate,
    }).from(journalEntryLines)
      .innerJoin(journalEntries, and(
        eq(journalEntryLines.journalEntryId, journalEntries.id),
        eq(journalEntryLines.organizationId, journalEntries.organizationId),
        eq(journalEntries.organizationId, req.activeOrg!.id),
      ))
      .innerJoin(chartOfAccounts, and(
        eq(journalEntryLines.accountId, chartOfAccounts.id),
        eq(journalEntryLines.organizationId, chartOfAccounts.organizationId),
        eq(chartOfAccounts.organizationId, req.activeOrg!.id),
      ))
      .where(and(
        eq(journalEntryLines.organizationId, req.activeOrg!.id),
        lte(journalEntries.entryDate, asOf),
      ));
    const statementLines = records as FinancialStatementLine[];
    const periodLines = records.filter((line) => line.entryDate >= fromDate) as FinancialStatementLine[];
    res.json({
      period: { from: fromValue, to: asOfValue },
      incomeStatement: buildIncomeStatement(periodLines),
      balanceSheet: buildBalanceSheet(statementLines),
      cashFlowStatement: buildCashFlowStatement(records as CashFlowJournalLine[], fromDate, asOf),
      basis: 'posted-journals-only',
    });
  } catch (error) {
    console.error('Build financial statements failed:', error);
    res.status(500).json({ error: 'Could not build financial statements.' });
  }
});

router.get('/ledger/:accountId', async (req: AuthRequest, res) => {
  const accountId = Number(req.params.accountId);
  const asOf = parseAsOf(req.query.asOf);
  if (!Number.isSafeInteger(accountId) || accountId <= 0 || (req.query.asOf && !asOf)) {
    res.status(400).json({ error: 'Invalid account ID or as-of date.' });
    return;
  }
  try {
    const [account] = await db.select().from(chartOfAccounts)
      .where(and(eq(chartOfAccounts.id, accountId), eq(chartOfAccounts.organizationId, req.activeOrg!.id)))
      .limit(1);
    if (!account) {
      res.status(404).json({ error: 'Account not found in this workspace.' });
      return;
    }
    const filters = [
      eq(journalEntryLines.organizationId, req.activeOrg!.id),
      eq(journalEntryLines.accountId, accountId),
    ];
    if (asOf) filters.push(lte(journalEntries.entryDate, asOf));
    const rows = await db.select({ line: journalEntryLines, entry: journalEntries })
      .from(journalEntryLines)
      .innerJoin(journalEntries, and(
        eq(journalEntryLines.journalEntryId, journalEntries.id),
        eq(journalEntryLines.organizationId, journalEntries.organizationId),
        eq(journalEntries.organizationId, req.activeOrg!.id),
      ))
      .where(and(...filters))
      .orderBy(asc(journalEntries.entryDate), asc(journalEntries.id));
    const runningByCurrency = new Map<string, number>();
    const ledger = rows.map(({ line, entry }) => {
      const running = (runningByCurrency.get(entry.currency) ?? 0) + line.debitCents - line.creditCents;
      runningByCurrency.set(entry.currency, running);
      return { ...line, entryNumber: entry.entryNumber, entryDate: entry.entryDate, entryDescription: entry.description, reference: entry.reference, currency: entry.currency, runningBalanceCents: running };
    });
    res.json({ account, ledger });
  } catch (error) {
    console.error('Load general ledger failed:', error);
    res.status(500).json({ error: 'Could not load account ledger.' });
  }
});

export default router;
