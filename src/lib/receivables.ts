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
