import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateReceivableAging, summarizeReceivables, calculateReceivablesControl } from '../src/lib/receivables.ts';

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

test('posted credit notes reduce receivables without changing the gross invoice value',()=>{
 const asOf=new Date('2026-12-11T12:00:00Z');
 const row=calculateReceivableAging({
  invoiceId:5,invoiceNumber:'INV-5',title:'Services',customerName:'Client',
  amountCents:10000,paidCents:2500,creditedCents:1500,currency:'KES',
  dueAt:new Date('2026-12-01T12:00:00Z'),status:'PARTIALLY_PAID',postedJournalEntryNumber:'JE-5',
 },asOf);
 assert.equal(row.amountCents,10000);
 assert.equal(row.paidCents,2500);
 assert.equal(row.creditedCents,1500);
 assert.equal(row.outstandingCents,6000);
});


test('receivables control reconciles invoices, receipts, credits and refunds separately by currency',()=>{

 const result=calculateReceivablesControl({
  invoices:[
   {id:1,amountCents:10000,currency:'KES',status:'SENT',posted:true},
   {id:2,amountCents:5000,currency:'USD',status:'SENT',posted:true},
  ],
  receipts:[{invoiceId:1,amountCents:2500,currency:'KES',posted:true}],
  creditNotes:[{invoiceId:1,amountCents:1000,currency:'KES',posted:true}],
  refunds:[{invoiceId:1,amountCents:500,currency:'KES',posted:true}],
  ledgerLines:[
   {currency:'KES',debitCents:10000,creditCents:0},
   {currency:'KES',debitCents:0,creditCents:2500},
   {currency:'KES',debitCents:0,creditCents:1000},
   {currency:'KES',debitCents:500,creditCents:0},
   {currency:'USD',debitCents:5000,creditCents:0},
  ],
 });
 assert.equal(result.KES.subledgerCents,7000);
 assert.equal(result.KES.ledgerCents,7000);
 assert.equal(result.KES.differenceCents,0);
 assert.equal(result.USD.subledgerCents,5000);
 assert.equal(result.USD.differenceCents,0);
});

test('receivables control flags unposted sources, currency mismatches and invalid credit notes',()=>{
 const result=calculateReceivablesControl({
  invoices:[{id:1,amountCents:1000,currency:'KES',status:'SENT',posted:true},{id:2,amountCents:2000,currency:'USD',status:'SENT',posted:false}],
  receipts:[{invoiceId:1,amountCents:100,currency:'KES',posted:false},{invoiceId:1,amountCents:100,currency:'USD',posted:true}],
  creditNotes:[{invoiceId:1,amountCents:1200,currency:'KES',posted:true}],
  refunds:[],
  ledgerLines:[],
 });
 assert.equal(result.unpostedInvoiceCount,1);
 assert.equal(result.unpostedReceiptCount,1);
 assert.equal(result.currencyMismatchCount,1);
 assert.equal(result.invalidSourceCount,1);
});


test('receivables control preserves customer credit balances after a paid invoice is credited',()=>{
 const result=calculateReceivablesControl({
  invoices:[{id:7,amountCents:10000,currency:'KES',status:'PAID',posted:true}],
  receipts:[{invoiceId:7,amountCents:10000,currency:'KES',posted:true}],
  creditNotes:[{invoiceId:7,amountCents:2000,currency:'KES',posted:true}],
  refunds:[],
  ledgerLines:[{currency:'KES',debitCents:10000,creditCents:0},{currency:'KES',debitCents:0,creditCents:10000},{currency:'KES',debitCents:0,creditCents:2000}],
 });
 assert.equal(result.KES.subledgerCents,-2000);
 assert.equal(result.KES.ledgerCents,-2000);
 assert.equal(result.KES.differenceCents,0);
});


test('receivables control rejects refunds above actual posted receipts even when a credit note exists',()=>{
 const result=calculateReceivablesControl({
  invoices:[{id:9,amountCents:10000,currency:'KES',status:'PAID',posted:true}],
  receipts:[{invoiceId:9,amountCents:3000,currency:'KES',posted:true}],
  creditNotes:[{invoiceId:9,amountCents:8000,currency:'KES',posted:true}],
  refunds:[{invoiceId:9,amountCents:4000,currency:'KES',posted:true}],
  ledgerLines:[],
 });
 assert.equal(result.invalidSourceCount,1);
});
