import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { calculateDaysOverdue, calculatePayablesControl, validateVendorBillPayment } from '../lib/payables.ts';
import { suppliers, vendorBills, vendorBillPayments, chartOfAccounts, journalEntries, journalEntryLines } from '../db/schema.ts';
import { getVendorBillExpenseCode, getVendorBillPaymentAccountCode } from '../lib/payables.ts';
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
  expenseCategory: z.enum(['ADVERTISING','SOFTWARE','PAYROLL','CONTRACTORS','TRAVEL','OFFICE','EQUIPMENT','TAXES','FEES','OTHER']).default('OTHER'),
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

const DEFAULT_POSTING_ACCOUNTS = [{"code":"1000","name":"Cash on Hand","accountType":"ASSET","normalBalance":"DEBIT"},{"code":"1010","name":"Bank","accountType":"ASSET","normalBalance":"DEBIT"},{"code":"2000","name":"Accounts Payable","accountType":"LIABILITY","normalBalance":"CREDIT"},{"code":"5000","name":"Advertising Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5100","name":"Software Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5200","name":"Payroll Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5300","name":"Contractor Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5400","name":"Travel Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5500","name":"Office Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5600","name":"Equipment Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5700","name":"Tax Expense","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5800","name":"Bank and Payment Fees","accountType":"EXPENSE","normalBalance":"DEBIT"},{"code":"5900","name":"Other Expense","accountType":"EXPENSE","normalBalance":"DEBIT"}] as const;
async function ensurePostingAccounts(organizationId:number){ await db.insert(chartOfAccounts).values(DEFAULT_POSTING_ACCOUNTS.map(a=>({...a,organizationId,isSystem:true}))).onConflictDoNothing(); }
function isClosedPeriod(error:unknown){return (error instanceof Error?error.message:String(error)).includes('ACCOUNTING_PERIOD_CLOSED');}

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

router.get('/reconciliation-payments', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const rows = await db.select({ payment: vendorBillPayments, billNumber: vendorBills.billNumber, supplierName: suppliers.name })
      .from(vendorBillPayments).innerJoin(vendorBills, and(eq(vendorBillPayments.billId, vendorBills.id), eq(vendorBillPayments.organizationId, vendorBills.organizationId)))
      .innerJoin(suppliers, and(eq(vendorBills.supplierId, suppliers.id), eq(vendorBills.organizationId, suppliers.organizationId)))
      .where(eq(vendorBillPayments.organizationId, organizationId)).orderBy(desc(vendorBillPayments.paidAt));
    const entries = await db.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'VENDOR_BILL_PAYMENT')));
    const entryByPayment = new Map<number, string>();
    for (const entry of entries) if (entry.sourceId !== null) entryByPayment.set(entry.sourceId, entry.entryNumber);
    res.json({ payments: rows.map(({ payment, billNumber, supplierName }) => ({ ...payment, billNumber, supplierName, postedJournalEntryNumber: entryByPayment.get(payment.id) ?? null })) });
  } catch (error) {
    console.error('Load supplier payment reconciliation candidates failed:', error);
    res.status(500).json({ error: 'Could not load supplier payment reconciliation candidates.' });
  }
});


router.get('/control', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const [bills, payments, billEntries, paymentEntries, payableAccount] = await Promise.all([
      db.select().from(vendorBills).where(eq(vendorBills.organizationId, organizationId)),
      db.select().from(vendorBillPayments).where(eq(vendorBillPayments.organizationId, organizationId)),
      db.select({ sourceId: journalEntries.sourceId }).from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'VENDOR_BILL'),
      )),
      db.select({ sourceId: journalEntries.sourceId }).from(journalEntries).where(and(
        eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'VENDOR_BILL_PAYMENT'),
      )),
      db.select({ id: chartOfAccounts.id }).from(chartOfAccounts).where(and(
        eq(chartOfAccounts.organizationId, organizationId), eq(chartOfAccounts.code, '2000'),
      )).limit(1),
    ]);
    const postedBillIds = new Set(billEntries.map((entry) => entry.sourceId).filter((id): id is number => id !== null));
    const postedPaymentIds = new Set(paymentEntries.map((entry) => entry.sourceId).filter((id): id is number => id !== null));
    const ledgerLines = payableAccount[0]
      ? await db.select({ currency: journalEntries.currency, debitCents: journalEntryLines.debitCents, creditCents: journalEntryLines.creditCents })
        .from(journalEntryLines).innerJoin(journalEntries, and(
          eq(journalEntryLines.journalEntryId, journalEntries.id),
          eq(journalEntryLines.organizationId, journalEntries.organizationId),
        )).where(and(
          eq(journalEntryLines.organizationId, organizationId),
          eq(journalEntryLines.accountId, payableAccount[0].id),
          eq(journalEntries.organizationId, organizationId),
        ))
      : [];
    const control = calculatePayablesControl({
      bills: bills.map((bill) => ({ id: bill.id, amountCents: bill.amountCents, currency: bill.currency, status: bill.status, posted: postedBillIds.has(bill.id) })),
      payments: payments.map((payment) => ({ billId: payment.billId, amountCents: payment.amountCents, currency: payment.currency, posted: postedPaymentIds.has(payment.id) })),
      ledgerLines,
    });
    res.json({ control, basis: 'posted supplier bills and posted bill payments compared with the Accounts Payable control account; manual journals and other AP adjustments appear as differences' });
  } catch (error) {
    console.error('Load accounts payable control reconciliation failed:', error);
    res.status(500).json({ error: 'Could not reconcile the supplier subledger to the General Ledger.' });
  }
});

