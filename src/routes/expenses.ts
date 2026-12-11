import { and, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { expenses, journalEntries } from '../db/schema.ts';
import {
  type AuthRequest,
  requireAuth,
  requireModuleAccess,
  requireOrganization,
  requireRole,
} from '../middleware/auth.ts';

const router = Router();
const WRITE_ROLES = ['OWNER', 'AGENCY_OWNER', 'ADMIN', 'AGENCY_ADMIN', 'ACCOUNT_OWNER', 'ACCOUNT_ADMIN', 'MANAGER'] as const;
const expenseSchema = z.object({
  description: z.string().trim().min(2).max(180),
  category: z.enum(['ADVERTISING', 'SOFTWARE', 'PAYROLL', 'CONTRACTORS', 'TRAVEL', 'OFFICE', 'EQUIPMENT', 'TAXES', 'FEES', 'OTHER']).default('OTHER'),
  amountCents: z.number().int().positive().max(100_000_000),
  currency: z.enum(['USD', 'KES']),
  expenseDate: z.string().datetime(),
  paymentMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_MONEY', 'OTHER']).default('OTHER'),
  vendor: z.string().trim().max(180).default(''),
  reference: z.string().trim().max(120).default(''),
  notes: z.string().trim().max(2000).default(''),
});

router.use(requireAuth, requireOrganization, requireModuleAccess('payments', 'read'));

router.get('/', async (req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(expenses)
      .where(eq(expenses.organizationId, req.activeOrg!.id))
      .orderBy(desc(expenses.expenseDate));
    const posted = await db.select({ sourceId: journalEntries.sourceId, entryNumber: journalEntries.entryNumber })
      .from(journalEntries).where(and(eq(journalEntries.organizationId, req.activeOrg!.id), eq(journalEntries.sourceType, 'EXPENSE')));
    const postedByExpense = new Map(posted.filter((row) => row.sourceId !== null).map((row) => [row.sourceId!, row.entryNumber] as const));
    res.json({ expenses: rows.map((expense) => ({ ...expense, postedJournalEntryNumber: postedByExpense.get(expense.id) ?? null })) });
  } catch (error) {
    console.error('Load expenses failed:', error);
    res.status(500).json({ error: 'Could not load expenses.' });
  }
});

router.post('/', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid expense details.', details: parsed.error.flatten() });
    return;
  }
  try {
    const [created] = await db.insert(expenses).values({
      ...parsed.data,
      expenseDate: new Date(parsed.data.expenseDate),
      organizationId: req.activeOrg!.id,
      createdByUserId: req.authUser!.id,
    }).returning();
    res.status(201).json({ expense: created });
  } catch (error) {
    console.error('Create expense failed:', error);
    res.status(500).json({ error: 'Could not create expense.' });
  }
});

router.patch('/:id', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = expenseSchema.partial().safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success || Object.keys(parsed.data).length === 0) {
    res.status(400).json({ error: 'Invalid expense update.' });
    return;
  }
  try {
    const [posted] = await db.select({ id: journalEntries.id }).from(journalEntries).where(and(
      eq(journalEntries.organizationId, req.activeOrg!.id), eq(journalEntries.sourceType, 'EXPENSE'), eq(journalEntries.sourceId, id),
    )).limit(1);
    if (posted) {
      res.status(409).json({ error: 'This expense has been posted to the general ledger. Create a correcting journal entry instead of editing the source record.' });
      return;
    }
    const [updated] = await db.update(expenses).set({
      ...parsed.data,
      ...(parsed.data.expenseDate ? { expenseDate: new Date(parsed.data.expenseDate) } : {}),
      updatedAt: new Date(),
    }).where(and(eq(expenses.id, id), eq(expenses.organizationId, req.activeOrg!.id))).returning();
    if (!updated) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ expense: updated });
  } catch (error) {
    console.error('Update expense failed:', error);
    res.status(500).json({ error: 'Could not update expense.' });
  }
});

router.delete('/:id', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid expense ID.' });
    return;
  }
  try {
    const [posted] = await db.select({ id: journalEntries.id }).from(journalEntries).where(and(
      eq(journalEntries.organizationId, req.activeOrg!.id), eq(journalEntries.sourceType, 'EXPENSE'), eq(journalEntries.sourceId, id),
    )).limit(1);
    if (posted) {
      res.status(409).json({ error: 'This expense has been posted to the general ledger and cannot be deleted. Use a correcting journal entry.' });
      return;
    }
    const [deleted] = await db.delete(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.organizationId, req.activeOrg!.id))).returning({ id: expenses.id });
    if (!deleted) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete expense failed:', error);
    res.status(500).json({ error: 'Could not delete expense.' });
  }
});

export default router;
