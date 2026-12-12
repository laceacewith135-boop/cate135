export interface ReceivableAgingInput {
  invoiceId:number; invoiceNumber:string; title:string; customerName:string;
  amountCents:number; paidCents:number; creditedCents?:number; currency:string|null; dueAt:Date|null;
  status:string; postedJournalEntryNumber:string|null;
}
export interface ReceivableAgingRow extends ReceivableAgingInput {
  outstandingCents:number; daysOverdue:number|null;
  agingBucket:'CURRENT'|'1_30'|'31_60'|'61_90'|'90_PLUS'|'NO_DUE_DATE';
}
export function calculateReceivableAging(input:ReceivableAgingInput,asOf:Date):ReceivableAgingRow {
 const outstandingCents=Math.max(0,input.amountCents-input.paidCents-(input.creditedCents??0));
 let daysOverdue:number|null=null;
 let agingBucket:ReceivableAgingRow['agingBucket']='NO_DUE_DATE';
 if(input.dueAt){
  const due=new Date(input.dueAt),today=new Date(asOf);
  due.setUTCHours(0,0,0,0);today.setUTCHours(0,0,0,0);
  daysOverdue=due<today?Math.floor((today.getTime()-due.getTime())/86400000):0;
  agingBucket=daysOverdue===0?'CURRENT':daysOverdue<=30?'1_30':daysOverdue<=60?'31_60':daysOverdue<=90?'61_90':'90_PLUS';
 }
 return {...input,outstandingCents,daysOverdue,agingBucket};
}
export function summarizeReceivables(rows:ReceivableAgingRow[]){
 const summary:Record<'KES'|'USD',{totalCents:number;currentCents:number;days1to30Cents:number;days31to60Cents:number;days61to90Cents:number;over90Cents:number;noDueDateCents:number;invoiceCount:number}> = {
  KES:{totalCents:0,currentCents:0,days1to30Cents:0,days31to60Cents:0,days61to90Cents:0,over90Cents:0,noDueDateCents:0,invoiceCount:0},
  USD:{totalCents:0,currentCents:0,days1to30Cents:0,days31to60Cents:0,days61to90Cents:0,over90Cents:0,noDueDateCents:0,invoiceCount:0},
 };
 for(const row of rows){
  if(!row.postedJournalEntryNumber||row.outstandingCents<=0||!(row.currency==='KES'||row.currency==='USD'))continue;
  const bucket=summary[row.currency];bucket.totalCents+=row.outstandingCents;bucket.invoiceCount++;
  if(row.agingBucket==='CURRENT')bucket.currentCents+=row.outstandingCents;
  else if(row.agingBucket==='1_30')bucket.days1to30Cents+=row.outstandingCents;
  else if(row.agingBucket==='31_60')bucket.days31to60Cents+=row.outstandingCents;
  else if(row.agingBucket==='61_90')bucket.days61to90Cents+=row.outstandingCents;
  else if(row.agingBucket==='90_PLUS')bucket.over90Cents+=row.outstandingCents;
  else bucket.noDueDateCents+=row.outstandingCents;
 }
 return summary;
}


export interface ReceivablesControlInvoice { id:number; amountCents:number; currency:string; status:string; posted:boolean }
export interface ReceivablesControlSource { invoiceId:number; amountCents:number; currency:string; posted:boolean }
export interface ReceivablesControlLine { currency:string; debitCents:number; creditCents:number }

/** Reconciles posted invoice/receipt/credit-note/refund source records to the AR control account.
 * Refunds increase AR again because the refund journal debits receivables.
 */
export function calculateReceivablesControl(input:{
 invoices:ReceivablesControlInvoice[];
 receipts:ReceivablesControlSource[];
 creditNotes:ReceivablesControlSource[];
 refunds:ReceivablesControlSource[];
 ledgerLines:ReceivablesControlLine[];
}) {
 const result={
  KES:{subledgerCents:0,ledgerCents:0,differenceCents:0},
  USD:{subledgerCents:0,ledgerCents:0,differenceCents:0},
  unpostedInvoiceCount:0,unpostedReceiptCount:0,unpostedCreditNoteCount:0,unpostedRefundCount:0,
  currencyMismatchCount:0,invalidSourceCount:0,
 };
 const invoices=new Map<number,ReceivablesControlInvoice>();
 const netByInvoice=new Map<number,number>();
 const receiptTotals=new Map<number,number>();
 const creditTotals=new Map<number,number>();
 const refundTotals=new Map<number,number>();
 for(const invoice of input.invoices){
  if(!Number.isSafeInteger(invoice.id)||invoice.id<=0||!Number.isSafeInteger(invoice.amountCents)||invoice.amountCents<=0||
   (invoice.currency!=='KES'&&invoice.currency!=='USD')){result.invalidSourceCount++;continue;}
  invoices.set(invoice.id,invoice);
  if(invoice.status==='VOID'||invoice.status==='DRAFT')continue;
  if(!invoice.posted){result.unpostedInvoiceCount++;continue;}
  result[invoice.currency].subledgerCents+=invoice.amountCents;
  netByInvoice.set(invoice.id,invoice.amountCents);
 }
 const apply=(sources:ReceivablesControlSource[],kind:'receipt'|'credit'|'refund')=>{
  for(const source of sources){
   const invoice=invoices.get(source.invoiceId);
   if(!invoice||!Number.isSafeInteger(source.amountCents)||source.amountCents<=0){result.invalidSourceCount++;continue;}
   if(!source.posted){
    if(kind==='receipt')result.unpostedReceiptCount++;
    else if(kind==='credit')result.unpostedCreditNoteCount++;
    else result.unpostedRefundCount++;
    continue;
   }
   if(!invoice.posted||invoice.status==='VOID'||invoice.status==='DRAFT'){result.invalidSourceCount++;continue;}
   if(source.currency!==invoice.currency){result.currencyMismatchCount++;continue;}
   const totals = kind==='receipt' ? receiptTotals : kind==='credit' ? creditTotals : refundTotals;
   const nextTotal=(totals.get(invoice.id)??0)+source.amountCents;
   const limit=kind==='refund'?Math.min(creditTotals.get(invoice.id)??0,receiptTotals.get(invoice.id)??0):invoice.amountCents;
   if(!Number.isSafeInteger(nextTotal)||nextTotal>limit){result.invalidSourceCount++;continue;}
   totals.set(invoice.id,nextTotal);
   const delta=kind==='refund'?source.amountCents:-source.amountCents;
   netByInvoice.set(invoice.id,(netByInvoice.get(invoice.id)??0)+delta);
  }
 };
 apply(input.receipts,'receipt');
 apply(input.creditNotes,'credit');
 apply(input.refunds,'refund');
 for(const [invoiceId,net] of netByInvoice){
  const invoice=invoices.get(invoiceId)!;
  if(!Number.isSafeInteger(net)){result.invalidSourceCount++;continue;}
  result[invoice.currency as 'KES'|'USD'].subledgerCents+=net-invoice.amountCents;
 }
 for(const line of input.ledgerLines){
  if(!Number.isSafeInteger(line.debitCents)||!Number.isSafeInteger(line.creditCents)||line.debitCents<0||line.creditCents<0||
   (line.debitCents>0&&line.creditCents>0)||(line.currency!=='KES'&&line.currency!=='USD')){result.invalidSourceCount++;continue;}
  result[line.currency].ledgerCents+=line.debitCents-line.creditCents;
 }
 for(const currency of ['KES','USD'] as const)result[currency].differenceCents=result[currency].ledgerCents-result[currency].subledgerCents;
 return result;
}
