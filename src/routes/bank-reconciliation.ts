import { and, desc, eq, ne } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { bankAccounts, bankStatementTransactions, chartOfAccounts, customerRefunds, expenses, journalEntries, journalEntryLines, paymentTransactions, vendorBillPayments, vendorBills } from '../db/schema.ts';
import {
  type AuthRequest,
  requireAuth,
  requireModuleAccess,
  requireOrganization,
  requireRole,
} from '../middleware/auth.ts';
import { bankMatchIsCompatible, ledgerPostingMatchesBankRow, parseBankStatementCsv, type BankCurrency } from '../lib/bank-reconciliation.ts';

const router = Router();
const WRITE_ROLES = ['OWNER', 'AGENCY_OWNER', 'ADMIN', 'AGENCY_ADMIN', 'ACCOUNT_OWNER', 'ACCOUNT_ADMIN', 'MANAGER'] as const;
const accountSchema = z.object({
  name: z.string().trim().min(2).max(100),
  bankName: z.string().trim().max(100).default(''),
  currency: z.enum(['USD', 'KES']),
  accountLast4: z.string().regex(/^\d{0,4}$/).default(''),
});

router.use(requireAuth, requireOrganization, requireModuleAccess('payments', 'read'));

router.get('/accounts', async (req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(bankAccounts)
      .where(eq(bankAccounts.organizationId, req.activeOrg!.id))
      .orderBy(desc(bankAccounts.createdAt));
    res.json({ accounts: rows });
  } catch (error) {
    console.error('Load bank accounts failed:', error);
    res.status(500).json({ error: 'Could not load bank accounts.' });
  }
});

router.post('/accounts', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = accountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid bank account details.', details: parsed.error.flatten() });
    return;
  }
  try {
    const [account] = await db.insert(bankAccounts).values({
      ...parsed.data,
      organizationId: req.activeOrg!.id,
    }).returning();
    res.status(201).json({ account });
  } catch (error) {
    console.error('Create bank account failed:', error);
    res.status(500).json({ error: 'Could not create bank account.' });
  }
});

router.get('/transactions', async (req: AuthRequest, res) => {
  const accountId = req.query.accountId ? Number(req.query.accountId) : null;
  if (accountId !== null && (!Number.isSafeInteger(accountId) || accountId <= 0)) {
    res.status(400).json({ error: 'Invalid bank account ID.' });
    return;
  }
  try {
    const rows = await db.select().from(bankStatementTransactions)
      .where(accountId
        ? and(eq(bankStatementTransactions.organizationId, req.activeOrg!.id), eq(bankStatementTransactions.bankAccountId, accountId))
        : eq(bankStatementTransactions.organizationId, req.activeOrg!.id))
      .orderBy(desc(bankStatementTransactions.transactionDate));
    res.json({ transactions: rows });
  } catch (error) {
    console.error('Load bank statement transactions failed:', error);
    res.status(500).json({ error: 'Could not load bank statement transactions.' });
  }
});

router.post('/accounts/:id/import', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const accountId = Number(req.params.id);
  if (!Number.isSafeInteger(accountId) || accountId <= 0) {
    res.status(400).json({ error: 'Invalid bank account ID.' });
    return;
  }
  const csv = z.string().min(1).max(1_000_000).safeParse(req.body?.csv);
  if (!csv.success) {
    res.status(400).json({ error: 'Provide a CSV statement of no more than 1 MB.' });
    return;
  }
  try {
    const [account] = await db.select().from(bankAccounts)
      .where(and(eq(bankAccounts.id, accountId), eq(bankAccounts.organizationId, req.activeOrg!.id)))
      .limit(1);
    if (!account) {
      res.status(404).json({ error: 'Bank account not found in this workspace.' });
      return;
    }
    if (!account.isActive) {
      res.status(409).json({ error: 'This bank account is inactive.' });
      return;
    }
    const parsed = parseBankStatementCsv(csv.data, account.currency as BankCurrency);
    if (parsed.errors.length) {
      res.status(400).json({ error: 'Statement import contains invalid rows; nothing was imported.', details: parsed.errors });
      return;
    }
    const inserted = await db.insert(bankStatementTransactions).values(parsed.rows.map((row) => ({
      ...row,
      organizationId: req.activeOrg!.id,
      bankAccountId: account.id,
    }))).onConflictDoNothing().returning({ id: bankStatementTransactions.id });
    res.status(201).json({
      imported: inserted.length,
      duplicatesSkipped: parsed.rows.length - inserted.length,
      totalRows: parsed.rows.length,
    });
  } catch (error) {
    console.error('Import bank statement failed:', error);
    res.status(500).json({ error: 'Could not import bank statement.' });
  }
});

