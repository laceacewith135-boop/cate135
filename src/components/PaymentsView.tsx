import {
  CheckCircle2,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  Package,
  Plus,
  Printer,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { OrganizationSummary } from '../types/os';
import { KpiMetricCard, PageHeader, SegmentedControl, SkeletonRows } from './ui/Primitives';

interface InvoiceRow {
  id: number;
  businessId: number | null;
  contactId: number | null;
  businessName: string | null;
  contactName: string | null;
  invoiceNumber: string;
  title: string;
  amountCents: number;
  currency: 'USD' | 'KES' | null;
  isRecurring: boolean;
  status: 'DRAFT' | 'SENT' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID';
  dueAt: string | null;
  paidAt: string | null;
  createdAt: string;
  postedJournalEntryNumber?: string | null;
}

interface ReceivableRow { invoiceId:number; businessId:number|null; contactId:number|null; invoiceNumber:string; title:string; customerName:string; amountCents:number; paidCents:number; creditedCents?:number; outstandingCents:number; currency:'KES'|'USD'|null; dueAt:string|null; daysOverdue:number|null; agingBucket:'CURRENT'|'1_30'|'31_60'|'61_90'|'90_PLUS'|'NO_DUE_DATE'; status:string; postedJournalEntryNumber:string|null; paymentCurrencyMismatch:boolean; }
interface CustomerStatementLine { date:string; type:'INVOICE'|'RECEIPT'|'CREDIT_NOTE'|'REFUND'; reference:string; description:string; currency:'KES'|'USD'|null; debitCents:number; creditCents:number; balanceCents:number|null; journalEntryNumber:string|null; creditNoteId?:number; refundCents?:number; }
interface CustomerStatementPayload { customerName:string; generatedAt:string; lines:CustomerStatementLine[]; totals:Record<'KES'|'USD',{invoicedCents:number;receivedCents:number;creditedCents?:number;balanceCents:number}>; excludedUnpostedPayments:number; excludedCurrencyMismatches:number; unclassifiedInvoices:number; basis:string; }
interface ReceivablesControl { KES:{subledgerCents:number;ledgerCents:number;differenceCents:number}; USD:{subledgerCents:number;ledgerCents:number;differenceCents:number}; unpostedInvoiceCount:number; unpostedReceiptCount:number; unpostedCreditNoteCount:number; unpostedRefundCount:number; currencyMismatchCount:number; invalidSourceCount:number; }
interface ReceivablesPayload { asOf:string; receivables:ReceivableRow[]; summary:Record<'KES'|'USD',{totalCents:number;currentCents:number;days1to30Cents:number;days31to60Cents:number;days61to90Cents:number;over90Cents:number;noDueDateCents:number;invoiceCount:number}>; control:ReceivablesControl; unpostedCount:number; unclassifiedCurrencyCount:number; paymentCurrencyMismatchCount:number; unpostedSuccessfulPaymentCount:number; basis:string; }
interface SupplierRow { id:number; name:string; contactName:string; email:string; phone:string; taxNumber:string; address:string; notes:string; isActive:boolean; }
interface VendorBillRow { id:number; supplierId:number; supplierName:string; billNumber:string; description:string; expenseCategory:string; amountCents:number; currency:'KES'|'USD'; billDate:string; dueAt:string; status:string; paidCents:number; outstandingCents:number; daysOverdue:number; postedJournalEntryNumber?:string|null; }
interface PayablesControlPayload { KES:{subledgerCents:number;ledgerCents:number;differenceCents:number}; USD:{subledgerCents:number;ledgerCents:number;differenceCents:number}; unpostedBillCount:number; unpostedPaymentCount:number; currencyMismatchPaymentCount:number; invalidSourceCount:number; }
interface ExpenseRow {
  id: number; description: string; category: string; amountCents: number;
  currency: 'USD' | 'KES'; expenseDate: string; paymentMethod: string;
  vendor: string; reference: string; notes: string; postedJournalEntryNumber?: string | null;
}

interface AccountingPeriodRow { id: number; periodStart: string; periodEnd: string; status: 'OPEN' | 'CLOSED'; closedAt: string | null; reopenedAt: string | null; }
interface AccountingPeriodEventRow { event: { id: number; accountingPeriodId: number; action: 'CLOSED' | 'REOPENED'; reason: string; createdAt: string }; performerName: string | null; }
interface ChartAccountRow { id: number; code: string; name: string; accountType: string; normalBalance: string; isActive: boolean; isSystem?: boolean; }
interface TrialBalanceRow { accountId: number; accountCode: string; accountName: string; accountType: string; currency: 'USD' | 'KES'; debitCents: number; creditCents: number; debitBalanceCents: number; creditBalanceCents: number; }
interface TrialBalanceCurrency { currency: 'USD' | 'KES'; totalDebitCents: number; totalCreditCents: number; isBalanced: boolean; }
interface StatementRow { accountId: number; accountCode: string; accountName: string; amountCents: number; }
interface IncomeStatementCurrency { currency: 'KES' | 'USD'; revenue: StatementRow[]; expenses: StatementRow[]; totalRevenueCents: number; totalExpenseCents: number; netIncomeCents: number; }
interface BalanceSheetCurrency { currency: 'KES' | 'USD'; assets: StatementRow[]; liabilities: StatementRow[]; equity: StatementRow[]; currentEarningsCents: number; totalAssetsCents: number; totalLiabilitiesCents: number; totalEquityCents: number; totalLiabilitiesAndEquityCents: number; differenceCents: number; isBalanced: boolean; }
interface CashFlowRow { accountCode: string; accountName: string; amountCents: number; }
interface CashFlowCurrency { currency: 'KES' | 'USD'; operating: CashFlowRow[]; investing: CashFlowRow[]; financing: CashFlowRow[]; unclassified: CashFlowRow[]; operatingNetCents: number; investingNetCents: number; financingNetCents: number; unclassifiedNetCents: number; openingCashCents: number; netChangeCents: number; closingCashCents: number; ledgerCashBalanceCents: number; isReconciled: boolean; }
interface FinancialStatementsPayload { period: { from: string; to: string }; incomeStatement: IncomeStatementCurrency[]; balanceSheet: BalanceSheetCurrency[]; cashFlowStatement: CashFlowCurrency[]; basis: string; }
interface JournalLineDraft { accountId: string; description: string; debit: string; credit: string; }
interface JournalEntryRow { id: number; entryNumber: string; entryDate: string; description: string; reference: string; currency: 'USD' | 'KES'; sourceType: string | null; sourceId: number | null; reversalOfId: number | null; lines: Array<{ id: number; accountId: number; debitCents: number; creditCents: number; account: ChartAccountRow }> }

interface BankAccountRow { id: number; name: string; bankName: string; currency: 'USD' | 'KES'; accountLast4: string; isActive: boolean; }
interface BankStatementRow { id: number; bankAccountId: number; transactionDate: string; description: string; reference: string; direction: 'CREDIT' | 'DEBIT'; amountCents: number; currency: 'USD' | 'KES'; matchType: 'UNMATCHED' | 'PAYMENT' | 'INVOICE' | 'EXPENSE' | 'SUPPLIER_PAYMENT' | 'CUSTOMER_REFUND' | 'IGNORED'; matchedRecordId: number | null; }
interface CustomerRefundReconRow { id:number; refundNumber:string; reason:string; amountCents:number; currency:'KES'|'USD'; method:string; refundDate:string; postedJournalEntryNumber:string|null; }
interface SupplierPaymentReconRow { id:number; billId:number; reference:string; amountCents:number; currency:'KES'|'USD'; paymentMethod:string; paidAt:string; billNumber:string; supplierName:string; postedJournalEntryNumber:string|null; }

interface PackageRow {
  id: number;
  name: string;
  description: string;
  priceCents: number;
  billingInterval: 'MONTHLY' | 'QUARTERLY' | 'ONE_TIME';
  isActive: boolean;
}

interface TransactionRow {
  id: number;
  invoiceId: number | null;
  provider: string;
  reference: string;
  amountCents: number;
  currency: string;
  channel: string;
  status: string;
  customerEmail: string;
  createdAt: string;
  postedJournalEntryNumber?: string | null;
}

interface PaystackInfo {
  connected: boolean;
  testMode: boolean;
  publicKey: string;
}

interface PaymentsPayload {
  summary: {
    totalCollectedByCurrency: { USD: number; KES: number; unclassified: number };
    mrrByCurrency: { USD: number; KES: number; unclassified: number };
    outstandingByCurrency: { USD: number; KES: number; unclassified: number };
    unclassifiedInvoiceCount: number;
    overdueCount: number;
    draftCount: number;
    paystackTotalCollectedByCurrency: { USD: number; KES: number; unclassified: number };
    paystackSuccessCount: number;
    paystackPendingCount: number;
    paystackFailedCount: number;
  };
  invoices: InvoiceRow[];
  packages: PackageRow[];
  businesses: Array<{ id: number; name: string; industry: string }>;
  contacts: Array<{ id: number; firstName: string; lastName: string; email: string }>;
  transactions: TransactionRow[];
  stripeConnected: boolean;
  paystack: PaystackInfo;
}

interface PaymentsViewProps {
  activeOrg: OrganizationSummary;
  activeRole: string;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

function formatCurrency(cents: number, currency = 'USD'): string {
  const amount = cents / 100;
  if (currency === 'KES') {
    return `KES ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  });
}

function formatCurrencyBreakdown(values: { USD: number; KES: number }): string {
  return `KES ${(values.KES / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · ${formatCurrency(values.USD, 'USD')}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function PaymentsView({ activeOrg, activeRole, onNotify }: PaymentsViewProps) {
  const [tab, setTab] = useState<'invoices' | 'receivables' | 'packages' | 'transactions' | 'expenses' | 'payables' | 'reconciliation' | 'accounting' | 'statements'>('invoices');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<PaymentsPayload | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [supplierReconPayments, setSupplierReconPayments] = useState<SupplierPaymentReconRow[]>([]);
  const [customerRefundReconRows, setCustomerRefundReconRows] = useState<CustomerRefundReconRow[]>([]);
  const [receivables, setReceivables] = useState<ReceivablesPayload | null>(null);
  const [receivablesLoading, setReceivablesLoading] = useState(false);
  const [customerStatement, setCustomerStatement] = useState<CustomerStatementPayload|null>(null);
  const [customerStatementLoading, setCustomerStatementLoading] = useState(false);
  const [creditNoteInvoice, setCreditNoteInvoice] = useState<ReceivableRow|null>(null);
  const [creditNoteSaving, setCreditNoteSaving] = useState(false);
  const [refundCreditNote, setRefundCreditNote] = useState<CustomerStatementLine|null>(null);
  const [refundSaving, setRefundSaving] = useState(false);
  const [refundForm, setRefundForm] = useState({number:'',reason:'',amount:'',method:'BANK_TRANSFER' as 'CASH'|'BANK_TRANSFER'|'CARD'|'MOBILE_MONEY',reference:'',date:new Date().toISOString().slice(0,10)});
  const [creditNoteForm, setCreditNoteForm] = useState({ number:'', reason:'', amount:'', date:new Date().toISOString().slice(0,10) });
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [vendorBills, setVendorBills] = useState<VendorBillRow[]>([]);\n  const [payablesControl, setPayablesControl] = useState<PayablesControlPayload | null>(null);
  const [payablesLoading, setPayablesLoading] = useState(false);
  const [supplierFormOpen, setSupplierFormOpen] = useState(false);
  const [billFormOpen, setBillFormOpen] = useState(false);
  const [payableSaving, setPayableSaving] = useState(false);
  const [supplierForm, setSupplierForm] = useState({name:'',contactName:'',email:'',phone:'',taxNumber:'',address:'',notes:''});
  const [billForm, setBillForm] = useState({supplierId:'',billNumber:'',description:'',expenseCategory:'OTHER',amount:'',currency:'KES' as 'KES'|'USD',billDate:new Date().toISOString().slice(0,10),dueAt:new Date().toISOString().slice(0,10),notes:''});
  const [chartAccounts, setChartAccounts] = useState<ChartAccountRow[]>([]);
  const [customAccountSaving, setCustomAccountSaving] = useState(false);
  const [customAccountForm, setCustomAccountForm] = useState({ code: '', name: '', accountType: 'EXPENSE' as 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE' });

  const [journalEntries, setJournalEntries] = useState<JournalEntryRow[]>([]);
  const [trialBalance, setTrialBalance] = useState<{ rows: TrialBalanceRow[]; currencies: TrialBalanceCurrency[] }>({ rows: [], currencies: [] });
  const [accountingLoading, setAccountingLoading] = useState(false);
  const [accountingPeriods, setAccountingPeriods] = useState<AccountingPeriodRow[]>([]);
  const [accountingPeriodEvents, setAccountingPeriodEvents] = useState<AccountingPeriodEventRow[]>([]);
  const [periodStart, setPeriodStart] = useState(new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10));
  const [periodReason, setPeriodReason] = useState('');
  const [periodSaving, setPeriodSaving] = useState(false);
  const [statementLoading, setStatementLoading] = useState(false);
  const [statementFrom, setStatementFrom] = useState(new Date(new Date().getFullYear(), 0, 1).toISOString().slice(0, 10));
  const [statementTo, setStatementTo] = useState(new Date().toISOString().slice(0, 10));
  const [financialStatements, setFinancialStatements] = useState<FinancialStatementsPayload | null>(null);
  const [journalFormOpen, setJournalFormOpen] = useState(false);
  const [journalSaving, setJournalSaving] = useState(false);
  const [reversalEntryId, setReversalEntryId] = useState<number | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalDate, setReversalDate] = useState(new Date().toISOString().slice(0, 10));
  const [reversalSaving, setReversalSaving] = useState(false);
  const [journalDate, setJournalDate] = useState(new Date().toISOString().slice(0, 10));
  const [journalDescription, setJournalDescription] = useState('');
  const [journalReference, setJournalReference] = useState('');
  const [journalCurrency, setJournalCurrency] = useState<'KES' | 'USD'>('KES');
  const [journalLines, setJournalLines] = useState<JournalLineDraft[]>([
    { accountId: '', description: '', debit: '', credit: '' },
    { accountId: '', description: '', debit: '', credit: '' },
  ]);
  const [expensesLoading, setExpensesLoading] = useState(false);
  const [expenseFormOpen, setExpenseFormOpen] = useState(false);
  const [expenseSaving, setExpenseSaving] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRow[]>([]);
  const [bankRows, setBankRows] = useState<BankStatementRow[]>([]);
  const [reconLoading, setReconLoading] = useState(false);
  const [accountFormOpen, setAccountFormOpen] = useState(false);
  const [accountForm, setAccountForm] = useState({ name: '', bankName: '', currency: 'KES' as 'USD' | 'KES', accountLast4: '' });
  const [selectedBankAccount, setSelectedBankAccount] = useState('');
  const [statementCsv, setStatementCsv] = useState('');
  const [matchSelections, setMatchSelections] = useState<Record<number, string>>({});
  const [reconSaving, setReconSaving] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    description: '', category: 'OTHER', amount: '', currency: 'KES' as 'USD' | 'KES',
    expenseDate: new Date().toISOString().slice(0, 10), paymentMethod: 'BANK_TRANSFER',
    vendor: '', reference: '', notes: '',
  });

  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [paystackModalOpen, setPaystackModalOpen] = useState(false);
  const [paystackCurrencyModal, setPaystackCurrencyModal] = useState<{ invoiceId: number; title: string; amountCents: number; currency: 'USD' | 'KES' } | null>(null);
  const [printInvoice, setPrintInvoice] = useState<InvoiceRow | null>(null);
  const [receiptInvoice, setReceiptInvoice] = useState<InvoiceRow | null>(null);
  const [receiptSaving, setReceiptSaving] = useState(false);
  const [receiptForm, setReceiptForm] = useState({ amount: '', reference: '', method: 'MOBILE_MONEY' as 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'MOBILE_MONEY', receivedAt: new Date().toISOString().slice(0, 10), notes: '' });
  const [saving, setSaving] = useState(false);

  const [invForm, setInvForm] = useState({
    businessId: '',
    contactId: '',
    packageId: '',
    title: '',
    amountDollars: '497.00',
    currency: '' as '' | 'USD' | 'KES',
    isRecurring: true,
    status: 'SENT' as 'DRAFT' | 'SENT' | 'PAID',
    dueDate: '',
  });

  const [pkgForm, setPkgForm] = useState({
    name: '',
    description: '',
    priceDollars: '497.00',
    billingInterval: 'MONTHLY' as 'MONTHLY' | 'QUARTERLY' | 'ONE_TIME',
  });

  const [paystackForm, setPaystackForm] = useState({
    publicKey: '',
    secretKey: '',
    testMode: true,
  });

  const canManage = ['OWNER', 'ADMIN', 'MANAGER'].includes(activeRole);
  const canWrite = ['OWNER', 'ADMIN', 'MANAGER', 'SALES_REP'].includes(activeRole);

  async function submitManualReceipt(event: FormEvent) {
    event.preventDefault();
    if (!receiptInvoice || !receiptInvoice.currency) return;
    const amount = Number(receiptForm.amount);
    const amountCents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amountCents)) {
      onNotify('Enter a valid positive receipt amount.', 'error');
      return;
    }
    setReceiptSaving(true);
    try {
      const result = await apiRequest<{ remainingCents: number; invoiceStatus: string }>('/api/accounting/manual-receipts', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: receiptInvoice.id,
          amountCents,
          currency: receiptInvoice.currency,
          reference: receiptForm.reference.trim(),
          method: receiptForm.method,
          receivedAt: receiptForm.receivedAt,
          notes: receiptForm.notes,
        }),
      });
      setReceiptInvoice(null);
      setReceiptForm({ amount: '', reference: '', method: 'MOBILE_MONEY', receivedAt: new Date().toISOString().slice(0, 10), notes: '' });
      await Promise.all([loadPayments(), loadAccounting()]);
      onNotify(result.remainingCents === 0 ? 'Receipt recorded. Invoice fully settled.' : 'Partial receipt recorded and posted to the General Ledger.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not record the receipt.', 'error');
    } finally {
      setReceiptSaving(false);
    }
  }

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PaymentsPayload>('/api/payments');
      setData(res);
      setPaystackForm((prev) => ({
        ...prev,
        publicKey: res.paystack.publicKey,
        testMode: res.paystack.testMode,
      }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load payments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [activeOrg.id, onNotify]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const loadAccounting = useCallback(async () => {
    setAccountingLoading(true);
    try {
      const accountResult = await apiRequest<{ accounts: ChartAccountRow[] }>('/api/accounting/accounts');
      const [entryResult, balanceResult, periodResult] = await Promise.all([
        apiRequest<{ entries: JournalEntryRow[] }>('/api/accounting/journal-entries'),
        apiRequest<{ rows: TrialBalanceRow[]; currencies: TrialBalanceCurrency[] }>('/api/accounting/trial-balance'),
        apiRequest<{ periods: AccountingPeriodRow[]; events: AccountingPeriodEventRow[] }>('/api/accounting/periods'),
      ]);
      setChartAccounts(accountResult.accounts);
      setJournalEntries(entryResult.entries);
      setTrialBalance({ rows: balanceResult.rows, currencies: balanceResult.currencies });
      setAccountingPeriods(periodResult.periods);
      setAccountingPeriodEvents(periodResult.events);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load the general ledger.', 'error');
    } finally {
      setAccountingLoading(false);
    }
  }, [activeOrg.id, onNotify]);

  useEffect(() => {
    if (tab === 'accounting') loadAccounting();
  }, [tab, loadAccounting]);

  const loadFinancialStatements = useCallback(async () => {
    setStatementLoading(true);
    try {
      const result = await apiRequest<FinancialStatementsPayload>('/api/accounting/financial-statements?from=' + encodeURIComponent(statementFrom) + '&asOf=' + encodeURIComponent(statementTo));
      setFinancialStatements(result);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load financial statements.', 'error');
    } finally {
      setStatementLoading(false);
    }
  }, [activeOrg.id, statementFrom, statementTo, onNotify]);

  useEffect(() => {
    if (tab === 'statements') loadFinancialStatements();
  }, [tab, loadFinancialStatements]);


  async function closeAccountingPeriod(event: FormEvent) {
    event.preventDefault();
    if (!periodReason.trim()) { onNotify('Enter a reason for closing this month.', 'error'); return; }
    setPeriodSaving(true);
    try {
      await apiRequest('/api/accounting/periods/close', { method: 'POST', body: JSON.stringify({ periodStart, reason: periodReason }) });
      setPeriodReason('');
      await loadAccounting();
      onNotify('Accounting month closed. New journal postings into this month are blocked.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not close accounting month.', 'error');
    } finally { setPeriodSaving(false); }
  }

  async function reopenAccountingPeriod(periodId: number) {
    if (!periodReason.trim()) { onNotify('Enter a reason before reopening a month.', 'error'); return; }
    setPeriodSaving(true);
    try {
      await apiRequest('/api/accounting/periods/' + periodId + '/reopen', { method: 'POST', body: JSON.stringify({ reason: periodReason }) });
      setPeriodReason('');
      await loadAccounting();
      onNotify('Accounting month reopened. The action is recorded in the audit history.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reopen accounting month.', 'error');
    } finally { setPeriodSaving(false); }
  }

  async function saveCustomAccount(event: FormEvent) {
    event.preventDefault();
    setCustomAccountSaving(true);
    const normalBalance = ['ASSET', 'EXPENSE'].includes(customAccountForm.accountType) ? 'DEBIT' : 'CREDIT';
    try {
      await apiRequest('/api/accounting/accounts', { method: 'POST', body: JSON.stringify({ ...customAccountForm, code: customAccountForm.code.trim().toUpperCase(), normalBalance }) });
      setCustomAccountForm({ code: '', name: '', accountType: 'EXPENSE' });
      await loadAccounting();
      onNotify('Custom account created.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create account.', 'error');
    } finally {
      setCustomAccountSaving(false);
    }
  }

  async function setCustomAccountActive(account: ChartAccountRow, isActive: boolean) {
    try {
      await apiRequest('/api/accounting/accounts/' + account.id, { method: 'PATCH', body: JSON.stringify({ isActive }) });
      await loadAccounting();
      onNotify(isActive ? 'Account reactivated.' : 'Account deactivated. Existing ledger history is preserved.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update account.', 'error');
    }
  }

  async function submitJournalReversal(event: FormEvent) {
    event.preventDefault();
    if (!reversalEntryId) return;
    setReversalSaving(true);
    try {
      await apiRequest('/api/accounting/journal-entries/' + reversalEntryId + '/reverse', {
        method: 'POST',
        body: JSON.stringify({ reason: reversalReason, reversalDate }),
      });
      setReversalEntryId(null);
      setReversalReason('');
      await loadAccounting();
      onNotify('Reversal posted as a new journal entry. The original remains unchanged.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not reverse this journal entry.', 'error');
    } finally {
      setReversalSaving(false);
    }
  }

  async function saveJournalEntry(event: FormEvent) {
    event.preventDefault();
    const lines = journalLines.map((line) => ({
      accountId: Number(line.accountId),
      description: line.description,
      debitCents: Math.round((Number(line.debit) || 0) * 100),
      creditCents: Math.round((Number(line.credit) || 0) * 100),
    }));
    if (lines.some((line) => !Number.isSafeInteger(line.accountId) || line.accountId <= 0)) {
      onNotify('Choose an account for every journal line.', 'error');
      return;
    }
    setJournalSaving(true);
    try {
      await apiRequest('/api/accounting/journal-entries', {
        method: 'POST',
        body: JSON.stringify({
          entryDate: journalDate + 'T12:00:00.000Z',
          description: journalDescription,
          reference: journalReference,
          currency: journalCurrency,
          lines,
        }),
      });
      setJournalFormOpen(false);
      setJournalDescription('');
      setJournalReference('');
      setJournalLines([
        { accountId: '', description: '', debit: '', credit: '' },
        { accountId: '', description: '', debit: '', credit: '' },
      ]);
      await loadAccounting();
      onNotify('Balanced journal entry posted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post journal entry.', 'error');
    } finally {
      setJournalSaving(false);
    }
  }

  const loadPayables = useCallback(async () => {
    setPayablesLoading(true);
    try {
      const [supplierResult, billResult, controlResult] = await Promise.all([
        apiRequest<{suppliers:SupplierRow[]}>('/api/payables/suppliers'),
        apiRequest<{bills:VendorBillRow[]}>('/api/payables/bills'),
        apiRequest<{control:PayablesControlPayload}>('/api/payables/control'),
      ]);
      setSuppliers(supplierResult.suppliers);
      setVendorBills(billResult.bills);
      setPayablesControl(controlResult.control);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load accounts payable.', 'error');
    } finally { setPayablesLoading(false); }
  }, [activeOrg.id, onNotify]);

  useEffect(() => { if (tab === 'payables') loadPayables(); }, [tab, loadPayables]);

  async function saveSupplier(event: FormEvent) {
    event.preventDefault(); setPayableSaving(true);
    try {
      await apiRequest('/api/payables/suppliers', {method:'POST',body:JSON.stringify(supplierForm)});
      setSupplierForm({name:'',contactName:'',email:'',phone:'',taxNumber:'',address:'',notes:''});
      setSupplierFormOpen(false); await loadPayables(); onNotify('Supplier saved.', 'success');
    } catch(err) { onNotify(err instanceof Error ? err.message : 'Could not save supplier.', 'error'); }
    finally { setPayableSaving(false); }
  }

  async function saveVendorBill(event: FormEvent) {
    event.preventDefault();
    const amount=Number(billForm.amount);
    if(!Number.isFinite(amount)||amount<=0){onNotify('Enter a valid bill amount.','error');return;}
    setPayableSaving(true);
    try {
      await apiRequest('/api/payables/bills',{method:'POST',body:JSON.stringify({...billForm,supplierId:Number(billForm.supplierId),amountCents:Math.round(amount*100)})});
      setBillForm({...billForm,billNumber:'',description:'',amount:'',notes:''});
      setBillFormOpen(false); await loadPayables(); onNotify('Supplier bill recorded. Post it to Accounts Payable before recording a payment.','success');
    } catch(err) { onNotify(err instanceof Error ? err.message : 'Could not save supplier bill.', 'error'); }
    finally { setPayableSaving(false); }
  }

  async function postVendorBill(bill: VendorBillRow) {
    setPayableSaving(true);
    try {
      const result=await apiRequest<{entry:{entryNumber:string};alreadyPosted?:boolean}>('/api/payables/bills/'+bill.id+'/post',{method:'POST'});
      await Promise.all([loadPayables(),loadAccounting()]);
      onNotify(result.alreadyPosted?'This bill was already posted.':'Supplier bill posted to the General Ledger · '+result.entry.entryNumber,'success');
    } catch(err) { onNotify(err instanceof Error ? err.message : 'Could not post supplier bill.','error'); }
    finally { setPayableSaving(false); }
  }

  async function recordVendorBillPayment(bill: VendorBillRow) {
    const amount=window.prompt('Payment amount ('+bill.currency+'). Outstanding: '+formatCurrency(bill.outstandingCents,bill.currency));
    if(amount===null)return;
    const numeric=Number(amount);
    if(!Number.isFinite(numeric)||numeric<=0){onNotify('Enter a valid positive payment amount.','error');return;}
    const reference=window.prompt('Payment reference (e.g. MPESA or bank reference):');
    if(!reference)return;
    const paymentMethod=window.prompt('Method: CASH, BANK_TRANSFER, CARD or MOBILE_MONEY','BANK_TRANSFER');
    if(!paymentMethod)return;
    const method=paymentMethod.toUpperCase();
    if(!['CASH','BANK_TRANSFER','CARD','MOBILE_MONEY'].includes(method)){onNotify('Choose a supported payment method.','error');return;}
    setPayableSaving(true);
    try {
      await apiRequest('/api/payables/bills/'+bill.id+'/payments',{method:'POST',body:JSON.stringify({reference,amountCents:Math.round(numeric*100),currency:bill.currency,paymentMethod:method,paidAt:new Date().toISOString().slice(0,10),notes:''})});
      await loadPayables(); onNotify('Bill payment recorded and posted to the General Ledger.','success');
    } catch(err) { onNotify(err instanceof Error ? err.message : 'Could not record bill payment.','error'); }
    finally { setPayableSaving(false); }
  }

  const loadCustomerStatement = useCallback(async (row: ReceivableRow) => {
    const params = row.businessId ? 'businessId=' + row.businessId : row.contactId ? 'contactId=' + row.contactId : '';
    if (!params) { onNotify('This invoice has no linked customer record for a statement.', 'error'); return; }
    setCustomerStatementLoading(true);
    try {
      const result = await apiRequest<CustomerStatementPayload>('/api/accounting/customer-statement?' + params);
      setCustomerStatement(result);
    } catch (err) { onNotify(err instanceof Error ? err.message : 'Could not load customer statement.', 'error'); }
    finally { setCustomerStatementLoading(false); }
  }, [activeOrg.id, onNotify]);

  async function submitCreditNote(event: FormEvent) {
    event.preventDefault();
    if (!creditNoteInvoice || !creditNoteInvoice.currency) return;
    const amount = Number(creditNoteForm.amount);
    const amountCents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amountCents)) {
      onNotify('Enter a valid positive credit note amount.', 'error'); return;
    }
    setCreditNoteSaving(true);
    try {
      const result = await apiRequest<{ remainingReceivableCents:number }>('/api/accounting/credit-notes', {
        method:'POST',
        body:JSON.stringify({
          invoiceId:creditNoteInvoice.invoiceId,
          creditNoteNumber:creditNoteForm.number.trim(),
          reason:creditNoteForm.reason.trim(),
          amountCents,
          currency:creditNoteInvoice.currency,
          creditDate:creditNoteForm.date,
        }),
      });
      setCreditNoteInvoice(null);
      setCreditNoteForm({ number:'', reason:'', amount:'', date:new Date().toISOString().slice(0,10) });
      await Promise.all([loadReceivables(), loadAccounting()]);
      onNotify('Credit note posted to the General Ledger. Remaining receivable: '+formatCurrency(result.remainingReceivableCents,creditNoteInvoice.currency)+'.','success');
    } catch(err) {
      onNotify(err instanceof Error ? err.message : 'Could not post the credit note.','error');
    } finally { setCreditNoteSaving(false); }
  }

  async function submitCustomerRefund(event: FormEvent) {
    event.preventDefault();
    if (!refundCreditNote?.creditNoteId) return;
    const amount = Number(refundForm.amount);
    const amountCents = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(amountCents)) {
      onNotify('Enter a valid positive refund amount.', 'error'); return;
    }
    setRefundSaving(true);
    try {
      await apiRequest('/api/accounting/customer-refunds', {
        method:'POST',
        body:JSON.stringify({
          creditNoteId:refundCreditNote.creditNoteId,
          refundNumber:refundForm.number.trim(),
          reason:refundForm.reason.trim(),
          amountCents,
          method:refundForm.method,
          reference:refundForm.reference.trim(),
          refundDate:refundForm.date,
        }),
      });
      setRefundCreditNote(null);
      setRefundForm({number:'',reason:'',amount:'',method:'BANK_TRANSFER',reference:'',date:new Date().toISOString().slice(0,10)});
      setCustomerStatement(null);
      await Promise.all([loadReceivables(),loadAccounting()]);
      onNotify('Customer refund recorded and posted to the General Ledger.','success');
    } catch(err) {
      onNotify(err instanceof Error ? err.message : 'Could not record customer refund.','error');
    } finally { setRefundSaving(false); }
  }

  const loadReceivables = useCallback(async () => {
    setReceivablesLoading(true);
    try {
      const [result, controlResult]=await Promise.all([
        apiRequest<Omit<ReceivablesPayload,'control'>>('/api/accounting/receivables-aging'),
        apiRequest<{control:ReceivablesControl}>('/api/accounting/receivables-control'),
      ]);
      setReceivables({...result,control:controlResult.control});
    } catch(err) { onNotify(err instanceof Error ? err.message : 'Could not load receivables ageing.','error'); }
    finally { setReceivablesLoading(false); }
  }, [activeOrg.id,onNotify]);

  useEffect(()=>{if(tab==='receivables')loadReceivables();},[tab,loadReceivables]);

  const loadExpenses = useCallback(async () => {
    setExpensesLoading(true);
    try {
      const result = await apiRequest<{ expenses: ExpenseRow[] }>('/api/expenses');
      setExpenses(result.expenses);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load expenses.', 'error');
    } finally {
      setExpensesLoading(false);
    }
  }, [activeOrg.id, onNotify]);

  useEffect(() => {
    if (tab === 'expenses') loadExpenses();
  }, [tab, loadExpenses]);

  async function saveExpense(event: FormEvent) {
    event.preventDefault();
    const amount = Number(expenseForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify('Enter a valid positive expense amount.', 'error');
      return;
    }
    setExpenseSaving(true);
    try {
      const expenseDate = new Date(expenseForm.expenseDate + 'T12:00:00.000Z').toISOString();
      await apiRequest('/api/expenses', { method: 'POST', body: JSON.stringify({
        ...expenseForm, amountCents: Math.round(amount * 100), expenseDate,
      }) });
      setExpenseFormOpen(false);
      setExpenseForm({ description: '', category: 'OTHER', amount: '', currency: 'KES', expenseDate: new Date().toISOString().slice(0, 10), paymentMethod: 'BANK_TRANSFER', vendor: '', reference: '', notes: '' });
      await loadExpenses();
      onNotify('Expense recorded.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save expense.', 'error');
    } finally {
      setExpenseSaving(false);
    }
  }

  async function postExpenseToLedger(id: number) {
    try {
      const result = await apiRequest<{ entry: { entryNumber: string }; alreadyPosted: boolean }>('/api/accounting/journal-entries/post-expense/' + id, { method: 'POST' });
      await Promise.all([loadExpenses(), loadAccounting()]);
      onNotify(result.alreadyPosted ? 'This expense was already posted to the ledger.' : 'Expense posted to the general ledger as ' + result.entry.entryNumber + '.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post expense to the ledger.', 'error');
    }
  }

  async function postInvoiceToLedger(id: number) {
    try {
      const result = await apiRequest<{ entry: { entryNumber: string }; alreadyPosted: boolean }>('/api/accounting/journal-entries/post-invoice/' + id, { method: 'POST' });
      await Promise.all([loadPayments(), loadAccounting()]);
      onNotify(result.alreadyPosted ? 'This invoice was already posted to the ledger.' : 'Invoice posted as ' + result.entry.entryNumber + '.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post invoice to the ledger.', 'error');
    }
  }

  async function postPaymentToLedger(id: number) {
    try {
      const result = await apiRequest<{ entry: { entryNumber: string }; alreadyPosted: boolean }>('/api/accounting/journal-entries/post-payment/' + id, { method: 'POST' });
      await Promise.all([loadPayments(), loadAccounting()]);
      onNotify(result.alreadyPosted ? 'This payment was already posted to the ledger.' : 'Verified payment posted as ' + result.entry.entryNumber + '.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not post payment to the ledger.', 'error');
    }
  }

  async function deleteExpense(id: number) {
    if (!window.confirm('Delete this expense record?')) return;
    try {
      await apiRequest('/api/expenses/' + id, { method: 'DELETE' });
      await loadExpenses();
      onNotify('Expense deleted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete expense.', 'error');
    }
  }

  const loadReconciliation = useCallback(async () => {
    setReconLoading(true);
    try {
      const [accountResult, rowResult, expenseResult, entryResult, supplierPaymentResult, customerRefundResult] = await Promise.all([
        apiRequest<{ accounts: BankAccountRow[] }>('/api/bank-reconciliation/accounts'),
        apiRequest<{ transactions: BankStatementRow[] }>('/api/bank-reconciliation/transactions'),
        apiRequest<{ expenses: ExpenseRow[] }>('/api/expenses'),
        apiRequest<{ entries: JournalEntryRow[] }>('/api/accounting/journal-entries'),
        apiRequest<{ payments: SupplierPaymentReconRow[] }>('/api/payables/reconciliation-payments'),
        apiRequest<{ refunds: CustomerRefundReconRow[] }>('/api/accounting/customer-refunds'),
      ]);
      setBankAccounts(accountResult.accounts);
      setExpenses(expenseResult.expenses);
      setJournalEntries(entryResult.entries);
      setSupplierReconPayments(supplierPaymentResult.payments);
      setCustomerRefundReconRows(customerRefundResult.refunds);
      setBankRows(rowResult.transactions);
      setSelectedBankAccount((current) => current || String(accountResult.accounts[0]?.id ?? ''));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not load bank reconciliation.', 'error');
    } finally {
      setReconLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (tab === 'reconciliation') loadReconciliation();
  }, [tab, loadReconciliation]);

  async function saveBankAccount(event: FormEvent) {
    event.preventDefault();
    setReconSaving(true);
    try {
      const result = await apiRequest<{ account: BankAccountRow }>('/api/bank-reconciliation/accounts', {
        method: 'POST', body: JSON.stringify(accountForm),
      });
      setBankAccounts((current) => [result.account, ...current]);
      setSelectedBankAccount(String(result.account.id));
      setAccountFormOpen(false);
      setAccountForm({ name: '', bankName: '', currency: 'KES', accountLast4: '' });
      onNotify('Bank account added.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add bank account.', 'error');
    } finally {
      setReconSaving(false);
    }
  }

  async function importBankStatement(event: FormEvent) {
    event.preventDefault();
    if (!selectedBankAccount || !statementCsv.trim()) {
      onNotify('Choose a bank account and select a CSV statement.', 'error');
      return;
    }
    setReconSaving(true);
    try {
      const result = await apiRequest<{ imported: number; duplicatesSkipped: number }>('/api/bank-reconciliation/accounts/' + selectedBankAccount + '/import', {
        method: 'POST', body: JSON.stringify({ csv: statementCsv }),
      });
      setStatementCsv('');
      await loadReconciliation();
      onNotify(`Imported ${result.imported} lines; skipped ${result.duplicatesSkipped} duplicates.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Statement import failed.', 'error');
    } finally {
      setReconSaving(false);
    }
  }

  async function reconcileBankRow(row: BankStatementRow) {
    const selected = matchSelections[row.id] ?? '';
    const [type, idText] = selected.split(':');
    const recordId = Number(idText);
    if (!(['PAYMENT', 'EXPENSE', 'SUPPLIER_PAYMENT', 'CUSTOMER_REFUND'] as string[]).includes(type) || !Number.isSafeInteger(recordId) || recordId <= 0) {
      onNotify('Choose a matching payment, expense, supplier payment, or customer refund first.', 'error');
      return;
    }
    setReconSaving(true);
    try {
      await apiRequest('/api/bank-reconciliation/transactions/' + row.id + '/match', {
        method: 'POST', body: JSON.stringify({ type, recordId }),
      });
      await loadReconciliation();
      onNotify('Bank statement line reconciled.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not match this statement line.', 'error');
    } finally {
      setReconSaving(false);
    }
  }

  async function updateBankRow(row: BankStatementRow, action: 'unmatch' | 'ignore') {
    setReconSaving(true);
    try {
      await apiRequest('/api/bank-reconciliation/transactions/' + row.id + '/' + action, { method: 'POST' });
      await loadReconciliation();
      onNotify(action === 'ignore' ? 'Statement line ignored.' : 'Match removed.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update statement line.', 'error');
    } finally {
      setReconSaving(false);
    }
  }

  function applyPackagePreset(pkgIdStr: string) {
    setInvForm((prev) => {
      const pkg = data?.packages.find((p) => String(p.id) === pkgIdStr);
      if (!pkg) return { ...prev, packageId: '' };
      return {
        ...prev,
        packageId: pkgIdStr,
        title: pkg.name,
        amountDollars: (pkg.priceCents / 100).toFixed(2),
        isRecurring: pkg.billingInterval !== 'ONE_TIME',
      };
    });
  }

  async function handleCreateInvoice(e: FormEvent) {
    e.preventDefault();
    const amountCents = Math.round(Number(invForm.amountDollars) * 100);
    if (!invForm.currency) {
      onNotify('Choose the invoice currency before saving.', 'error');
      return;
    }
    if (!Number.isFinite(amountCents) || amountCents < 100) {
      onNotify('Enter an invoice amount of at least 1.00 in the selected currency.', 'error');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/api/payments/invoices', {
        method: 'POST',
        body: JSON.stringify({
          businessId: invForm.businessId ? Number(invForm.businessId) : null,
          contactId: invForm.contactId ? Number(invForm.contactId) : null,
          title: invForm.title.trim(),
          amountCents,
          currency: invForm.currency,
          isRecurring: invForm.isRecurring,
          status: invForm.status,
          dueAt: invForm.dueDate ? new Date(invForm.dueDate).toISOString() : null,
        }),
      });
      setInvoiceModalOpen(false);
      setInvForm({
        businessId: '',
        contactId: '',
        packageId: '',
        title: '',
        amountDollars: '497.00',
        currency: '',
        isRecurring: true,
        status: 'SENT',
        dueDate: '',
      });
      onNotify('Invoice created.');
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create invoice.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateInvoiceStatus(id: number, status: InvoiceRow['status']) {
    try {
      await apiRequest(`/api/payments/invoices/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onNotify(`Invoice marked ${status}.`);
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update invoice.', 'error');
    }
  }

  async function handleDeleteInvoice(id: number) {
    try {
      await apiRequest(`/api/payments/invoices/${id}`, { method: 'DELETE' });
      onNotify('Invoice deleted.');
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete invoice.', 'error');
    }
  }

  async function handleCreatePackage(e: FormEvent) {
    e.preventDefault();
    const priceCents = Math.round(Number(pkgForm.priceDollars) * 100);
    if (!Number.isFinite(priceCents) || priceCents < 100) {
      onNotify('Enter a package price of at least $1.00.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/payments/packages', {
        method: 'POST',
        body: JSON.stringify({
          name: pkgForm.name.trim(),
          description: pkgForm.description.trim(),
          priceCents,
          billingInterval: pkgForm.billingInterval,
        }),
      });
      setPkgModalOpen(false);
      setPkgForm({ name: '', description: '', priceDollars: '497.00', billingInterval: 'MONTHLY' });
      onNotify('Service package saved.');
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save package.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSeedPackages() {
    try {
      const res = await apiRequest<{ seeded: number; message?: string }>(
        '/api/payments/packages/seed-defaults',
        { method: 'POST' },
      );
      onNotify(res.message || `Added ${res.seeded} local agency service packages.`);
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not seed packages.', 'error');
    }
  }

  async function handleDeletePackage(id: number) {
    try {
      await apiRequest(`/api/payments/packages/${id}`, { method: 'DELETE' });
      onNotify('Service package deleted.');
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not delete package.', 'error');
    }
  }

  async function handleSavePaystackSettings(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/payments/paystack/settings', {
        method: 'PATCH',
        body: JSON.stringify(paystackForm),
      });
      setPaystackModalOpen(false);
      onNotify('Paystack gateway settings saved successfully.');
      await loadPayments();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save Paystack settings.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePayWithPaystack() {
    if (!paystackCurrencyModal) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ authorizationUrl: string; reference: string }>(
        '/api/payments/paystack/initialize',
        {
          method: 'POST',
          body: JSON.stringify({
            invoiceId: paystackCurrencyModal.invoiceId,
            currency: paystackCurrencyModal.currency,
          }),
        },
      );
      if (res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not initialize Paystack checkout.', 'error');
      setSaving(false);
    }
  }

  const filteredInvoices = (data?.invoices ?? []).filter((inv) =>
    statusFilter === 'ALL' ? true : inv.status === statusFilter,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Invoices"
        subtitle="Collect client payments directly via Paystack (M-PESA & cards supported in USD & KES)."
        actions={
          <>
            <button
              type="button"
              onClick={() => setPaystackModalOpen(true)}
              className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap ${
                data?.paystack.connected
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-blue-600" />
              <span>{data?.paystack.connected ? 'Paystack Connected' : 'Configure Paystack'}</span>
            </button>

            <SegmentedControl
              ariaLabel="Payments view"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'invoices', label: 'Invoices' },
                { value: 'receivables', label: 'Accounts Receivable' },
                { value: 'transactions', label: 'Transactions' },
                { value: 'packages', label: 'Service Packages' },
                { value: 'expenses', label: 'Expenses' },
                { value: 'payables', label: 'Suppliers & Bills' },
                { value: 'reconciliation', label: 'Bank Reconciliation' },
                { value: 'accounting', label: 'General Ledger' },
                { value: 'statements', label: 'Financial Statements' },
              ]}
            />

            {tab === 'invoices' && canWrite && (
              <button
                type="button"
                onClick={() => setInvoiceModalOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Invoice</span>
              </button>
            )}

            {tab === 'accounting' && canManage && (
              <button type="button" onClick={() => setJournalFormOpen((open) => !open)} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"><Plus className="w-3.5 h-3.5 inline mr-1" />New Journal Entry</button>
            )}
            {tab === 'reconciliation' && canManage && (
              <button type="button" onClick={() => setAccountFormOpen((open) => !open)} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"><Plus className="w-3.5 h-3.5 inline mr-1" />Add Bank Account</button>
            )}
            {tab === 'payables' && canManage && <><button type="button" onClick={()=>setSupplierFormOpen(v=>!v)} className="h-9 px-3 rounded-lg border text-xs">Add Supplier</button><button type="button" onClick={()=>setBillFormOpen(v=>!v)} className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs">New Bill</button></>}
            {tab === 'expenses' && canManage && (
              <button type="button" onClick={() => setExpenseFormOpen(true)} className="h-9 px-3.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"><Plus className="w-3.5 h-3.5 inline mr-1" />Record Expense</button>
            )}
            {tab === 'packages' && canManage && (
              <>
                <button
                  type="button"
                  onClick={handleSeedPackages}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>Seed Retainers</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPkgModalOpen(true)}
                  className="h-9 px-3.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Package</span>
                </button>
              </>
            )}
          </>
        }
      />

      {data && !data.paystack.connected && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-amber-900">
          <div>
            <span className="font-semibold">Paystack Gateway Not Configured:</span> Add your Paystack Public and Secret keys in &ldquo;Configure Paystack&rdquo; to start receiving client card and M-PESA payments directly into your merchant account.
          </div>
          <button
            type="button"
            onClick={() => setPaystackModalOpen(true)}
            className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold self-start sm:self-auto whitespace-nowrap"
          >
            Setup Now
          </button>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiMetricCard
            label="Collected Revenue"
            value={formatCurrencyBreakdown(data.summary.totalCollectedByCurrency)}
            icon={<DollarSign className="w-4 h-4 text-emerald-600" />}
            accentTone="success"
            detail={`Paystack: ${formatCurrencyBreakdown(data.summary.paystackTotalCollectedByCurrency)} · ${data.summary.unclassifiedInvoiceCount} legacy invoices unclassified`}
          />
          <KpiMetricCard
            label="Recurring Retainers (MRR)"
            value={formatCurrencyBreakdown(data.summary.mrrByCurrency)}
            icon={<CreditCard className="w-4 h-4 text-blue-600" />}
            detail="Active recurring plans"
          />
          <KpiMetricCard
            label="Outstanding Balance"
            value={formatCurrencyBreakdown(data.summary.outstandingByCurrency)}
            icon={<FileText className="w-4 h-4 text-amber-600" />}
            detail={`${data.summary.overdueCount} overdue · ${data.summary.draftCount} drafts`}
          />
          <KpiMetricCard
            label="Paystack Transactions"
            value={data.transactions.length}
            icon={<Package className="w-4 h-4 text-slate-400" />}
            detail={`${data.summary.paystackPendingCount} pending · ${data.summary.paystackFailedCount} failed`}
          />
        </div>
      )}

      {loading || !data ? (
        <SkeletonRows rows={5} />
      ) : tab === 'statements' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><h2 className="text-sm font-semibold text-slate-900">Financial Statement Period</h2><p className="text-xs text-slate-500 mt-1">Income Statement covers the selected period. Balance Sheet is as at the ending date.</p></div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="text-[11px] text-slate-600">From<input type="date" value={statementFrom} max={statementTo} onChange={e=>setStatementFrom(e.target.value)} className="block mt-1 h-9 px-2 border rounded text-xs"/></label>
                <label className="text-[11px] text-slate-600">To / As at<input type="date" value={statementTo} min={statementFrom} onChange={e=>setStatementTo(e.target.value)} className="block mt-1 h-9 px-2 border rounded text-xs"/></label>
                <button type="button" onClick={loadFinancialStatements} disabled={statementLoading || !statementFrom || !statementTo || statementFrom>statementTo} className="h-9 px-3 rounded-lg bg-blue-600 text-white text-xs font-semibold disabled:opacity-50">{statementLoading?'Generating…':'Generate reports'}</button>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg p-3">These reports use posted General Ledger journals only. Unposted invoices, payments and expenses are not included. KES and USD are shown separately; no exchange rates are assumed.</p>
          </div>
          {statementLoading ? <div className="bg-white rounded-xl p-10 text-center text-xs text-slate-500">Generating financial statements…</div> : financialStatements ? (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {financialStatements.incomeStatement.map(report=><div key={report.currency} className="bg-white border border-slate-200 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-slate-900">{report.currency} · Income Statement</h3>
                  <p className="text-[11px] text-slate-500 mt-1">{financialStatements.period.from} to {financialStatements.period.to}</p>
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="font-semibold text-slate-700">Revenue</div>
                    {report.revenue.map(row=><div key={row.accountId} className="flex justify-between gap-3"><span>{row.accountCode} · {row.accountName}</span><span className="tabular-nums">{formatCurrency(row.amountCents,report.currency)}</span></div>)}
                    <div className="border-t pt-2 flex justify-between font-semibold"><span>Total revenue</span><span>{formatCurrency(report.totalRevenueCents,report.currency)}</span></div>
                    <div className="font-semibold text-slate-700 pt-2">Expenses</div>
                    {report.expenses.map(row=><div key={row.accountId} className="flex justify-between gap-3"><span>{row.accountCode} · {row.accountName}</span><span className="tabular-nums">{formatCurrency(row.amountCents,report.currency)}</span></div>)}
                    <div className="border-t pt-2 flex justify-between font-semibold"><span>Total expenses</span><span>{formatCurrency(report.totalExpenseCents,report.currency)}</span></div>
                    <div className="border-t-2 border-slate-300 pt-3 flex justify-between text-sm font-bold"><span>{report.netIncomeCents>=0?'Net income':'Net loss'}</span><span>{formatCurrency(Math.abs(report.netIncomeCents),report.currency)}</span></div>
                    {report.revenue.length===0&&report.expenses.length===0&&<p className="text-slate-500 py-3">No revenue or expense journals in this period.</p>}
                  </div>
                </div>)}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {financialStatements.balanceSheet.map(report=><div key={report.currency} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex justify-between gap-3"><h3 className="text-sm font-semibold text-slate-900">{report.currency} · Balance Sheet</h3><span className={report.isBalanced?'text-emerald-700':'text-rose-700'}>{report.isBalanced?'Balanced':'Difference detected'}</span></div>
                  <p className="text-[11px] text-slate-500 mt-1">As at {financialStatements.period.to}</p>
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="font-semibold text-slate-700">Assets</div>
                    {report.assets.map(row=><div key={row.accountId} className="flex justify-between gap-3"><span>{row.accountCode} · {row.accountName}</span><span>{formatCurrency(row.amountCents,report.currency)}</span></div>)}
                    <div className="border-t pt-2 flex justify-between font-semibold"><span>Total assets</span><span>{formatCurrency(report.totalAssetsCents,report.currency)}</span></div>
                    <div className="font-semibold text-slate-700 pt-2">Liabilities</div>
                    {report.liabilities.map(row=><div key={row.accountId} className="flex justify-between gap-3"><span>{row.accountCode} · {row.accountName}</span><span>{formatCurrency(row.amountCents,report.currency)}</span></div>)}
                    <div className="font-semibold text-slate-700 pt-2">Equity</div>
                    {report.equity.map(row=><div key={row.accountId} className="flex justify-between gap-3"><span>{row.accountCode} · {row.accountName}</span><span>{formatCurrency(row.amountCents,report.currency)}</span></div>)}
                    <div className="flex justify-between"><span>Current earnings (unclosed)</span><span>{formatCurrency(report.currentEarningsCents,report.currency)}</span></div>
                    <div className="border-t-2 border-slate-300 pt-3 flex justify-between font-bold"><span>Liabilities + equity</span><span>{formatCurrency(report.totalLiabilitiesAndEquityCents,report.currency)}</span></div>
                    {!report.isBalanced&&<p className="text-rose-700 bg-rose-50 rounded p-2">Unbalanced by {formatCurrency(Math.abs(report.differenceCents),report.currency)}. Review journal completeness and account classifications.</p>}
                    {report.assets.length===0&&report.liabilities.length===0&&report.equity.length===0&&report.currentEarningsCents===0&&<p className="text-slate-500 py-3">No posted balance sheet activity as at this date.</p>}
                  </div>
                </div>)}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {financialStatements.cashFlowStatement.map(report=><div key={report.currency} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="flex justify-between gap-3"><h3 className="text-sm font-semibold text-slate-900">{report.currency} · Cash Flow Statement</h3><span className={report.isReconciled?'text-emerald-700':'text-rose-700'}>{report.isReconciled?'Reconciled':'Check cash balance'}</span></div>
                  <p className="text-[11px] text-slate-500 mt-1">For {financialStatements.period.from} to {financialStatements.period.to} · Direct cash movements from posted journals</p>
                  <div className="mt-4 space-y-3 text-xs">
                    {([{title:'Operating activities',rows:report.operating,total:report.operatingNetCents},{title:'Investing activities',rows:report.investing,total:report.investingNetCents},{title:'Financing activities',rows:report.financing,total:report.financingNetCents},{title:'Unclassified movements',rows:report.unclassified,total:report.unclassifiedNetCents}] as const).map(section=><div key={section.title}><div className="font-semibold text-slate-700">{section.title}</div>{section.rows.map(row=><div key={row.accountCode+row.accountName} className="flex justify-between gap-3 py-1"><span>{row.accountCode} · {row.accountName}</span><span>{formatCurrency(row.amountCents,report.currency)}</span></div>)}<div className="border-t pt-1 flex justify-between font-medium"><span>Net {section.title.toLowerCase()}</span><span>{formatCurrency(section.total,report.currency)}</span></div></div>)}
                    <div className="border-t-2 border-slate-300 pt-3 space-y-2"><div className="flex justify-between"><span>Opening cash and bank</span><span>{formatCurrency(report.openingCashCents,report.currency)}</span></div><div className="flex justify-between"><span>Net change in cash</span><span>{formatCurrency(report.netChangeCents,report.currency)}</span></div><div className="flex justify-between font-bold"><span>Closing cash and bank</span><span>{formatCurrency(report.closingCashCents,report.currency)}</span></div></div>
                    {!report.isReconciled&&<p className="text-rose-700 bg-rose-50 rounded p-2">Calculated closing cash differs from the cash and bank ledger balance ({formatCurrency(report.ledgerCashBalanceCents,report.currency)}). Review journal entries.</p>}
                    {report.unclassified.length>0&&<p className="text-amber-800 bg-amber-50 rounded p-2">Some cash movements need account classification. Review the unclassified section before relying on this report.</p>}
                  </div>
                </div>)}
              </div>
            </>
          ) : <div className="bg-white rounded-xl p-8 text-center text-xs text-slate-500">Choose a period and generate the reports.</div>}
        </section>
      ) : tab === 'accounting' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div><h2 className="text-sm font-semibold text-slate-900">Accounting Periods</h2><p className="text-xs text-slate-500 mt-1">Close completed months to prevent new journal entries being backdated into them. Only owners and administrators can close or reopen periods.</p></div>
            {(['OWNER','AGENCY_OWNER','ADMIN','AGENCY_ADMIN'].includes(activeRole)) && <form onSubmit={closeAccountingPeriod} className="grid grid-cols-1 sm:grid-cols-[180px_1fr_auto] gap-2 items-end">
              <label className="text-[11px] text-slate-600">Month to close<input required type="month" value={periodStart.slice(0,7)} onChange={e=>setPeriodStart(e.target.value+'-01')} className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
              <label className="text-[11px] text-slate-600">Reason<input required minLength={5} maxLength={240} value={periodReason} onChange={e=>setPeriodReason(e.target.value)} placeholder="e.g. Month-end review completed" className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
              <button disabled={periodSaving} className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-50">{periodSaving?'Saving…':'Close month'}</button>
            </form>}
            <div className="space-y-2">
              {accountingPeriods.length===0 ? <p className="text-xs text-slate-500">No months have been formally closed yet.</p> : accountingPeriods.map(period=><div key={period.id} className="flex flex-wrap items-center justify-between gap-2 border rounded-lg p-3">
                <div><div className="text-xs font-semibold text-slate-900">{new Date(period.periodStart).toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})}</div><div className="text-[10px] text-slate-500">{period.status==='CLOSED'?'Closed':'Open'}{period.closedAt?' · closed '+formatDate(period.closedAt):''}</div></div>
                {period.status==='CLOSED' && (['OWNER','AGENCY_OWNER','ADMIN','AGENCY_ADMIN'].includes(activeRole)) && <button type="button" disabled={periodSaving} onClick={()=>reopenAccountingPeriod(period.id)} className="text-xs font-medium text-amber-700 disabled:opacity-50">Reopen month</button>}
              </div>)}
            </div>
            {accountingPeriodEvents.length>0 && <details className="border-t pt-3"><summary className="cursor-pointer text-xs font-semibold text-slate-700">Period audit history ({accountingPeriodEvents.length})</summary><div className="mt-2 space-y-2">{accountingPeriodEvents.slice(0,20).map(row=><div key={row.event.id} className="text-[11px] text-slate-600"><span className="font-semibold">{row.event.action}</span> · {formatDate(row.event.createdAt)} · {row.performerName||'Former user'} · {row.event.reason}</div>)}</div></details>}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-sm font-semibold text-slate-900">Trial Balance</h2><p className="text-xs text-slate-500 mt-1">Posted journal entries only. Each currency is balanced separately.</p></div>
              <button type="button" onClick={loadAccounting} className="text-xs text-blue-700">Refresh</button>
            </div>
            {accountingLoading ? <div className="py-8 text-center text-xs text-slate-500">Loading accounting records…</div> : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  {trialBalance.currencies.map(row=><div key={row.currency} className="rounded-lg border border-slate-100 p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold">{row.currency} trial balance</span><span className={row.isBalanced?'text-emerald-700':'text-rose-700'}>{row.isBalanced?'Balanced':'Out of balance'}</span></div><div className="grid grid-cols-2 gap-3 mt-2 text-xs"><div><div className="text-[10px] text-slate-500">Debit balances</div><div className="font-semibold tabular-nums">{formatCurrency(row.totalDebitCents,row.currency)}</div></div><div><div className="text-[10px] text-slate-500">Credit balances</div><div className="font-semibold tabular-nums">{formatCurrency(row.totalCreditCents,row.currency)}</div></div></div></div>)}
                </div>
                <div className="overflow-x-auto mt-4"><table className="w-full text-left"><thead><tr className="bg-slate-50 text-[11px] text-slate-600"><th className="p-3">Code</th><th className="p-3">Account</th><th className="p-3">Type</th><th className="p-3">Currency</th><th className="p-3 text-right">Debit balance</th><th className="p-3 text-right">Credit balance</th></tr></thead><tbody className="divide-y divide-slate-100 text-xs">{trialBalance.rows.map(row=><tr key={row.accountId+row.currency}><td className="p-3 font-mono">{row.accountCode}</td><td className="p-3 font-medium text-slate-900">{row.accountName}</td><td className="p-3">{row.accountType}</td><td className="p-3">{row.currency}</td><td className="p-3 text-right tabular-nums">{row.debitBalanceCents?formatCurrency(row.debitBalanceCents,row.currency):'—'}</td><td className="p-3 text-right tabular-nums">{row.creditBalanceCents?formatCurrency(row.creditBalanceCents,row.currency):'—'}</td></tr>)}</tbody></table></div>
                {trialBalance.rows.length===0&&<p className="text-xs text-slate-500 text-center py-6">No journal entries yet. Your chart of accounts is ready; post your first balanced entry to start the ledger.</p>}
              </>
            )}
          </div>
          {journalFormOpen && canManage && (
            <form onSubmit={saveJournalEntry} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div><h3 className="text-sm font-semibold text-slate-900">New Manual Journal Entry</h3><p className="text-xs text-slate-500 mt-1">Enter equal debit and credit totals. All lines in one entry use the same currency.</p></div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="text-[11px] text-slate-600">Date<input required type="date" value={journalDate} onChange={e=>setJournalDate(e.target.value)} className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
                <label className="text-[11px] text-slate-600">Currency<select value={journalCurrency} onChange={e=>setJournalCurrency(e.target.value as 'KES'|'USD')} className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"><option value="KES">KES</option><option value="USD">USD</option></select></label>
                <label className="text-[11px] text-slate-600">Reference (optional)<input value={journalReference} onChange={e=>setJournalReference(e.target.value)} maxLength={120} className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
              </div>
              <label className="block text-[11px] text-slate-600">Description<input required minLength={3} maxLength={240} value={journalDescription} onChange={e=>setJournalDescription(e.target.value)} placeholder="e.g. Record owner capital introduced" className="block mt-1 w-full h-9 px-3 border rounded text-xs text-slate-900"/></label>
              <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="text-[10px] text-slate-500"><th className="py-2 pr-2">Account</th><th className="py-2 px-2">Line note</th><th className="py-2 px-2">Debit ({journalCurrency})</th><th className="py-2 pl-2">Credit ({journalCurrency})</th></tr></thead><tbody className="divide-y">{journalLines.map((line,index)=><tr key={index}><td className="py-2 pr-2 min-w-[190px]"><select required value={line.accountId} onChange={e=>setJournalLines(current=>current.map((row,i)=>i===index?{...row,accountId:e.target.value}:row))} className="h-9 w-full px-2 border rounded text-[11px]"><option value="">Select account…</option>{chartAccounts.filter(a=>a.isActive).map(a=><option key={a.id} value={a.id}>{a.code} · {a.name}</option>)}</select></td><td className="py-2 px-2 min-w-[130px]"><input value={line.description} onChange={e=>setJournalLines(current=>current.map((row,i)=>i===index?{...row,description:e.target.value}:row))} className="h-9 w-full px-2 border rounded text-[11px]" placeholder="Optional"/></td><td className="py-2 px-2 min-w-[110px]"><input type="number" min="0" step="0.01" value={line.debit} onChange={e=>setJournalLines(current=>current.map((row,i)=>i===index?{...row,debit:e.target.value,credit:e.target.value?'':row.credit}:row))} className="h-9 w-full px-2 border rounded text-[11px]"/></td><td className="py-2 pl-2 min-w-[110px]"><input type="number" min="0" step="0.01" value={line.credit} onChange={e=>setJournalLines(current=>current.map((row,i)=>i===index?{...row,credit:e.target.value,debit:e.target.value?'':row.debit}:row))} className="h-9 w-full px-2 border rounded text-[11px]"/></td></tr>)}</tbody></table></div>
              <div className="flex flex-wrap justify-between gap-2"><button type="button" disabled={journalLines.length>=10} onClick={()=>setJournalLines(current=>[...current,{accountId:'',description:'',debit:'',credit:''}])} className="h-8 px-3 border rounded text-xs disabled:opacity-40">Add line</button><div className="flex gap-2"><button type="button" onClick={()=>setJournalFormOpen(false)} className="h-8 px-3 border rounded text-xs">Cancel</button><button type="submit" disabled={journalSaving} className="h-8 px-4 rounded bg-blue-600 text-white text-xs font-semibold disabled:opacity-50">{journalSaving?'Posting…':'Post Journal'}</button></div></div>
            </form>
          )}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b"><h3 className="text-sm font-semibold text-slate-900">Recent Journal Entries</h3><p className="text-xs text-slate-500 mt-1">Posted entries are permanent. Corrections should be made with a new reversing entry.</p></div>
            {journalEntries.length===0?<p className="p-8 text-center text-xs text-slate-500">No posted journal entries yet.</p>:<div className="divide-y divide-slate-100">{journalEntries.map(entry=><details key={entry.id} className="p-3"><summary className="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs"><span><strong className="text-slate-900">{entry.entryNumber}</strong> · {formatDate(entry.entryDate)} · {entry.description}</span><span className="font-semibold">{entry.currency} · {formatCurrency(entry.lines.reduce((sum,line)=>sum+line.debitCents,0),entry.currency)}</span></summary><div className="mt-3 overflow-x-auto"><table className="w-full text-left text-[11px]"><thead><tr className="text-slate-500"><th className="py-1">Account</th><th className="py-1 text-right">Debit</th><th className="py-1 text-right">Credit</th></tr></thead><tbody>{entry.lines.map(line=><tr key={line.id} className="border-t"><td className="py-2">{line.account.code} · {line.account.name}</td><td className="py-2 text-right">{line.debitCents?formatCurrency(line.debitCents,entry.currency):'—'}</td><td className="py-2 text-right">{line.creditCents?formatCurrency(line.creditCents,entry.currency):'—'}</td></tr>)}</tbody></table></div>
              {entry.reversalOfId&&<p className="mt-3 text-[11px] text-amber-700">This entry reverses journal #{entry.reversalOfId}.</p>}
              {!entry.reversalOfId&&journalEntries.some(candidate=>candidate.reversalOfId===entry.id)&&<p className="mt-3 text-[11px] text-amber-700">This entry has been reversed.</p>}
              {canManage&&!entry.sourceType&&!entry.reversalOfId&&!journalEntries.some(candidate=>candidate.reversalOfId===entry.id)&&<div className="mt-3"><button type="button" onClick={()=>{setReversalEntryId(entry.id);setReversalDate(new Date().toISOString().slice(0,10));setReversalReason('');}} className="text-[11px] font-semibold text-rose-700 hover:underline">Reverse this entry</button>
                {reversalEntryId===entry.id&&<form onSubmit={submitJournalReversal} className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg bg-rose-50 p-3">
                  <label className="text-[11px] text-slate-600">Reversal date<input required type="date" value={reversalDate} onChange={e=>setReversalDate(e.target.value)} className="block mt-1 w-full h-8 px-2 border rounded text-xs text-slate-900"/></label>
                  <label className="text-[11px] text-slate-600 sm:col-span-2">Reason<input required minLength={3} maxLength={240} value={reversalReason} onChange={e=>setReversalReason(e.target.value)} placeholder="Explain why this entry must be reversed" className="block mt-1 w-full h-8 px-2 border rounded text-xs text-slate-900"/></label>
                  <div className="sm:col-span-3 flex justify-end gap-2"><button type="button" onClick={()=>setReversalEntryId(null)} className="px-3 py-1.5 rounded border text-xs">Cancel</button><button type="submit" disabled={reversalSaving} className="px-3 py-1.5 rounded bg-rose-700 text-white text-xs disabled:opacity-50">{reversalSaving?'Posting…':'Confirm reversal'}</button></div>
                </form>}
              </div>}
            </details>)}</div>}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4"><h3 className="text-sm font-semibold text-slate-900">Chart of Accounts</h3><p className="text-xs text-slate-500 mt-1">Standard accounts are protected. Add workspace-specific accounts when needed; deactivation preserves all existing journal history.</p>
            {canManage && <form onSubmit={saveCustomAccount} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mt-3 p-3 rounded-lg bg-slate-50">
              <label className="text-[11px] text-slate-600">Code<input required minLength={3} maxLength={12} pattern="[A-Za-z0-9-]+" value={customAccountForm.code} onChange={e=>setCustomAccountForm(prev=>({...prev,code:e.target.value}))} placeholder="e.g. 1150" className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
              <label className="text-[11px] text-slate-600">Account name<input required minLength={2} maxLength={100} value={customAccountForm.name} onChange={e=>setCustomAccountForm(prev=>({...prev,name:e.target.value}))} placeholder="e.g. Prepaid Expenses" className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"/></label>
              <label className="text-[11px] text-slate-600">Account type<select value={customAccountForm.accountType} onChange={e=>setCustomAccountForm(prev=>({...prev,accountType:e.target.value as typeof prev.accountType}))} className="block mt-1 w-full h-9 px-2 border rounded text-xs text-slate-900"><option value="ASSET">Asset</option><option value="LIABILITY">Liability</option><option value="EQUITY">Equity</option><option value="REVENUE">Revenue</option><option value="EXPENSE">Expense</option></select></label>
              <div className="flex items-end"><button type="submit" disabled={customAccountSaving} className="h-9 w-full rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-50">{customAccountSaving?'Saving…':'Add account'}</button></div>
            </form>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">{chartAccounts.map(account=><div key={account.id} className="rounded border border-slate-100 p-2 flex items-start justify-between gap-2"><div><div className="text-xs font-semibold">{account.code} · {account.name}</div><div className="text-[10px] text-slate-500">{account.accountType} · Normal {account.normalBalance.toLowerCase()} · {account.isActive?'Active':'Inactive'}</div></div>{canManage&&!account.isSystem&&<button type="button" onClick={()=>setCustomAccountActive(account,!account.isActive)} className="text-[10px] text-indigo-700 hover:underline">{account.isActive?'Deactivate':'Reactivate'}</button>}</div>)}</div></div>
        </section>
      ) : tab === 'invoices' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Client Invoices</h2>
            <select
              aria-label="Filter invoices by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SENT">Sent / Awaiting Payment</option><option value="PARTIALLY_PAID">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="VOID">Void</option>
            </select>
          </div>

          {filteredInvoices.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No invoices match this filter yet. Click &ldquo;New Invoice&rdquo; to bill a client.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Invoice</th>
                    <th className="py-2.5 px-4">Client / Contact</th>
                    <th className="py-2.5 px-4">Billing</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Due / Paid</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{inv.invoiceNumber}</div>
                        <div className="text-[11px] text-slate-500">{inv.title}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        <div>{inv.businessName || '—'}</div>
                        {inv.contactName && (
                          <div className="text-[11px] text-slate-500">{inv.contactName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {inv.isRecurring ? 'Recurring Monthly' : 'One-Time'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(inv.amountCents, inv.currency ?? 'USD')}{!inv.currency && <span className="block text-[10px] text-amber-700">Currency not classified</span>}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            inv.status === 'PAID'
                              ? 'text-emerald-700'
                              : inv.status === 'OVERDUE'
                                ? 'text-red-700'
                                : inv.status === 'VOID'
                                  ? 'text-slate-400'
                                  : 'text-amber-700'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        {inv.paidAt ? `Paid ${formatDate(inv.paidAt)}` : formatDate(inv.dueAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {inv.status !== 'PAID' && inv.status !== 'VOID' && (
                            <button
                              type="button"
                              disabled={!inv.currency}
                              title={!inv.currency ? 'This legacy invoice needs a currency classification before online payment.' : 'Pay this invoice'}
                              onClick={() =>
                                setPaystackCurrencyModal({
                                  invoiceId: inv.id,
                                  title: `${inv.invoiceNumber} - ${inv.title}`,
                                  amountCents: inv.amountCents,
                                  currency: inv.currency!,
                                })
                              }
                              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Pay via Paystack
                            </button>
                          )}
                          {canManage && (inv.status !== 'DRAFT' && inv.status !== 'VOID') && (inv.postedJournalEntryNumber ? <span className="text-[10px] text-emerald-700 font-semibold px-1">Posted · {inv.postedJournalEntryNumber}</span> : <button type="button" onClick={() => postInvoiceToLedger(inv.id)} className="px-2 py-1 rounded border border-indigo-200 text-indigo-700 hover:bg-indigo-50 text-[11px] font-medium">Post to ledger</button>)}
                          <button
                            type="button"
                            onClick={() => setPrintInvoice(inv)}
                            title="Preview / Print Invoice"
                            className="px-2 py-1 rounded border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px]"
                          >
                            View
                          </button>
                          {canManage && inv.postedJournalEntryNumber && ['SENT', 'OVERDUE', 'PARTIALLY_PAID'].includes(inv.status) && (
                            <button
                              type="button"
                              onClick={() => {
                                setReceiptInvoice(inv);
                                setReceiptForm({ amount: '', reference: '', method: 'MOBILE_MONEY', receivedAt: new Date().toISOString().slice(0, 10), notes: '' });
                              }}
                              className="px-2 py-1 rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-[11px] font-medium"
                            >
                              Record Receipt
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDeleteInvoice(inv.id)}
                              aria-label={`Delete invoice ${inv.invoiceNumber}`}
                              className="p-1 rounded border border-red-200 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      ) : tab === 'receivables' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Accounts Receivable Ageing</h2><p className="text-xs text-slate-500 mt-1">Posted invoices less verified receipts and posted credit notes in the same currency. No exchange-rate conversion is applied.</p></div><button type="button" onClick={loadReceivables} className="text-xs text-blue-700">Refresh</button></div>
            {receivablesLoading?<div className="py-8 text-center text-xs text-slate-500">Calculating receivables…</div>:receivables?<>
              <p className="text-[10px] text-slate-500 mt-3">As at {formatDate(receivables.asOf)} · Posted invoices only</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                {(['KES','USD'] as const).map(currency=>{const v=receivables.summary[currency];return <div key={currency} className="border rounded-xl p-3"><div className="text-xs font-semibold text-slate-600">{currency} Outstanding Receivables</div><div className="text-xl font-bold mt-1">{formatCurrency(v.totalCents,currency)}</div><div className="text-[10px] text-slate-500">{v.invoiceCount} open posted invoices</div></div>;})}
              </div>
              <div className="bg-white border rounded-xl p-3 mt-3">
                <div className="text-xs font-semibold text-slate-700">Accounts Receivable · General Ledger control</div>
                <p className="text-[10px] text-slate-500 mt-1">Posted invoices less posted receipts and credit notes, plus posted refunds, compared with account 1100. KES and USD are kept separate.</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                  {(['KES','USD'] as const).map(currency=>{const v=receivables.control[currency];return <div key={currency} className="border rounded-lg p-3"><div className="text-xs font-semibold">{currency} · AR control check</div><div className="grid grid-cols-3 gap-2 mt-2 text-[10px]"><div><div className="text-slate-500">Subledger</div><div className="font-semibold tabular-nums">{formatCurrency(v.subledgerCents,currency)}</div></div><div><div className="text-slate-500">General ledger</div><div className="font-semibold tabular-nums">{formatCurrency(v.ledgerCents,currency)}</div></div><div><div className="text-slate-500">Difference</div><div className={v.differenceCents===0?'font-semibold text-emerald-700 tabular-nums':'font-semibold text-rose-700 tabular-nums'}>{formatCurrency(v.differenceCents,currency)}</div></div></div></div>;})}
                </div>
                {(receivables.control.unpostedInvoiceCount+receivables.control.unpostedReceiptCount+receivables.control.unpostedCreditNoteCount+receivables.control.unpostedRefundCount+receivables.control.currencyMismatchCount+receivables.control.invalidSourceCount)>0&&<p className="mt-3 rounded bg-amber-50 p-3 text-[10px] text-amber-900">Control exceptions: {receivables.control.unpostedInvoiceCount} unposted invoice(s), {receivables.control.unpostedReceiptCount} unposted receipt(s), {receivables.control.unpostedCreditNoteCount} unposted credit note(s), {receivables.control.unpostedRefundCount} unposted refund(s), {receivables.control.currencyMismatchCount} currency mismatch(es), {receivables.control.invalidSourceCount} invalid source record(s).</p>}
                <p className="text-[10px] text-slate-500 mt-2">A difference can include manual AR journals or other adjustments. Investigate all differences and exceptions before relying on the control balance.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 mt-3">
                {(['KES','USD'] as const).flatMap(currency=>{const v=receivables.summary[currency];return [{key:currency+' current',label:currency+' Current',amount:v.currentCents,currency},{key:currency+' 1-30',label:currency+' 1–30 days',amount:v.days1to30Cents,currency},{key:currency+' 31-60',label:currency+' 31–60 days',amount:v.days31to60Cents,currency},{key:currency+' 61-90',label:currency+' 61–90 days',amount:v.days61to90Cents,currency},{key:currency+' 90+',label:currency+' 90+ days',amount:v.over90Cents,currency}].map(item=><div key={item.key} className="bg-white border rounded-lg p-2"><div className="text-[10px] text-slate-500">{item.label}</div><div className="text-xs font-semibold mt-1 tabular-nums">{formatCurrency(item.amount,item.currency)}</div></div>;})}
              </div>
              {(receivables.unpostedCount>0||receivables.unclassifiedCurrencyCount>0||receivables.paymentCurrencyMismatchCount>0)&&<div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-[11px] text-amber-900 space-y-1">
                {receivables.unpostedCount>0&&<p>{receivables.unpostedCount} issued invoice(s) have outstanding balances but are not posted to the General Ledger; they are excluded from the ledger-based total.</p>}
                {receivables.unclassifiedCurrencyCount>0&&<p>{receivables.unclassifiedCurrencyCount} outstanding invoice(s) have no verified currency classification.</p>}
                {receivables.paymentCurrencyMismatchCount>0&&<p>{receivables.paymentCurrencyMismatchCount} invoice(s) have successful payment records with a currency mismatch. Those payments are not applied to the invoice balance.</p>}
                {receivables.unpostedSuccessfulPaymentCount>0&&<p>{receivables.unpostedSuccessfulPaymentCount} successful payment record(s) do not have a matching ledger journal. They are excluded from the ageing calculation until reconciled.</p>}
              </div>}
              <div className="bg-white border rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b"><h3 className="text-sm font-semibold">Open invoice balances</h3></div>
                {receivables.receivables.filter(r=>r.outstandingCents>0).length===0?<p className="p-8 text-center text-xs text-slate-500">No outstanding receivables were found.</p>:<div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="bg-slate-50 text-[11px] text-slate-600"><th className="p-3">Invoice</th><th className="p-3">Customer</th><th className="p-3">Due date</th><th className="p-3">Age</th><th className="p-3">Outstanding</th><th className="p-3">Ledger</th><th className="p-3">Statement</th></tr></thead><tbody className="divide-y text-xs">{receivables.receivables.filter(r=>r.outstandingCents>0).map(r=><tr key={r.invoiceId}><td className="p-3"><div className="font-medium">{r.invoiceNumber}</div><div className="text-[10px] text-slate-500">{r.title}</div></td><td className="p-3">{r.customerName}</td><td className="p-3">{r.dueAt?formatDate(r.dueAt):'Not set'}</td><td className="p-3">{r.daysOverdue===null?'No due date':r.daysOverdue===0?'Current':r.daysOverdue+' days overdue'}</td><td className="p-3 font-semibold tabular-nums">{r.currency?formatCurrency(r.outstandingCents,r.currency):'Unclassified currency'}</td><td className="p-3">{r.postedJournalEntryNumber?<span className="text-emerald-700">{r.postedJournalEntryNumber}</span>:<span className="text-amber-700">Not posted</span>}</td><td className="p-3"><div className="flex flex-col gap-1">{(r.businessId||r.contactId)&&<button type="button" onClick={()=>loadCustomerStatement(r)} className="text-blue-700 hover:underline text-left">View statement</button>}{canManage&&r.postedJournalEntryNumber&&r.currency&&<button type="button" onClick={()=>{setCreditNoteInvoice(r);setCreditNoteForm({number:'',reason:'',amount:'',date:new Date().toISOString().slice(0,10)});}} className="text-amber-700 hover:underline text-left">Issue credit note</button>}</div></td></tr>)}</tbody></table></div>}
              {creditNoteInvoice&&<div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"><form onSubmit={submitCreditNote} className="w-full max-w-md rounded-xl bg-white shadow-xl p-5 space-y-3"><div><h3 className="font-semibold text-sm">Issue customer credit note</h3><p className="text-xs text-slate-500 mt-1">Invoice {creditNoteInvoice.invoiceNumber} · Original invoice remains unchanged · {creditNoteInvoice.currency}</p></div><input required minLength={2} maxLength={80} value={creditNoteForm.number} onChange={e=>setCreditNoteForm(v=>({...v,number:e.target.value}))} placeholder="Credit note number" className="w-full rounded-lg border p-2 text-sm"/><textarea required minLength={5} maxLength={240} value={creditNoteForm.reason} onChange={e=>setCreditNoteForm(v=>({...v,reason:e.target.value}))} placeholder="Reason for credit" className="w-full rounded-lg border p-2 text-sm"/><input required type="number" min="0.01" step="0.01" value={creditNoteForm.amount} onChange={e=>setCreditNoteForm(v=>({...v,amount:e.target.value}))} placeholder="Amount" className="w-full rounded-lg border p-2 text-sm"/><input required type="date" value={creditNoteForm.date} onChange={e=>setCreditNoteForm(v=>({...v,date:e.target.value}))} className="w-full rounded-lg border p-2 text-sm"/><div className="flex justify-end gap-2"><button type="button" onClick={()=>setCreditNoteInvoice(null)} disabled={creditNoteSaving} className="px-3 py-2 text-xs border rounded-lg">Cancel</button><button type="submit" disabled={creditNoteSaving} className="px-3 py-2 text-xs rounded-lg bg-slate-900 text-white">{creditNoteSaving?'Posting…':'Post credit note'}</button></div></form></div>}
              {refundCreditNote&&<div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4"><form onSubmit={submitCustomerRefund} className="w-full max-w-md rounded-xl bg-white shadow-xl p-5 space-y-3"><div><h3 className="font-semibold text-sm">Record customer refund</h3><p className="text-xs text-slate-500 mt-1">Credit note {refundCreditNote.reference}. This records money actually returned; it does not initiate a Paystack refund.</p></div><input required minLength={2} maxLength={80} value={refundForm.number} onChange={e=>setRefundForm(v=>({...v,number:e.target.value}))} placeholder="Refund number" className="w-full rounded-lg border p-2 text-sm"/><textarea required minLength={5} maxLength={240} value={refundForm.reason} onChange={e=>setRefundForm(v=>({...v,reason:e.target.value}))} placeholder="Refund reason" className="w-full rounded-lg border p-2 text-sm"/><input required type="number" min="0.01" step="0.01" value={refundForm.amount} onChange={e=>setRefundForm(v=>({...v,amount:e.target.value}))} placeholder="Amount" className="w-full rounded-lg border p-2 text-sm"/><select value={refundForm.method} onChange={e=>setRefundForm(v=>({...v,method:e.target.value as typeof v.method}))} className="w-full rounded-lg border p-2 text-sm"><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CARD">Card / payment provider</option><option value="MOBILE_MONEY">Mobile money</option></select><input maxLength={120} value={refundForm.reference} onChange={e=>setRefundForm(v=>({...v,reference:e.target.value}))} placeholder="Bank / provider reference (optional)" className="w-full rounded-lg border p-2 text-sm"/><input required type="date" value={refundForm.date} onChange={e=>setRefundForm(v=>({...v,date:e.target.value}))} className="w-full rounded-lg border p-2 text-sm"/><div className="flex justify-end gap-2"><button type="button" onClick={()=>setRefundCreditNote(null)} disabled={refundSaving} className="px-3 py-2 text-xs border rounded-lg">Cancel</button><button type="submit" disabled={refundSaving} className="px-3 py-2 text-xs rounded-lg bg-slate-900 text-white">{refundSaving?'Posting…':'Record refund'}</button></div></form></div>}
              {customerStatementLoading&&<p className="py-3 text-xs text-slate-500">Loading customer statement…</p>}
              {customerStatement&&<div className="border border-slate-200 rounded-xl overflow-hidden"><div className="p-4 flex flex-wrap items-center justify-between gap-2 border-b"><div><h3 className="text-sm font-semibold">{customerStatement.customerName} · Account statement</h3><p className="text-[10px] text-slate-500">Generated {formatDate(customerStatement.generatedAt)} · Posted invoices, verified receipts and credit notes</p></div><div className="flex gap-3"><button type="button" onClick={()=>window.print()} className="text-xs text-blue-700 inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5"/>Print</button><button type="button" onClick={()=>setCustomerStatement(null)} className="text-xs text-slate-500">Close</button></div></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3">{(['KES','USD'] as const).map(currency=>{const v=customerStatement.totals[currency];return <div key={currency} className="border rounded-lg p-3 text-xs"><div className="font-semibold">{currency}</div><div>Invoiced: {formatCurrency(v.invoicedCents,currency)}</div><div>Received: {formatCurrency(v.receivedCents,currency)}</div><div>Credited: {formatCurrency(v.creditedCents??0,currency)}</div><div className="font-semibold mt-1">Balance: {formatCurrency(v.balanceCents,currency)}</div></div>})}</div>
                <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-50"><tr><th className="p-2">Date</th><th className="p-2">Type</th><th className="p-2">Reference</th><th className="p-2">Description</th><th className="p-2">Currency</th><th className="p-2">Debit</th><th className="p-2">Credit</th><th className="p-2">Balance</th><th className="p-2">Journal</th></tr></thead><tbody className="divide-y">{customerStatement.lines.map((line,index)=><tr key={line.type+line.reference+index}><td className="p-2 whitespace-nowrap">{formatDate(line.date)}</td><td className="p-2">{line.type==='INVOICE'?'Invoice':line.type==='CREDIT_NOTE'?'Credit note':line.type==='REFUND'?'Refund':'Receipt'}</td><td className="p-2">{line.reference}</td><td className="p-2">{line.description}{line.type==='REFUND'&&line.currency&&<span className="block text-emerald-700">Refunded: {formatCurrency(line.refundCents??0,line.currency)}</span>}</td><td className="p-2">{line.currency??'Unclassified'}</td><td className="p-2">{line.type==='REFUND'?'—':line.currency?formatCurrency(line.debitCents,line.currency):'—'}</td><td className="p-2">{line.type==='REFUND'?'—':line.currency?formatCurrency(line.creditCents,line.currency):'—'}</td><td className="p-2">{line.currency&&line.balanceCents!==null?formatCurrency(line.balanceCents,line.currency):'—'}</td><td className="p-2">{line.journalEntryNumber??'—'}{line.type==='CREDIT_NOTE'&&canManage&&<button type="button" onClick={()=>{setRefundCreditNote(line);setRefundForm({number:'',reason:'',amount:'',method:'BANK_TRANSFER',reference:'',date:new Date().toISOString().slice(0,10)});}} className="block mt-1 text-emerald-700 hover:underline">Record refund</button>}</td></tr>)}</tbody></table></div>
                {(customerStatement.excludedUnpostedPayments>0||customerStatement.excludedCurrencyMismatches>0||customerStatement.unclassifiedInvoices>0)&&<div className="p-3 bg-amber-50 text-[11px] text-amber-900 space-y-1">{customerStatement.excludedUnpostedPayments>0&&<p>{customerStatement.excludedUnpostedPayments} successful receipt(s) lack a matching ledger journal and were excluded.</p>}{customerStatement.excludedCurrencyMismatches>0&&<p>{customerStatement.excludedCurrencyMismatches} receipt(s) have a currency mismatch and were excluded.</p>}{customerStatement.unclassifiedInvoices>0&&<p>{customerStatement.unclassifiedInvoices} posted invoice(s) have no verified currency and cannot be included in a currency balance.</p>}</div>}
              </div>}
              </div>
            </>:<p className="py-8 text-center text-xs text-slate-500">Receivables report has not loaded.</p>}
          </div>
        </section>
      ) : tab === 'expenses' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div><h2 className="text-sm font-semibold text-slate-900">Expense Ledger</h2><p className="text-xs text-slate-500 mt-1">USD and KES are kept separate; no exchange-rate conversion is applied.</p></div>
            <button type="button" onClick={loadExpenses} className="text-xs text-blue-700">Refresh</button>
          </div>
          {expenseFormOpen && canManage && (
            <form onSubmit={saveExpense} className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input required minLength={2} maxLength={180} placeholder="Expense description" value={expenseForm.description} onChange={e=>setExpenseForm({...expenseForm,description:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <select value={expenseForm.category} onChange={e=>setExpenseForm({...expenseForm,category:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs">{['ADVERTISING','SOFTWARE','PAYROLL','CONTRACTORS','TRAVEL','OFFICE','EQUIPMENT','TAXES','FEES','OTHER'].map(v=><option key={v}>{v}</option>)}</select>
              <input required type="number" min="0.01" step="0.01" placeholder="Amount" value={expenseForm.amount} onChange={e=>setExpenseForm({...expenseForm,amount:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <select value={expenseForm.currency} onChange={e=>setExpenseForm({...expenseForm,currency:e.target.value as 'USD'|'KES'})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs"><option value="KES">KES</option><option value="USD">USD</option></select>
              <input required type="date" value={expenseForm.expenseDate} onChange={e=>setExpenseForm({...expenseForm,expenseDate:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <select value={expenseForm.paymentMethod} onChange={e=>setExpenseForm({...expenseForm,paymentMethod:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs">{['CASH','CARD','BANK_TRANSFER','MOBILE_MONEY','OTHER'].map(v=><option key={v} value={v}>{v.replace('_',' ')}</option>)}</select>
              <input placeholder="Vendor (optional)" value={expenseForm.vendor} onChange={e=>setExpenseForm({...expenseForm,vendor:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <input placeholder="Reference (optional)" value={expenseForm.reference} onChange={e=>setExpenseForm({...expenseForm,reference:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <input placeholder="Notes (optional)" value={expenseForm.notes} onChange={e=>setExpenseForm({...expenseForm,notes:e.target.value})} className="h-9 px-3 rounded-lg border border-slate-300 text-xs" />
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2"><button type="button" onClick={()=>setExpenseFormOpen(false)} className="h-9 px-3 rounded-lg border border-slate-300 text-xs">Cancel</button><button disabled={expenseSaving} type="submit" className="h-9 px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold">{expenseSaving?'Saving…':'Save Expense'}</button></div>
            </form>
          )}
          {expensesLoading ? <div className="p-8 text-center text-xs text-slate-500">Loading expenses…</div> : expenses.length===0 ? <div className="p-10 text-center text-xs text-slate-500">No expenses recorded yet.</div> : (
            <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="bg-slate-50 text-[11px] text-slate-600"><th className="p-3">Date</th><th className="p-3">Description</th><th className="p-3">Category</th><th className="p-3">Vendor</th><th className="p-3">Amount</th><th className="p-3">Method</th>{canManage&&<th className="p-3">Actions</th>}</tr></thead><tbody className="divide-y divide-slate-100 text-xs">{expenses.map(exp=><tr key={exp.id}><td className="p-3 whitespace-nowrap">{formatDate(exp.expenseDate)}</td><td className="p-3 font-medium text-slate-900">{exp.description}</td><td className="p-3">{exp.category}</td><td className="p-3">{exp.vendor||'—'}</td><td className="p-3 font-semibold tabular-nums">{formatCurrency(exp.amountCents,exp.currency)}</td><td className="p-3">{exp.paymentMethod.replace('_',' ')}</td>{canManage&&<td className="p-3 whitespace-nowrap">{exp.postedJournalEntryNumber ? <span className="text-emerald-700 font-medium">Posted · {exp.postedJournalEntryNumber}</span> : <><button type="button" onClick={()=>postExpenseToLedger(exp.id)} className="text-blue-700 font-medium mr-3">Post to ledger</button><button type="button" onClick={()=>deleteExpense(exp.id)} className="text-red-600">Delete</button></>}</td>}</tr>)}</tbody></table></div>
          )}
        </section>
      ) : tab === 'payables' ? (
        <section className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['KES','USD'] as const).map(currency=>{const rows=vendorBills.filter(b=>b.currency===currency&&b.status!=='VOID');const outstanding=rows.reduce((n,b)=>n+b.outstandingCents,0);const overdue=rows.filter(b=>b.daysOverdue>0).reduce((n,b)=>n+b.outstandingCents,0);return <div key={currency} className="bg-white border rounded-xl p-4"><div className="text-xs font-semibold text-slate-600">{currency} Payables</div><div className="text-xl font-bold mt-2">{formatCurrency(outstanding,currency)}</div><div className="text-[11px] text-slate-500 mt-1">Outstanding · overdue {formatCurrency(overdue,currency)}</div></div>;})}
          </div>
          <div className="bg-white border rounded-xl p-4">
            <div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold">Supplier Directory</h2><p className="text-xs text-slate-500 mt-1">Workspace-scoped supplier contact records.</p></div><button type="button" onClick={loadPayables} className="text-xs text-blue-700">Refresh</button></div>
            {supplierFormOpen&&canManage&&<form onSubmit={saveSupplier} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border rounded-lg p-3 mt-3">
              <input required minLength={2} placeholder="Supplier / company name" value={supplierForm.name} onChange={e=>setSupplierForm({...supplierForm,name:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input placeholder="Contact person" value={supplierForm.contactName} onChange={e=>setSupplierForm({...supplierForm,contactName:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input type="email" placeholder="Email" value={supplierForm.email} onChange={e=>setSupplierForm({...supplierForm,email:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input placeholder="Phone" value={supplierForm.phone} onChange={e=>setSupplierForm({...supplierForm,phone:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input placeholder="Tax / PIN number" value={supplierForm.taxNumber} onChange={e=>setSupplierForm({...supplierForm,taxNumber:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input placeholder="Address" value={supplierForm.address} onChange={e=>setSupplierForm({...supplierForm,address:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2"><button type="button" onClick={()=>setSupplierFormOpen(false)} className="h-8 px-3 border rounded text-xs">Cancel</button><button disabled={payableSaving} className="h-8 px-3 bg-blue-600 text-white rounded text-xs">Save Supplier</button></div>
            </form>}
            {suppliers.length===0?<p className="text-xs text-slate-500 py-5">No suppliers yet. Add your first supplier to record a bill.</p>:<div className="overflow-x-auto mt-3"><table className="w-full text-left"><thead><tr className="text-[11px] text-slate-500 bg-slate-50"><th className="p-2">Supplier</th><th className="p-2">Contact</th><th className="p-2">Email</th><th className="p-2">Phone</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y text-xs">{suppliers.map(v=><tr key={v.id}><td className="p-2 font-medium">{v.name}</td><td className="p-2">{v.contactName||'—'}</td><td className="p-2">{v.email||'—'}</td><td className="p-2">{v.phone||'—'}</td><td className="p-2">{v.isActive?'Active':'Inactive'}</td></tr>)}</tbody></table></div>}
          </div>
          <div className="bg-white border rounded-xl p-4">
            <div><h2 className="text-sm font-semibold">Accounts Payable · Supplier Bills</h2><p className="text-xs text-slate-500 mt-1">Outstanding amounts and overdue age are calculated per currency. Bill payments are recorded separately.</p></div>
            {payablesControl && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {(['KES','USD'] as const).map(currency=>{const value=payablesControl[currency];return <div key={currency} className="rounded-lg border p-3">
                <div className="text-xs font-semibold text-slate-700">{currency} · AP control check</div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  <div><div className="text-slate-500">Supplier bills</div><div className="font-semibold tabular-nums">{formatCurrency(value.subledgerCents,currency)}</div></div>
                  <div><div className="text-slate-500">General ledger</div><div className="font-semibold tabular-nums">{formatCurrency(value.ledgerCents,currency)}</div></div>
                  <div><div className="text-slate-500">Difference</div><div className={value.differenceCents===0?'font-semibold text-emerald-700 tabular-nums':'font-semibold text-rose-700 tabular-nums'}>{formatCurrency(value.differenceCents,currency)}</div></div>
                </div>
              </div>;})}
              {(payablesControl.unpostedBillCount+payablesControl.unpostedPaymentCount+payablesControl.currencyMismatchPaymentCount+payablesControl.invalidSourceCount)>0 && <p className="sm:col-span-2 rounded bg-amber-50 p-3 text-[11px] text-amber-900">Exceptions: {payablesControl.unpostedBillCount} unposted bill(s), {payablesControl.unpostedPaymentCount} unposted payment(s), {payablesControl.currencyMismatchPaymentCount} currency mismatch(es), {payablesControl.invalidSourceCount} invalid source record(s). Review these before relying on the AP control balance.</p>}
              <p className="sm:col-span-2 text-[10px] text-slate-500">The control compares posted supplier bills and posted bill payments with account 2000, separately by currency. A non-zero difference can include manual AP journals or adjustments; investigate before closing the period.</p>
            </div>}
            {billFormOpen&&canManage&&<form onSubmit={saveVendorBill} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 border rounded-lg p-3 mt-3">
              <select required value={billForm.supplierId} onChange={e=>setBillForm({...billForm,supplierId:e.target.value})} className="h-9 border rounded px-2 text-xs"><option value="">Select supplier</option>{suppliers.filter(v=>v.isActive).map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select>
              <input required placeholder="Supplier bill number" value={billForm.billNumber} onChange={e=>setBillForm({...billForm,billNumber:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <input required placeholder="Description" value={billForm.description} onChange={e=>setBillForm({...billForm,description:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <select value={billForm.expenseCategory} onChange={e=>setBillForm({...billForm,expenseCategory:e.target.value})} className="h-9 border rounded px-2 text-xs"><option value="OTHER">Other expense</option><option value="ADVERTISING">Advertising</option><option value="SOFTWARE">Software</option><option value="PAYROLL">Payroll</option><option value="CONTRACTORS">Contractors</option><option value="TRAVEL">Travel</option><option value="OFFICE">Office</option><option value="EQUIPMENT">Equipment</option><option value="TAXES">Taxes</option><option value="FEES">Bank / payment fees</option></select>
              <input required type="number" min="0.01" step="0.01" placeholder="Amount" value={billForm.amount} onChange={e=>setBillForm({...billForm,amount:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <select value={billForm.currency} onChange={e=>setBillForm({...billForm,currency:e.target.value as 'KES'|'USD'})} className="h-9 border rounded px-2 text-xs"><option>KES</option><option>USD</option></select>
              <label className="text-[10px] text-slate-500">Bill date<input required type="date" value={billForm.billDate} onChange={e=>setBillForm({...billForm,billDate:e.target.value})} className="block h-9 w-full border rounded px-2 text-xs"/></label>
              <label className="text-[10px] text-slate-500">Due date<input required type="date" value={billForm.dueAt} onChange={e=>setBillForm({...billForm,dueAt:e.target.value})} className="block h-9 w-full border rounded px-2 text-xs"/></label>
              <input placeholder="Notes (optional)" value={billForm.notes} onChange={e=>setBillForm({...billForm,notes:e.target.value})} className="h-9 border rounded px-2 text-xs"/>
              <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2"><button type="button" onClick={()=>setBillFormOpen(false)} className="h-8 px-3 border rounded text-xs">Cancel</button><button disabled={payableSaving||!suppliers.some(v=>v.id===Number(billForm.supplierId)&&v.isActive)} className="h-8 px-3 bg-blue-600 text-white rounded text-xs">Save Bill</button></div>
            </form>}
            {payablesLoading?<p className="text-xs text-slate-500 py-8 text-center">Loading supplier bills…</p>:vendorBills.length===0?<p className="text-xs text-slate-500 py-8 text-center">No supplier bills recorded yet.</p>:<div className="overflow-x-auto mt-3"><table className="w-full text-left"><thead><tr className="bg-slate-50 text-[11px] text-slate-500"><th className="p-2">Due</th><th className="p-2">Supplier / Bill</th><th className="p-2">Amount</th><th className="p-2">Paid</th><th className="p-2">Outstanding</th><th className="p-2">Age</th>{canManage&&<th className="p-2">Action</th>}</tr></thead><tbody className="divide-y text-xs">{vendorBills.map(b=><tr key={b.id}><td className="p-2 whitespace-nowrap">{formatDate(b.dueAt)}</td><td className="p-2"><div className="font-medium">{b.supplierName}</div><div className="text-[10px] text-slate-500">{b.billNumber} · {b.description}</div></td><td className="p-2 tabular-nums">{formatCurrency(b.amountCents,b.currency)}</td><td className="p-2 tabular-nums">{formatCurrency(b.paidCents,b.currency)}</td><td className="p-2 font-semibold tabular-nums">{formatCurrency(b.outstandingCents,b.currency)}</td><td className="p-2">{b.daysOverdue>0?<span className="text-rose-700">{b.daysOverdue} days overdue</span>:b.status==='PAID'?'Paid':b.status==='VOID'?'Void':'Not overdue'}</td>{canManage&&<td className="p-2 space-y-1">{b.status==='VOID'?<span className="text-slate-500">Void</span>:!b.postedJournalEntryNumber?<button disabled={payableSaving} type="button" onClick={()=>postVendorBill(b)} className="text-blue-700 font-medium">Post to ledger</button>:<><div className="text-emerald-700 text-[10px]">Posted · {b.postedJournalEntryNumber}</div>{b.outstandingCents>0?<button disabled={payableSaving} type="button" onClick={()=>recordVendorBillPayment(b)} className="text-blue-700 font-medium">Record payment</button>:<span className="text-emerald-700">Settled</span>}</>}</td>}</tr>)}</tbody></table></div>}
            <p className="text-[10px] text-amber-800 bg-amber-50 rounded p-3 mt-3">Supplier bills post as debit to the selected expense account and credit to Accounts Payable. Each payment posts as debit to Accounts Payable and credit to Cash or Bank. Confirm the expense category and payment method before posting.</p>
          </div>
        </section>
      ) : tab === 'reconciliation' ? (
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-sm font-semibold text-slate-900">Bank Reconciliation</h2><p className="text-xs text-slate-500 mt-1">Import a CSV statement, then match deposits to posted client receipts and withdrawals to posted expenses, supplier payments or non-cash customer refunds.</p></div><button type="button" onClick={loadReconciliation} className="text-xs text-blue-700">Refresh</button></div>
            {accountFormOpen && canManage && (
              <form onSubmit={saveBankAccount} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 border rounded-lg p-3">
                <input required minLength={2} maxLength={100} placeholder="Account name (e.g. Main KES)" value={accountForm.name} onChange={e=>setAccountForm({...accountForm,name:e.target.value})} className="h-9 px-3 rounded border text-xs" />
                <input maxLength={100} placeholder="Bank name" value={accountForm.bankName} onChange={e=>setAccountForm({...accountForm,bankName:e.target.value})} className="h-9 px-3 rounded border text-xs" />
                <select value={accountForm.currency} onChange={e=>setAccountForm({...accountForm,currency:e.target.value as 'USD'|'KES'})} className="h-9 px-3 rounded border text-xs"><option value="KES">KES</option><option value="USD">USD</option></select>
                <input inputMode="numeric" maxLength={4} pattern="[0-9]{0,4}" placeholder="Last 4 digits (optional)" value={accountForm.accountLast4} onChange={e=>setAccountForm({...accountForm,accountLast4:e.target.value.replace(/[^0-9]/g,'').slice(0,4)})} className="h-9 px-3 rounded border text-xs" />
                <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2"><button type="button" onClick={()=>setAccountFormOpen(false)} className="h-8 px-3 border rounded text-xs">Cancel</button><button disabled={reconSaving} className="h-8 px-3 bg-blue-600 text-white rounded text-xs">{reconSaving?'Saving…':'Save Account'}</button></div>
              </form>
            )}
            {bankAccounts.length === 0 ? <p className="text-xs text-slate-500 py-3">Add a bank account to begin. Only the last four digits are stored; do not enter online banking passwords or full card details.</p> : (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select value={selectedBankAccount} onChange={e=>setSelectedBankAccount(e.target.value)} className="h-9 px-3 border rounded-lg text-xs flex-1">{bankAccounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.bankName || 'Bank'} · {a.currency} {a.accountLast4 ? '••'+a.accountLast4 : ''}</option>)}</select>
                  <span className="text-[11px] text-slate-500 self-center">CSV columns: date, description, amount; optional reference, currency. Positive = deposit, negative = withdrawal.</span>
                </div>
                <form onSubmit={importBankStatement} className="space-y-2">
                  <input type="file" accept=".csv,text/csv" onChange={async e=>{const file=e.target.files?.[0];if(file){if(file.size>1_000_000){onNotify('CSV must be no larger than 1 MB.','error');e.target.value='';return;}setStatementCsv(await file.text());}}} className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded file:border-0 file:bg-slate-100 file:text-xs" />
                  <textarea rows={3} value={statementCsv} onChange={e=>setStatementCsv(e.target.value)} placeholder={'date,description,amount,reference\n11/12/2026,Client payment,15000,MPESA-123\n11/12/2026,Office rent,-5000,RENT-1'} className="w-full p-3 border rounded-lg text-xs font-mono" />
                  <div className="flex justify-end"><button disabled={reconSaving||!statementCsv.trim()} className="h-9 px-4 bg-blue-600 text-white rounded-lg text-xs font-semibold">{reconSaving?'Importing…':'Import Statement CSV'}</button></div>
                </form>
              </>
            )}
          </div>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between"><div><h3 className="text-sm font-semibold text-slate-900">Statement Lines</h3><p className="text-xs text-slate-500">Exact amount and currency matching only. No automatic ledger changes.</p></div><span className="text-[11px] text-slate-500">{bankRows.filter(r=>r.matchType==='UNMATCHED').length} unmatched · {bankRows.filter(r=>r.matchType==='PAYMENT'||r.matchType==='INVOICE'||r.matchType==='EXPENSE'||r.matchType==='SUPPLIER_PAYMENT'||r.matchType==='CUSTOMER_REFUND').length} matched</span></div>
            {reconLoading ? <div className="p-8 text-center text-xs text-slate-500">Loading statement lines…</div> : bankRows.filter(r=>!selectedBankAccount||r.bankAccountId===Number(selectedBankAccount)).length===0 ? <div className="p-10 text-center text-xs text-slate-500">No statement lines yet. Import a CSV statement to begin.</div> : (
              <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="bg-slate-50 text-[11px] text-slate-600"><th className="p-3">Date</th><th className="p-3">Details</th><th className="p-3">Type</th><th className="p-3">Amount</th><th className="p-3">Match</th><th className="p-3">Action</th></tr></thead><tbody className="divide-y text-xs">
                {bankRows.filter(r=>!selectedBankAccount||r.bankAccountId===Number(selectedBankAccount)).map(row=>{
                  const candidates = row.direction==='CREDIT'
                    ? (data?.transactions ?? []).filter(t=>['PAYSTACK','MANUAL'].includes(t.provider)&&t.status==='SUCCESS'&&t.channel!=='CASH'&&t.amountCents===row.amountCents&&t.currency===row.currency&&journalEntries.some(entry=>['PAYSTACK_PAYMENT','MANUAL_RECEIPT'].includes(entry.sourceType ?? '')&&entry.sourceId===t.id)).map(t=>({key:'PAYMENT:'+t.id,label:'Posted client payment '+t.reference+' · '+formatCurrency(t.amountCents,t.currency)}))
                    : [
                        ...expenses.filter(e=>e.postedJournalEntryNumber&&e.amountCents===row.amountCents&&e.currency===row.currency&&['BANK_TRANSFER','CARD','MOBILE_MONEY'].includes(e.paymentMethod)&&journalEntries.some(entry=>entry.sourceType==='EXPENSE'&&entry.sourceId===e.id)).map(e=>({key:'EXPENSE:'+e.id,label:'Posted expense '+e.description+' · '+formatCurrency(e.amountCents,e.currency)})),
                        ...supplierReconPayments.filter(p=>p.postedJournalEntryNumber&&p.amountCents===row.amountCents&&p.currency===row.currency&&['BANK_TRANSFER','CARD','MOBILE_MONEY'].includes(p.paymentMethod)).map(p=>({key:'SUPPLIER_PAYMENT:'+p.id,label:'Supplier payment '+p.supplierName+' · Bill '+p.billNumber+' · '+p.reference+' · '+formatCurrency(p.amountCents,p.currency)})),
                        ...customerRefundReconRows.filter(r=>r.postedJournalEntryNumber&&r.amountCents===row.amountCents&&r.currency===row.currency&&['BANK_TRANSFER','CARD','MOBILE_MONEY'].includes(r.method)).map(r=>({key:'CUSTOMER_REFUND:'+r.id,label:'Customer refund '+r.refundNumber+' · '+r.reason+' · '+formatCurrency(r.amountCents,r.currency)})),
                      ];
                  return <tr key={row.id}><td className="p-3 whitespace-nowrap">{formatDate(row.transactionDate)}</td><td className="p-3 min-w-[180px]"><div className="font-medium">{row.description}</div><div className="text-[10px] text-slate-500">{row.reference||'No reference'}</div></td><td className="p-3">{row.direction}</td><td className="p-3 font-semibold whitespace-nowrap">{formatCurrency(row.amountCents,row.currency)}</td><td className="p-3 min-w-[220px]">
                    {row.matchType==='UNMATCHED' ? <select value={matchSelections[row.id]??''} onChange={e=>setMatchSelections({...matchSelections,[row.id]:e.target.value})} className="h-8 w-full border rounded px-2 text-[11px]"><option value="">Select exact match…</option>{candidates.map(item=><option key={item.key} value={item.key}>{item.label}</option>)}</select> : <span className={row.matchType==='IGNORED'?'text-slate-500':'text-emerald-700 font-semibold'}>{row.matchType}{row.matchedRecordId? ' #'+row.matchedRecordId:''}</span>}
                  </td><td className="p-3 whitespace-nowrap">{row.matchType==='UNMATCHED' ? <div className="flex gap-2"><button disabled={reconSaving||!matchSelections[row.id]} onClick={()=>reconcileBankRow(row)} className="text-blue-700 font-semibold">Match</button><button disabled={reconSaving} onClick={()=>updateBankRow(row,'ignore')} className="text-slate-500">Ignore</button></div> : row.matchType!=='IGNORED' ? <button disabled={reconSaving} onClick={()=>updateBankRow(row,'unmatch')} className="text-amber-700">Undo match</button> : <span className="text-slate-400">—</span>}</td></tr>;
                })}
              </tbody></table></div>
            )}
          </div>
        </section>
      ) : tab === 'transactions' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Paystack Transaction Audit Log</h2>
          </div>
          {data.transactions.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No transactions recorded yet. Client payments initialized through Paystack will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Customer</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Channel</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Ledger</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {data.transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-900">{tx.reference}</td>
                      <td className="py-3 px-4 text-slate-700">{tx.customerEmail || '—'}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(tx.amountCents, tx.currency)}
                      </td>
                      <td className="py-3 px-4 uppercase text-[11px] text-slate-600">{tx.channel}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold ${
                            tx.status === 'SUCCESS'
                              ? 'text-emerald-700'
                              : tx.status === 'FAILED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatDate(tx.createdAt)}</td>
                      <td className="py-3 px-4 text-right">{tx.postedJournalEntryNumber ? <span className="text-emerald-700 font-semibold">Posted · {tx.postedJournalEntryNumber}</span> : canManage && tx.status === 'SUCCESS' && tx.provider === 'PAYSTACK' && tx.invoiceId ? <button type="button" onClick={() => postPaymentToLedger(tx.id)} className="text-indigo-700 font-semibold">Post to ledger</button> : <span className="text-slate-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.packages.length === 0 ? (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <Package className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">No Service Packages Yet</div>
              <p className="text-xs text-slate-600">
                Create reusable GBP optimization, SEO, and website packages or seed starter retainers.
              </p>
            </div>
          ) : (
            data.packages.map((pkg) => (
              <div
                key={pkg.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{pkg.name}</h3>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDeletePackage(pkg.id)}
                        aria-label={`Delete package ${pkg.name}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="text-xl font-bold text-blue-700 tabular-nums">
                    {formatCurrency(pkg.priceCents)}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      / {pkg.billingInterval.replace(/_/g, ' ').toLowerCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{pkg.description || 'No description provided.'}</p>
                </div>

                {canWrite && (
                  <button
                    type="button"
                    onClick={() => {
                      applyPackagePreset(String(pkg.id));
                      setInvoiceModalOpen(true);
                      setTab('invoices');
                    }}
                    className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-medium text-slate-800"
                  >
                    Create Invoice from Package
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      )}


      {receiptInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form onSubmit={submitManualReceipt} className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <div><h3 className="text-sm font-semibold text-slate-900">Record Manual Receipt</h3><p className="text-[11px] text-slate-500 mt-1">{receiptInvoice.invoiceNumber} · {receiptInvoice.currency}</p></div>
              <button type="button" onClick={() => setReceiptInvoice(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">Enter the amount actually received. The receipt will debit Cash or Bank and credit Accounts Receivable. Overpayments are blocked.</p>
              <label className="block"><span className="block mb-1 font-medium text-slate-700">Amount received ({receiptInvoice.currency})</span><input required type="number" min="0.01" step="0.01" value={receiptForm.amount} onChange={e=>setReceiptForm({...receiptForm,amount:e.target.value})} className="h-9 w-full border rounded-lg px-3" /></label>
              <label className="block"><span className="block mb-1 font-medium text-slate-700">Receipt reference / number</span><input required minLength={2} maxLength={100} value={receiptForm.reference} onChange={e=>setReceiptForm({...receiptForm,reference:e.target.value})} placeholder="e.g. MPESA-ABC123 or CASH-001" className="h-9 w-full border rounded-lg px-3" /></label>
              <div className="grid grid-cols-2 gap-2">
                <label><span className="block mb-1 font-medium text-slate-700">Method</span><select value={receiptForm.method} onChange={e=>setReceiptForm({...receiptForm,method:e.target.value as typeof receiptForm.method})} className="h-9 w-full border rounded-lg px-2"><option value="MOBILE_MONEY">Mobile Money</option><option value="CASH">Cash</option><option value="BANK_TRANSFER">Bank Transfer</option><option value="CARD">Card</option></select></label>
                <label><span className="block mb-1 font-medium text-slate-700">Received date</span><input required type="date" value={receiptForm.receivedAt} onChange={e=>setReceiptForm({...receiptForm,receivedAt:e.target.value})} className="h-9 w-full border rounded-lg px-2" /></label>
              </div>
              <label className="block"><span className="block mb-1 font-medium text-slate-700">Notes (optional)</span><textarea maxLength={500} rows={2} value={receiptForm.notes} onChange={e=>setReceiptForm({...receiptForm,notes:e.target.value})} className="w-full border rounded-lg p-2" /></label>
              <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={()=>setReceiptInvoice(null)} className="h-9 px-3 border rounded-lg">Cancel</button><button disabled={receiptSaving} className="h-9 px-4 bg-emerald-600 text-white rounded-lg font-semibold disabled:opacity-50">{receiptSaving?'Saving…':'Save Receipt'}</button></div>
            </div>
          </form>
        </div>
      )}

      {/* Paystack Currency & Checkout Modal */}
      {paystackCurrencyModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Confirm Paystack Checkout</h3>
              <button
                type="button"
                onClick={() => setPaystackCurrencyModal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900">{paystackCurrencyModal.title}</div>
                <div className="text-slate-500 mt-0.5">Amount: {formatCurrency(paystackCurrencyModal.amountCents, paystackCurrencyModal.currency)}</div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Invoice currency: </span>
                <strong className="text-slate-900">{paystackCurrencyModal.currency}</strong>
                <p className="text-[11px] text-slate-500 mt-1">Checkout currency is fixed to the currency recorded on this invoice.</p>
              </div>

              <div className="text-[11px] text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200">
                You will be redirected securely to Paystack Checkout to pay via card, M-PESA, or bank transfer directly into your merchant account.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaystackCurrencyModal(null)}
                  className="h-8 px-3 rounded-lg border border-slate-300 font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handlePayWithPaystack}
                  className="h-8 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold"
                >
                  {saving ? 'Redirecting...' : 'Proceed to Checkout'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Paystack Settings Modal */}
      {paystackModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Paystack Gateway Configuration</h3>
              <button
                type="button"
                onClick={() => setPaystackModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePaystackSettings} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600">
                Enter your Paystack API credentials to receive client payments directly into your Paystack merchant account. Secret keys are stored securely on the server.
              </p>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Paystack Public Key</label>
                <input
                  type="text"
                  value={paystackForm.publicKey}
                  onChange={(e) => setPaystackForm({ ...paystackForm, publicKey: e.target.value })}
                  placeholder="pk_test_... or pk_live_..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Paystack Secret Key</label>
                <input
                  type="password"
                  value={paystackForm.secretKey}
                  onChange={(e) => setPaystackForm({ ...paystackForm, secretKey: e.target.value })}
                  placeholder="sk_test_... or sk_live_..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-[11px]"
                />
              </div>

              <label className="flex items-center gap-2 text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={paystackForm.testMode}
                  onChange={(e) => setPaystackForm({ ...paystackForm, testMode: e.target.checked })}
                />
                Enable Test Mode (Use test API keys without processing live charges)
              </label>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900 text-xs">Webhook URL for Paystack Dashboard</div>
                  <span className="text-[10px] text-slate-500 font-mono">POST /api/payments/paystack/webhook</span>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={`${window.location.origin}/api/payments/paystack/webhook`}
                    className="flex-1 font-mono text-[10px] text-slate-700 bg-white p-2 border border-slate-200 rounded select-all"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/api/payments/paystack/webhook`);
                      onNotify('Copied webhook URL to clipboard.', 'success');
                    }}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs rounded font-medium shrink-0"
                  >
                    Copy
                  </button>
                </div>

                {window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? (
                  <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-900 space-y-1">
                    <p className="font-semibold">⚠️ Why Paystack rejects "localhost":</p>
                    <p>
                      Paystack requires a public <code>https://</code> URL and cannot send webhooks across the internet to a private <code>localhost</code> address.
                    </p>
                    <p className="pt-1 font-medium">To test webhooks on your local PC, run a tunnel in your command prompt:</p>
                    <code className="block bg-white p-1.5 rounded border border-amber-200 font-mono text-[10px] text-slate-800">
                      npx localtunnel --port 3000
                    </code>
                    <p className="text-[10px] text-slate-500 pt-0.5">
                      <em>Note: Webhooks are optional for local testing. LocalGrowth OS automatically verifies payments in real time when the customer finishes checkout.</em>
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Paste this public HTTPS endpoint in your Paystack Dashboard under Settings &gt; Preferences &gt; Webhook URL.
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaystackModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold"
                >
                  {saving ? 'Saving...' : 'Save Paystack Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Invoice Modal */}
      {invoiceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Create Client Invoice</h3>
              <button
                type="button"
                onClick={() => setInvoiceModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="p-5 space-y-4">
              {data && data.packages.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prefill from Service Package (Optional)
                  </label>
                  <select
                    value={invForm.packageId}
                    onChange={(e) => applyPackagePreset(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="">Custom line item</option>
                    {data.packages.map((pkg) => (
                      <option key={pkg.id} value={String(pkg.id)}>
                        {pkg.name} ({formatCurrency(pkg.priceCents)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Client Business
                  </label>
                  <select
                    value={invForm.businessId}
                    onChange={(e) => setInvForm({ ...invForm, businessId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="">None selected</option>
                    {data?.businesses.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Contact</label>
                  <select
                    value={invForm.contactId}
                    onChange={(e) => setInvForm({ ...invForm, contactId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="">None selected</option>
                    {data?.contacts.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.firstName} {c.lastName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Invoice Title / Service
                </label>
                <input
                  type="text"
                  required
                  value={invForm.title}
                  onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
                  placeholder="e.g., Monthly GBP Optimization Retainer"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount ({invForm.currency})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={invForm.amountDollars}
                    onChange={(e) => setInvForm({ ...invForm, amountDollars: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
                  <select required value={invForm.currency} onChange={(e) => setInvForm({ ...invForm, currency: e.target.value as '' | 'USD' | 'KES' })} className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800">
                    <option value="">Choose currency</option><option value="KES">KES — Kenyan Shilling</option><option value="USD">USD — US Dollar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={invForm.status}
                    onChange={(e) =>
                      setInvForm({
                        ...invForm,
                        status: e.target.value as 'DRAFT' | 'SENT' | 'PAID',
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="SENT">Sent</option>
                    <option value="DRAFT">Draft</option>
                    <option value="PAID">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={invForm.dueDate}
                    onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={invForm.isRecurring}
                  onChange={(e) => setInvForm({ ...invForm, isRecurring: e.target.checked })}
                />
                Count toward Monthly Recurring Revenue (MRR)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInvoiceModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : 'Create Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Service Package Modal */}
      {pkgModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">New Service Package</h3>
              <button
                type="button"
                onClick={() => setPkgModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePackage} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Package Name
                </label>
                <input
                  type="text"
                  required
                  value={pkgForm.name}
                  onChange={(e) => setPkgForm({ ...pkgForm, name: e.target.value })}
                  placeholder="e.g., HVAC Local SEO Growth Retainer"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Price (USD)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={pkgForm.priceDollars}
                    onChange={(e) => setPkgForm({ ...pkgForm, priceDollars: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Billing Cycle
                  </label>
                  <select
                    value={pkgForm.billingInterval}
                    onChange={(e) =>
                      setPkgForm({
                        ...pkgForm,
                        billingInterval: e.target.value as 'MONTHLY' | 'QUARTERLY' | 'ONE_TIME',
                      })
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                  >
                    <option value="MONTHLY">Monthly</option>
                    <option value="QUARTERLY">Quarterly</option>
                    <option value="ONE_TIME">One-Time</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Deliverables Description
                </label>
                <textarea
                  rows={3}
                  value={pkgForm.description}
                  onChange={(e) => setPkgForm({ ...pkgForm, description: e.target.value })}
                  className="w-full p-3 rounded-lg border border-slate-300 text-xs text-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPkgModalOpen(false)}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : 'Save Package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
      {printInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between print:hidden">
              <h3 className="text-sm font-semibold text-slate-900">
                Invoice {printInvoice.invoiceNumber}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoice(null)}
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-5 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-base font-bold text-slate-900">{activeOrg.name}</div>
                  {activeOrg.email && <div className="text-slate-500">{activeOrg.email}</div>}
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900">{printInvoice.invoiceNumber}</div>
                  <div className="text-slate-500">Status: {printInvoice.status}</div>
                </div>
              </div>
              <div className="border-t border-b border-slate-200 py-4 space-y-1">
                <div className="text-slate-500">Billed To</div>
                <div className="font-semibold text-slate-900">
                  {printInvoice.businessName || printInvoice.contactName || 'Client Account'}
                </div>
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <div className="font-semibold text-slate-900">{printInvoice.title}</div>
                  <div className="text-slate-500">
                    {printInvoice.isRecurring ? 'Recurring Monthly Service' : 'One-Time Charge'}
                  </div>
                </div>
                <div className="text-lg font-bold text-slate-900 tabular-nums">
                  {formatCurrency(printInvoice.amountCents, printInvoice.currency ?? 'USD')}{!printInvoice.currency && <span className="block text-[10px] text-amber-700">Legacy invoice — currency unclassified</span>}
                </div>
              </div>
              <div className="text-[11px] text-slate-500 pt-2">
                Due Date: {formatDate(printInvoice.dueAt)}
                {printInvoice.paidAt ? ` • Paid on ${formatDate(printInvoice.paidAt)}` : ''}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
