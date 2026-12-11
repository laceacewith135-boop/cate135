import { and, desc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { calculateDaysOverdue, validateVendorBillPayment } from '../lib/payables.ts';
import { suppliers, vendorBills, vendorBillPayments } from '../db/schema.ts';
import {
  type AuthRequest,
  requireAuth,
  requireModuleAccess,
  requireOrganization,
  requireRole,
} from '../middleware/auth.ts';

const router = Router();
const WRITE_ROLES = ['OWNER', 'AGENCY_OWNER', 'ADMIN', 'AGENCY_ADMIN', 'ACCOUNT_OWNER', 'ACCOUNT_ADMIN', 'MANAGER'] as const;
const supplierSchema = z.object({
  name: z.string().trim().min(2).max(180),
  contactName: z.string().trim().max(160).default(''),
  email: z.string().trim().email().max(254).or(z.literal('')).default(''),
  phone: z.string().trim().max(60).default(''),
  taxNumber: z.string().trim().max(80).default(''),
  address: z.string().trim().max(500).default(''),
  notes: z.string().trim().max(2000).default(''),
  isActive: z.boolean().default(true),
});
const billSchema = z.object({
  supplierId: z.number().int().positive(),
  billNumber: z.string().trim().min(1).max(100),
  description: z.string().trim().min(2).max(240),
  amountCents: z.number().int().positive().max(2_000_000_000),
  currency: z.enum(['KES', 'USD']),
  billDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(2000).default(''),
});
const paymentSchema = z.object({
  reference: z.string().trim().min(2).max(120),
  amountCents: z.number().int().positive().max(2_000_000_000),
  currency: z.enum(['KES', 'USD']),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'CARD', 'MOBILE_MONEY']),
  paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(1000).default(''),
});
function parseDate(value: string): Date | null {
  const date = new Date(value + 'T12:00:00.000Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

router.use(requireAuth, requireOrganization, requireModuleAccess('payments', 'read'));

router.get('/suppliers', async (req: AuthRequest, res) => {
  try {
    const rows = await db.select().from(suppliers)
      .where(eq(suppliers.organizationId, req.activeOrg!.id))
      .orderBy(desc(suppliers.updatedAt));
    res.json({ suppliers: rows });
  } catch (error) {
    console.error('Load suppliers failed:', error);
    res.status(500).json({ error: 'Could not load suppliers.' });
  }
});

router.post('/suppliers', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid supplier name and contact details.', details: parsed.error.flatten() });
    return;
  }
  try {
    const [supplier] = await db.insert(suppliers).values({
      ...parsed.data, organizationId: req.activeOrg!.id, updatedAt: new Date(),
    }).returning();
    res.status(201).json({ supplier });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('suppliers_org_name_idx') || message.includes('unique')) {
      res.status(409).json({ error: 'A supplier with this name already exists in this workspace.' });
      return;
    }
    console.error('Create supplier failed:', error);
    res.status(500).json({ error: 'Could not create supplier.' });
  }
});

router.patch('/suppliers/:id', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const parsed = supplierSchema.partial().safeParse(req.body);
  if (!Number.isSafeInteger(id) || id <= 0 || !parsed.success || !Object.keys(parsed.data).length) {
    res.status(400).json({ error: 'Enter a valid supplier update.' });
    return;
  }
  try {
    const [supplier] = await db.update(suppliers).set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(suppliers.id, id), eq(suppliers.organizationId, req.activeOrg!.id))).returning();
    if (!supplier) {
      res.status(404).json({ error: 'Supplier not found in this workspace.' });
      return;
    }
    res.json({ supplier });
  } catch (error) {
    console.error('Update supplier failed:', error);
    res.status(500).json({ error: 'Could not update supplier.' });
  }
});

router.get('/bills', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const [bills, payments] = await Promise.all([
      db.select({ bill: vendorBills, supplierName: suppliers.name })
        .from(vendorBills).innerJoin(suppliers, and(
          eq(vendorBills.supplierId, suppliers.id),
          eq(vendorBills.organizationId, suppliers.organizationId),
        )).where(eq(vendorBills.organizationId, organizationId)).orderBy(desc(vendorBills.dueAt)),
      db.select().from(vendorBillPayments).where(eq(vendorBillPayments.organizationId, organizationId)),
    ]);
    const paidByBill = new Map<number, number>();
    for (const payment of payments) paidByBill.set(payment.billId, (paidByBill.get(payment.billId) ?? 0) + payment.amountCents);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const rows = bills.map(({ bill, supplierName }) => {
      const paidCents = paidByBill.get(bill.id) ?? 0;
      const outstandingCents = Math.max(0, bill.amountCents - paidCents);
      const daysOverdue = calculateDaysOverdue(new Date(bill.dueAt), today, outstandingCents, bill.status);
      return { ...bill, supplierName, paidCents, outstandingCents, daysOverdue };
    });
    const summary = {
      KES: { billedCents: 0, paidCents: 0, outstandingCents: 0, overdueCents: 0 },
      USD: { billedCents: 0, paidCents: 0, outstandingCents: 0, overdueCents: 0 },
    };
    for (const row of rows) {
      if (row.status === 'VOID') continue;
      const bucket = summary[row.currency as 'KES' | 'USD'];
      bucket.billedCents += row.amountCents;
      bucket.paidCents += row.paidCents;
      bucket.outstandingCents += row.outstandingCents;
      if (row.daysOverdue > 0) bucket.overdueCents += row.outstandingCents;
    }
    res.json({ bills: rows, summary });
  } catch (error) {
    console.error('Load bills failed:', error);
    res.status(500).json({ error: 'Could not load accounts payable.' });
  }
});

