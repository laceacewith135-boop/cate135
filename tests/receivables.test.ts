import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateReceivableAging, summarizeReceivables } from '../src/lib/receivables.ts';

test('receivable ageing assigns current and overdue buckets accurately',()=>{
 const asOf=new Date('2026-12-11T12:00:00.000Z');
 const base={invoiceId:1,invoiceNumber:'INV-1',title:'Services',customerName:'Client',amountCents:10000,paidCents:2500,currency:'KES',status:'PARTIALLY_PAID',postedJournalEntryNumber:'JE-1'};
 assert.equal(calculateReceivableAging({...base,dueAt:new Date('2026-12-12T12:00:00Z')},asOf).agingBucket,'CURRENT');
 assert.equal(calculateReceivableAging({...base,dueAt:new Date('2026-11-20T12:00:00Z')},asOf).agingBucket,'1_30');
 assert.equal(calculateReceivableAging({...base,dueAt:new Date('2026-10-01T12:00:00Z')},asOf).agingBucket,'31_60');
 assert.equal(calculateReceivableAging({...base,dueAt:new Date('2026-08-01T12:00:00Z')},asOf).agingBucket,'90_PLUS');
 assert.equal(calculateReceivableAging({...base,dueAt:null},asOf).agingBucket,'NO_DUE_DATE');
});

test('receivable summaries separate currencies and exclude unposted or fully paid invoices',()=>{
 const asOf=new Date('2026-12-11T12:00:00Z');
 const base={invoiceId:1,invoiceNumber:'INV-1',title:'Services',customerName:'Client',amountCents:10000,paidCents:2500,currency:'KES',dueAt:new Date('2026-12-01T12:00:00Z'),status:'PARTIALLY_PAID',postedJournalEntryNumber:'JE-1'};
 const rows=[
  calculateReceivableAging(base,asOf),
  calculateReceivableAging({...base,invoiceId:2,currency:'USD'},asOf),
  calculateReceivableAging({...base,invoiceId:3,postedJournalEntryNumber:null},asOf),
  calculateReceivableAging({...base,invoiceId:4,paidCents:10000},asOf),
 ];
 const summary=summarizeReceivables(rows);
 assert.equal(summary.KES.totalCents,7500);
 assert.equal(summary.USD.totalCents,7500);
 assert.equal(summary.KES.days1to30Cents,7500);
});