router.get('/bills', async (req: AuthRequest, res) => {
  try {
    const organizationId = req.activeOrg!.id;
    const [bills, payments, billEntries] = await Promise.all([
      db.select({ bill: vendorBills, supplierName: suppliers.name })
        .from(vendorBills).innerJoin(suppliers, and(
          eq(vendorBills.supplierId, suppliers.id),
          eq(vendorBills.organizationId, suppliers.organizationId),
        )).where(eq(vendorBills.organizationId, organizationId)).orderBy(desc(vendorBills.dueAt)),
      db.select().from(vendorBillPayments).where(eq(vendorBillPayments.organizationId, organizationId)),
      db.select().from(journalEntries).where(and(eq(journalEntries.organizationId, organizationId), eq(journalEntries.sourceType, 'VENDOR_BILL'))),
    ]);
    const postedByBill = new Map<number, string>();
    for (const entry of billEntries) if (entry.sourceId !== null) postedByBill.set(entry.sourceId, entry.entryNumber);
    const paidByBill = new Map<number, number>();
    for (const payment of payments) paidByBill.set(payment.billId, (paidByBill.get(payment.billId) ?? 0) + payment.amountCents);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const rows = bills.map(({ bill, supplierName }) => {
      const paidCents = paidByBill.get(bill.id) ?? 0;
      const outstandingCents = Math.max(0, bill.amountCents - paidCents);
      const daysOverdue = calculateDaysOverdue(new Date(bill.dueAt), today, outstandingCents, bill.status);
      return { ...bill, supplierName, paidCents, outstandingCents, daysOverdue, postedJournalEntryNumber: postedByBill.get(bill.id) ?? null };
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

router.post('/bills/:id/post', requireModuleAccess('payments', 'write'), requireRole(WRITE_ROLES), async (req: AuthRequest, res) => {
 const billId=Number(req.params.id), organizationId=req.activeOrg!.id;
 if(!Number.isSafeInteger(billId)||billId<=0){res.status(400).json({error:'Invalid bill ID.'});return;}
 try{
  const [bill]=await db.select().from(vendorBills).where(and(eq(vendorBills.id,billId),eq(vendorBills.organizationId,organizationId))).limit(1);
  if(!bill){res.status(404).json({error:'Supplier bill not found.'});return;}
  if(bill.status==='VOID'){res.status(409).json({error:'Void bills cannot be posted.'});return;}
  await ensurePostingAccounts(organizationId);
  const [existing]=await db.select().from(journalEntries).where(and(eq(journalEntries.organizationId,organizationId),eq(journalEntries.sourceType,'VENDOR_BILL'),eq(journalEntries.sourceId,bill.id))).limit(1);
  if(existing){res.json({entry:existing,alreadyPosted:true});return;}
  const [supplier]=await db.select({name:suppliers.name}).from(suppliers).where(and(eq(suppliers.id,bill.supplierId),eq(suppliers.organizationId,organizationId))).limit(1);
  const expenseCode=getVendorBillExpenseCode(bill.expenseCategory);
  const accounts=await db.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.organizationId,organizationId),inArray(chartOfAccounts.code,[expenseCode,'2000']),eq(chartOfAccounts.isActive,true)));
  const expense=accounts.find(a=>a.code===expenseCode), payable=accounts.find(a=>a.code==='2000');
  if(!expense||!payable){res.status(409).json({error:'The expense or Accounts Payable account is unavailable or inactive.'});return;}
  const entry=await db.transaction(async tx=>{
   const [created]=await tx.insert(journalEntries).values({organizationId,entryNumber:'PENDING-'+Date.now()+'-BILL-'+bill.id,entryDate:bill.billDate,description:'Supplier bill: '+(supplier?.name??'Supplier')+' · '+bill.billNumber,reference:bill.billNumber,currency:bill.currency,sourceType:'VENDOR_BILL',sourceId:bill.id,createdByUserId:req.authUser!.id}).onConflictDoNothing().returning();
   if(!created)return null;
   const [numbered]=await tx.update(journalEntries).set({entryNumber:'JE-'+bill.billDate.getUTCFullYear()+'-'+String(created.id).padStart(6,'0')}).where(and(eq(journalEntries.id,created.id),eq(journalEntries.organizationId,organizationId))).returning();
   const lines=await tx.insert(journalEntryLines).values([
    {organizationId,journalEntryId:numbered.id,accountId:expense.id,description:bill.description,debitCents:bill.amountCents,creditCents:0},
    {organizationId,journalEntryId:numbered.id,accountId:payable.id,description:'Accounts payable · '+bill.billNumber,debitCents:0,creditCents:bill.amountCents}
   ]).returning();
   return {...numbered,lines};
  });
  if(!entry){const [posted]=await db.select().from(journalEntries).where(and(eq(journalEntries.organizationId,organizationId),eq(journalEntries.sourceType,'VENDOR_BILL'),eq(journalEntries.sourceId,bill.id))).limit(1);if(posted){res.json({entry:posted,alreadyPosted:true});return;}throw new Error('Bill journal could not be created.');}
  res.status(201).json({entry,alreadyPosted:false});
 }catch(error){if(isClosedPeriod(error)){res.status(409).json({error:'The bill date falls inside a closed accounting period. Reopen the period before posting.'});return;}console.error('Post supplier bill failed:',error);res.status(500).json({error:'Could not post supplier bill to the ledger.'});}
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
      const [billEntry] = await tx.select().from(journalEntries).where(and(eq(journalEntries.organizationId, req.activeOrg!.id), eq(journalEntries.sourceType, 'VENDOR_BILL'), eq(journalEntries.sourceId, billId))).limit(1);
      if (!billEntry) throw new Error('BILL_NOT_POSTED');
      const prior = await tx.select().from(vendorBillPayments).where(and(
        eq(vendorBillPayments.organizationId, req.activeOrg!.id), eq(vendorBillPayments.billId, billId),
      ));
      const paidSoFar = prior.reduce((sum, row) => sum + row.amountCents, 0);
      const validation = validateVendorBillPayment({
        amountCents: parsed.data.amountCents, currency: parsed.data.currency,
        billAmountCents: bill.amountCents, alreadyPaidCents: paidSoFar,
        billCurrency: bill.currency, billStatus: bill.status,
      });
      if (!validation.valid) throw new Error('BILL_OVERPAYMENT');
      const outstanding = bill.amountCents - paidSoFar;
      const [payment] = await tx.insert(vendorBillPayments).values({
        ...parsed.data, billId, organizationId: req.activeOrg!.id, paidAt,
        createdByUserId: req.authUser!.id,
      }).returning();
      const newStatus = validation.status;
      await tx.update(vendorBills).set({ status: newStatus, updatedAt: new Date() }).where(and(
        eq(vendorBills.id, billId), eq(vendorBills.organizationId, req.activeOrg!.id),
      ));
      const paymentAccountCode=getVendorBillPaymentAccountCode(parsed.data.paymentMethod);
      const accounts=await tx.select().from(chartOfAccounts).where(and(eq(chartOfAccounts.organizationId,req.activeOrg!.id),inArray(chartOfAccounts.code,['2000',paymentAccountCode]),eq(chartOfAccounts.isActive,true)));
      const payable=accounts.find(a=>a.code==='2000'), cashBank=accounts.find(a=>a.code===paymentAccountCode);
      if(!payable||!cashBank)throw new Error('PAYABLE_PAYMENT_ACCOUNT_MISSING');
      const [createdEntry]=await tx.insert(journalEntries).values({organizationId:req.activeOrg!.id,entryNumber:'PENDING-'+Date.now()+'-BILLPAY-'+payment.id,entryDate:paidAt,description:'Supplier bill payment · '+bill.billNumber,reference:parsed.data.reference,currency:bill.currency,sourceType:'VENDOR_BILL_PAYMENT',sourceId:payment.id,createdByUserId:req.authUser!.id}).onConflictDoNothing().returning();
      if(!createdEntry)throw new Error('BILL_PAYMENT_JOURNAL_CONFLICT');
      const [numbered]=await tx.update(journalEntries).set({entryNumber:'JE-'+paidAt.getUTCFullYear()+'-'+String(createdEntry.id).padStart(6,'0')}).where(and(eq(journalEntries.id,createdEntry.id),eq(journalEntries.organizationId,req.activeOrg!.id))).returning();
      const lines=await tx.insert(journalEntryLines).values([
        {organizationId:req.activeOrg!.id,journalEntryId:numbered.id,accountId:payable.id,description:'Reduce payable · '+bill.billNumber,debitCents:parsed.data.amountCents,creditCents:0},
        {organizationId:req.activeOrg!.id,journalEntryId:numbered.id,accountId:cashBank.id,description:'Paid by '+parsed.data.paymentMethod.toLowerCase().replace('_',' '),debitCents:0,creditCents:parsed.data.amountCents},
      ]).returning();
      return { payment, status: newStatus, outstandingCents: outstanding - parsed.data.amountCents, journalEntry:{...numbered,lines} };
    });
    res.status(201).json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'BILL_NOT_POSTED') { res.status(409).json({ error: 'Post this supplier bill to Accounts Payable before recording a payment.' }); return; }
    if (message === 'PAYABLE_PAYMENT_ACCOUNT_MISSING') { res.status(409).json({ error: 'The Accounts Payable or cash/bank account is unavailable or inactive.' }); return; }
    if (message === 'BILL_PAYMENT_JOURNAL_CONFLICT') { res.status(409).json({ error: 'This payment already has a ledger posting.' }); return; }
    if (isClosedPeriod(error)) { res.status(409).json({ error: 'The payment date falls inside a closed accounting period. Reopen the period before recording this payment.' }); return; }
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