router.post('/bills', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const parsed = billSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid supplier bill, amount, currency and dates.', details: parsed.error.flatten() });
    return;
  }
  const billDate = parseDate(parsed.data.billDate);
  const dueAt = parseDate(parsed.data.dueAt);
  if (!billDate || !dueAt || dueAt < billDate) {
    res.status(400).json({ error: 'The due date must be valid and cannot be before the bill date.' });
    return;
  }
  try {
    const [supplier] = await db.select({ id: suppliers.id }).from(suppliers).where(and(
      eq(suppliers.id, parsed.data.supplierId), eq(suppliers.organizationId, req.activeOrg!.id), eq(suppliers.isActive, true),
    )).limit(1);
    if (!supplier) {
      res.status(404).json({ error: 'Choose an active supplier from this workspace.' });
      return;
    }
    const [bill] = await db.insert(vendorBills).values({
      ...parsed.data, organizationId: req.activeOrg!.id, billDate, dueAt,
      createdByUserId: req.authUser!.id,
    }).returning();
    res.status(201).json({ bill });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('vendor_bills_org_supplier_number_idx') || message.includes('unique')) {
      res.status(409).json({ error: 'That bill number already exists for this supplier.' });
      return;
    }
    console.error('Create bill failed:', error);
    res.status(500).json({ error: 'Could not create supplier bill.' });
  }
});

router.post('/bills/:id/payments', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
  const billId = Number(req.params.id);
  const parsed = paymentSchema.safeParse(req.body);
  if (!Number.isSafeInteger(billId) || billId <= 0 || !parsed.success) {
    res.status(400).json({ error: 'Enter a valid bill payment.' });
    return;
  }
  const paidAt = parseDate(parsed.data.paidAt);
  if (!paidAt) {
    res.status(400).json({ error: 'Enter a valid payment date.' });
    return;
  }
  try {
    const result = await db.transaction(async (tx) => {
      // Lock the bill row so concurrent partial payments cannot overpay the same bill.
      const locked = await tx.execute(sql`SELECT id FROM vendor_bills WHERE id = ${billId} AND organization_id = ${req.activeOrg!.id} FOR UPDATE`);
      if (!locked.rows.length) throw new Error('BILL_NOT_FOUND');
      const [bill] = await tx.select().from(vendorBills).where(and(
        eq(vendorBills.id, billId), eq(vendorBills.organizationId, req.activeOrg!.id),
      )).limit(1);
      if (!bill || bill.status === 'VOID') throw new Error('BILL_NOT_PAYABLE');
      if (bill.currency !== parsed.data.currency) throw new Error('BILL_CURRENCY_MISMATCH');
      const prior = await tx.select().from(vendorBillPayments).where(and(
        eq(vendorBillPayments.organizationId, req.activeOrg!.id), eq(vendorBillPayments.billId, billId),
      ));
      const paidSoFar = prior.reduce((sum, row) => sum + row.amountCents, 0);
      const validation = validateVendorBillPayment({
        amountCents: parsed.data.amountCents, currency: parsed.data.currency,
        billAmountCents: bill.amountCents, alreadyPaidCents: paidSoFar,
        billCurrency: bill.currency, billStatus: bill.status,
      });
      if (!validation.valid) throw new Error(validation.error);
      const outstanding = bill.amountCents - paidSoFar;
      const [payment] = await tx.insert(vendorBillPayments).values({
        ...parsed.data, billId, organizationId: req.activeOrg!.id, paidAt,
        createdByUserId: req.authUser!.id,
      }).returning();
      const newStatus = validation.status;
      await tx.update(vendorBills).set({ status: newStatus, updatedAt: new Date() }).where(and(
        eq(vendorBills.id, billId), eq(vendorBills.organizationId, req.activeOrg!.id),
      ));
      return { payment, status: newStatus, outstandingCents: outstanding - parsed.data.amountCents };
    });
    res.status(201).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'BILL_NOT_FOUND') { res.status(404).json({ error: 'Supplier bill not found.' }); return; }
    if (message === 'BILL_NOT_PAYABLE') { res.status(409).json({ error: 'This bill is void and cannot be paid.' }); return; }
    if (message === 'BILL_CURRENCY_MISMATCH') { res.status(409).json({ error: 'Payment currency must match the supplier bill currency.' }); return; }
    if (message === 'BILL_OVERPAYMENT') { res.status(409).json({ error: 'Payment exceeds the outstanding bill balance.' }); return; }
    if (message.includes('vendor_bill_payments_org_reference_idx') || message.includes('unique')) {
      res.status(409).json({ error: 'This payment reference already exists in this workspace.' }); return;
    }
    console.error('Record supplier bill payment failed:', error);
    res.status(500).json({ error: 'Could not record supplier bill payment.' });
  }
});

router.get('/bills/:id/payments', async (req: AuthRequest, res) => {
  const billId = Number(req.params.id);
  if (!Number.isSafeInteger(billId) || billId <= 0) { res.status(400).json({ error: 'Invalid bill ID.' }); return; }
  const [bill] = await db.select({ id: vendorBills.id }).from(vendorBills).where(and(
    eq(vendorBills.id, billId), eq(vendorBills.organizationId, req.activeOrg!.id),
  )).limit(1);
  if (!bill) { res.status(404).json({ error: 'Supplier bill not found.' }); return; }
  const payments = await db.select().from(vendorBillPayments).where(and(
    eq(vendorBillPayments.billId, billId), eq(vendorBillPayments.organizationId, req.activeOrg!.id),
  )).orderBy(desc(vendorBillPayments.paidAt));
  res.json({ payments });
});

export default router;