router.post('/transactions/:id/match', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const transactionId = Number(req.params.id);
  const target = z.object({ type: z.enum(['PAYMENT', 'EXPENSE', 'SUPPLIER_PAYMENT', 'CUSTOMER_REFUND']), recordId: z.number().int().positive() }).safeParse(req.body);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0 || !target.success) {
    res.status(400).json({ error: 'Invalid reconciliation match details.' });
    return;
  }
  try {
    const [bankRow] = await db.select().from(bankStatementTransactions)
      .where(and(eq(bankStatementTransactions.id, transactionId), eq(bankStatementTransactions.organizationId, req.activeOrg!.id)))
      .limit(1);
    if (!bankRow) {
      res.status(404).json({ error: 'Bank statement transaction not found.' });
      return;
    }
    if (bankRow.matchType !== 'UNMATCHED') {
      res.status(409).json({ error: 'This bank statement line is already reconciled or ignored.' });
      return;
    }

    let targetRow: { amountCents: number; currency: string; status?: string; paymentMethod?: string; provider?: string } | undefined;
    if (target.data.type === 'PAYMENT') {
      const [payment] = await db.select().from(paymentTransactions)
        .where(and(eq(paymentTransactions.id, target.data.recordId), eq(paymentTransactions.organizationId, req.activeOrg!.id)))
        .limit(1);
      if (payment && ['PAYSTACK', 'MANUAL'].includes(payment.provider)) targetRow = { amountCents: payment.amountCents, currency: payment.currency, status: payment.status, provider: payment.provider };
    } else if (target.data.type === 'EXPENSE') {
      const [expense] = await db.select().from(expenses)
        .where(and(eq(expenses.id, target.data.recordId), eq(expenses.organizationId, req.activeOrg!.id)))
        .limit(1);
      if (expense) targetRow = { amountCents: expense.amountCents, currency: expense.currency, paymentMethod: expense.paymentMethod };
    } else if (target.data.type === 'SUPPLIER_PAYMENT') {
      const [payment] = await db.select({ amountCents: vendorBillPayments.amountCents, currency: vendorBillPayments.currency, paymentMethod: vendorBillPayments.paymentMethod })
        .from(vendorBillPayments).innerJoin(vendorBills, and(
          eq(vendorBillPayments.billId, vendorBills.id), eq(vendorBillPayments.organizationId, vendorBills.organizationId),
        )).where(and(eq(vendorBillPayments.id, target.data.recordId), eq(vendorBillPayments.organizationId, req.activeOrg!.id), eq(vendorBills.organizationId, req.activeOrg!.id))).limit(1);
      if (payment) targetRow = { amountCents: payment.amountCents, currency: payment.currency, paymentMethod: payment.paymentMethod };
    } else {
      const [refund] = await db.select({ amountCents: customerRefunds.amountCents, currency: customerRefunds.currency, method: customerRefunds.method })
        .from(customerRefunds).where(and(eq(customerRefunds.id, target.data.recordId), eq(customerRefunds.organizationId, req.activeOrg!.id))).limit(1);
      if (refund) targetRow = { amountCents: refund.amountCents, currency: refund.currency, paymentMethod: refund.method };
    }
    if (!targetRow) {
      res.status(404).json({ error: 'The selected payment, expense, supplier payment, or customer refund was not found in this workspace.' });
      return;
    }
    const bankMatch = { direction: bankRow.direction as 'CREDIT' | 'DEBIT', amountCents: bankRow.amountCents, currency: bankRow.currency };
    if (!bankMatchIsCompatible(bankMatch, { type: target.data.type, ...targetRow })) {
      res.status(409).json({ error: 'Match rejected. Direction, exact amount, currency, and successful payment status must all agree.' });
      return;
    }

    const sourceType = target.data.type === 'PAYMENT' ? (targetRow.provider === 'MANUAL' ? 'MANUAL_RECEIPT' : 'PAYSTACK_PAYMENT') : target.data.type === 'SUPPLIER_PAYMENT' ? 'VENDOR_BILL_PAYMENT' : target.data.type === 'CUSTOMER_REFUND' ? 'CUSTOMER_REFUND' : 'EXPENSE';
    const [postedEntry] = await db.select().from(journalEntries).where(and(
      eq(journalEntries.organizationId, req.activeOrg!.id),
      eq(journalEntries.sourceType, sourceType),
      eq(journalEntries.sourceId, target.data.recordId),
    )).limit(1);
    if (!postedEntry) {
      res.status(409).json({ error: 'Post this payment, expense, supplier payment, or customer refund to the General Ledger before reconciling it.' });
      return;
    }
    const postedLines = await db.select({
      accountCode: chartOfAccounts.code,
      debitCents: journalEntryLines.debitCents,
      creditCents: journalEntryLines.creditCents,
    }).from(journalEntryLines)
      .innerJoin(chartOfAccounts, and(
        eq(journalEntryLines.accountId, chartOfAccounts.id),
        eq(journalEntryLines.organizationId, chartOfAccounts.organizationId),
        eq(chartOfAccounts.organizationId, req.activeOrg!.id),
      ))
      .where(and(
        eq(journalEntryLines.organizationId, req.activeOrg!.id),
        eq(journalEntryLines.journalEntryId, postedEntry.id),
      ));
    if (!ledgerPostingMatchesBankRow(
      bankMatch,
      { type: target.data.type, amountCents: targetRow.amountCents, currency: targetRow.currency },
      postedEntry.sourceType,
      postedEntry.currency,
      postedLines,
    )) {
      res.status(409).json({ error: 'The posted journal does not agree with this bank line. Review the journal before reconciling.' });
      return;
    }

    const alreadyMatched = await db.select({ id: bankStatementTransactions.id }).from(bankStatementTransactions)
      .where(and(
        eq(bankStatementTransactions.organizationId, req.activeOrg!.id),
        eq(bankStatementTransactions.matchType, target.data.type),
        eq(bankStatementTransactions.matchedRecordId, target.data.recordId),
      )).limit(1);
    if (alreadyMatched.length) {
      res.status(409).json({ error: 'That ledger record has already been matched to another bank statement line.' });
      return;
    }

    const [updated] = await db.update(bankStatementTransactions).set({
      matchType: target.data.type,
      matchedRecordId: target.data.recordId,
      matchedAt: new Date(),
    }).where(and(
      eq(bankStatementTransactions.id, transactionId),
      eq(bankStatementTransactions.organizationId, req.activeOrg!.id),
      eq(bankStatementTransactions.matchType, 'UNMATCHED'),
    )).returning();
    if (!updated) {
      res.status(409).json({ error: 'This statement line changed while matching. Refresh and try again.' });
      return;
    }
    res.json({ transaction: updated });
  } catch (error) {
    console.error('Reconcile bank statement transaction failed:', error);
    if (error instanceof Error && /unique|duplicate/i.test(error.message)) {
      res.status(409).json({ error: 'That payment or expense has already been matched to another statement line.' });
      return;
    }
    res.status(500).json({ error: 'Could not reconcile this bank statement line.' });
  }
});

router.post('/transactions/:id/unmatch', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const transactionId = Number(req.params.id);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    res.status(400).json({ error: 'Invalid statement transaction ID.' });
    return;
  }
  try {
    const [updated] = await db.update(bankStatementTransactions).set({
      matchType: 'UNMATCHED',
      matchedRecordId: null,
      matchedAt: null,
    }).where(and(
      eq(bankStatementTransactions.id, transactionId),
      eq(bankStatementTransactions.organizationId, req.activeOrg!.id),
      ne(bankStatementTransactions.matchType, 'IGNORED'),
    )).returning();
    if (!updated) {
      res.status(404).json({ error: 'Reconciled statement line not found.' });
      return;
    }
    res.json({ transaction: updated });
  } catch (error) {
    console.error('Unmatch bank statement transaction failed:', error);
    res.status(500).json({ error: 'Could not undo this match.' });
  }
});

router.post('/transactions/:id/ignore', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const transactionId = Number(req.params.id);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    res.status(400).json({ error: 'Invalid statement transaction ID.' });
    return;
  }
  try {
    const [updated] = await db.update(bankStatementTransactions).set({
      matchType: 'IGNORED',
      matchedRecordId: null,
      matchedAt: null,
    }).where(and(
      eq(bankStatementTransactions.id, transactionId),
      eq(bankStatementTransactions.organizationId, req.activeOrg!.id),
      eq(bankStatementTransactions.matchType, 'UNMATCHED'),
    )).returning();
    if (!updated) {
      res.status(409).json({ error: 'Only unmatched statement lines can be ignored.' });
      return;
    }
    res.json({ transaction: updated });
  } catch (error) {
    console.error('Ignore bank statement transaction failed:', error);
    res.status(500).json({ error: 'Could not ignore this statement line.' });
  }
});

export default router;
