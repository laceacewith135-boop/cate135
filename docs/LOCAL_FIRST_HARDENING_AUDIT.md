# Local-first hardening audit and implementation log

**Repository:** LocalGrowth OS  
**Branch:** `local-first-hardening`  
**Baseline:** `main` at branch creation  
**Scope:** static source inspection and code changes committed to this branch. Runtime, test suite, PowerShell scripts, Ollama, backup and restore have not yet been executed in a real environment.

## Executive summary

The existing application has a broad set of agency modules and is being improved incrementally. Do not replace it wholesale. This branch addresses several high-risk problems in data recovery, default credentials, AI provider routing, local Windows setup, and browser framing.

## Confirmed issues and branch changes

### P0 — Persistent database recovery could destroy user data

**Files:** `src/db/index.ts`

**Baseline finding:** If PGlite failed to initialize twice, the previous implementation deleted `localgrowth_pgdata`, recreated it, and could fall back to an in-memory database.

**Branch change:** Removed recursive deletion and memory-only fallback. Startup retries the existing data directory without deleting database lock files. If recovery fails, initialization throws and server startup stops; the original data directory is left in place. Schema initialization errors now propagate rather than being swallowed.

**Verification still required:** Simulate an invalid/locked data directory and confirm the original files remain unchanged. Test startup and recovery on Windows.

### P0 — Predictable administrator account

**File:** `src/db/index.ts`

**Baseline finding:** Startup inserted a known administrator account/password and demo agency.

**Branch change:** Removed the hardcoded seed and password import. New installations create the first owner through the existing registration flow. Existing installations are not migrated or modified by this removal.

**Verification still required:** Test first registration, subsequent registration behavior, owner role provisioning, and migration of an existing installation that previously used the demo account. Registration is still an application endpoint; decide before public deployment whether open self-registration should be restricted or invitation-only.

### P0 — Ollama label concealed Gemini/Groq routing

**Files:** `src/lib/ollama.ts`, `src/routes/ai.ts`, `src/lib/ai-agent.ts`

**Baseline finding:** The advertised Ollama service defaulted to Gemini and used Gemini/Groq APIs rather than a local Ollama runtime.

**Branch change:** Implemented local-only Ollama model discovery through `/api/tags` and chat through `/api/chat`, including timeout/cancellation handling, response parsing and tool-call parsing. Removed the Gemini provider adapter and cloud fallback from this AI service. The default endpoint is `http://127.0.0.1:11434`; default model is `qwen3:1.7b`. Remote AI endpoints are rejected, including HTTPS endpoints and environment-configured remote hosts. AI screens now show local model status and list models reported by Ollama. If Ollama is unavailable, the standard drafting helper labels its deterministic output as a template rather than an AI response.

**Tests added/updated:** Local Ollama status, chat request and tool-call parsing tests; model default assertions updated.

**Verification still required:** Run tests with a real supported Ollama version and verify Qwen3 tool calling. The small model may not reliably support every complex agent task. Tool calling must remain behind the existing authorization and approval checks.

### P1 — Runtime database and setup documentation disagreed

**Files:** `src/db/index.ts`, `src/db/drizzle.config.ts`, `docker-compose.yml`, `setup.ps1`, `start.ps1`, `backup.ps1`, `restore.ps1`, `README.md`

**Finding:** Runtime uses embedded PGlite, while historical setup and Drizzle Kit configuration refer to a separate PostgreSQL server.

**Branch change:** Windows setup/start now match the PGlite runtime and do not require Docker. Backup/restore scripts now operate on the PGlite data directory, with restore confirmation and a pre-restore safety copy. README now documents the actual runtime architecture and warns not to run PostgreSQL migration commands against PGlite data. Docker Compose and PostgreSQL Drizzle configuration are retained for investigation, not used by the current local startup scripts.

**Verification still required:** Execute setup, start, backup and restore on Windows. Confirm the archive contains the expected directory structure and that a restored database opens with all records intact. PGlite's file-level backup must be taken only after the application is fully stopped.

### P1 — Arbitrary sites could frame the application

**File:** `server.ts`

**Branch change:** Changed the global Content Security Policy from wildcard framing to `frame-ancestors 'self'`.

**Verification still required:** Check public website/chat widget embedding. If third-party iframe embedding is a supported product feature, add a narrowly scoped policy to the public embed route rather than weakening the authenticated application globally.

### P1 — Example environment shipped fixed database passwords

**Files:** `.env.example`, `setup.ps1`

**Branch change:** Removed preset database passwords. Setup now copies the example environment without generating or silently setting unused PostgreSQL credentials. Existing `.env` files are preserved.

### P1 — Dependency installation had an esbuild peer conflict

**File:** `package.json`

**Finding:** The root project pinned esbuild 0.25 while Vite 8 declares an optional peer range of esbuild 0.27/0.28. npm rejected the dependency tree before tests could run.

**Branch change:** Removed the unnecessary root esbuild pin so Vite and Drizzle Kit can resolve their compatible esbuild dependency versions independently. Removed the unused Gemini SDK after the cloud adapter was removed.

**Verification still required:** Confirm npm dependency installation succeeds on CI and Windows.

### P1 — New workspaces falsely reported cloud AI as connected

**File:** `src/lib/tenant.ts`

**Finding:** The default integration seed labelled Google Gemini as connected even though the AI implementation was changed to local Ollama. This could mislead users into believing an AI provider was ready before any local service was configured.

**Branch change:** Renamed the seeded provider to Local Ollama AI and changed its initial state to `NOT_CONNECTED`. The application must report connection only after the local Ollama service and selected model are detected.

### P1 — Local database backups must not be committed

**File:** `.gitignore`

**Branch change:** Added `backups/` to ignored paths alongside the PGlite data directory and environment secrets.

## Existing strengths to preserve

- React/TypeScript frontend and Express API.
- CRM, contacts, pipeline, tasks, calendar, campaigns, social planning, Google integrations, reputation, websites, client portal, payments, reports, AI employee and automation.
- Drizzle schema, multi-organization isolation, role-based permissions and approval workflow.
- Existing tests and PowerShell tooling.

## Remaining work and release gates

1. Run `npm test`, `npm run lint`, and `npm run build`; resolve every failure. CI initially exposed missing lockfile caching and an npm peer-dependency conflict; the workflow and package manifest have been corrected, and the latest run is pending.
2. Test local Ollama status, model selection, chat, tool calls, timeouts, cancellation and unavailable-model behavior.
3. Test PGlite persistence after restart, failed-open preservation, backup and restore.
4. Review registration policy, password reset delivery, session lifecycle, CSRF/origin protections, encryption key setup and multi-tenant access boundaries.
5. Audit all major modules for real persistence, authorization and honest external-integration status; distinguish offline capabilities from internet/credential-dependent integrations.
6. Test Windows 10 setup and recovery using a clean checkout and a separate copy of an existing data directory.
7. Review the effect of the frame policy on the public website/chat embeds.

## Acceptance criteria

- Database recovery never deletes or overwrites existing customer data automatically.
- Startup does not create a known administrator password.
- The default AI path calls the local Ollama runtime and does not silently route to Gemini/Groq.
- Setup, runtime, migrations and backup/restore documentation accurately describe the supported database.
- Arbitrary third-party sites cannot frame authenticated app pages.
- All automated tests, build, and Windows smoke tests pass before merging to `main`.

### P1 — Database migrations previously swallowed schema errors

**File:** `src/db/index.ts`

**Finding:** The initial schema creation loop and later schema/index upgrades ignored database errors. Startup could therefore continue after a failed migration and leave the local database only partly upgraded.

**Branch change:** Migration statement failures now stop initialization and surface the failing statement context. The `ALTER TABLE` and index creation upgrades also propagate errors. The existing database directory is not deleted or replaced automatically.

### P1 — Stored AI model defaults still referenced the removed cloud provider

**Files:** `src/db/schema.ts`, `src/db/index.ts`

**Finding:** AI history tables still defaulted their model field to a legacy Gemini model name, and the provider default plus website chatbot label also referenced Gemini, despite the local-only Ollama runtime.

**Branch change:** New schema defaults now use `qwen3:1.7b` and `OLLAMA`; startup migration updates AI model/provider defaults for existing PGlite databases. The website chatbot default label is now generic. Existing historical records are not rewritten.

### P1 — Open registration allowed arbitrary agency-owner creation

**Files:** `src/routes/auth.ts`, `src/middleware/auth.ts`

**Finding:** Password registration allowed anyone to create an OWNER workspace, and first-time Firebase sign-in could independently create a user and owner workspace. This was not appropriate for a private agency-management installation.

**Branch change:** Password registration is limited to the first local owner. A process-level guard prevents concurrent first-owner attempts in the local single-process runtime. First-time Firebase identities are also blocked once a user already exists; matching existing accounts can still link through Firebase sign-in. New staff/client access should be provisioned by an authorized agency workflow.

**Follow-up finding and fix:** A second audit found that password login, Firebase login for an existing orphaned account, and the general workspace middleware could silently create a new OWNER workspace for an account with no membership. Those fallback owner-provisioning paths are now removed. Only the actual first-owner bootstrap path may create the first workspace; accounts without membership are denied with an actionable message. This prevents orphaned/invited identities from becoming owners simply by signing in.

**Remaining limitation:** This gate is designed for the current single-process local PGlite runtime. A future multi-instance PostgreSQL deployment needs a database-level atomic bootstrap/invitation mechanism before public exposure.

## Verification statement

- GitHub Actions dependency installation completed successfully on the Linux verification job.
- The automated test step was still running at the last check; type-check and frontend build had not started.
- A Windows CI job has now been added to parse all PowerShell scripts and exercise the backup/restore round-trip against disposable test data. Its result is pending.
- No live Ollama request or real-user database recovery drill has been completed.

**The branch is not yet release-verified.** Static inspection and CI setup are not a substitute for testing against a real local installation or a security assessment.


### P1 — Workspace creation bypassed the first-owner restriction

**File:** `src/routes/organizations.ts`

**Finding:** The authenticated `POST /organizations` endpoint allowed any signed-in account to create an organization and automatically receive the `OWNER` role. This bypassed the first-owner-only registration policy.

**Branch change:** Workspace creation now requires the signed-in user to already hold an owner-level membership in at least one organization. First-owner bootstrap remains exclusively in the registration flow. Non-owner accounts receive HTTP 403.

**Verification still required:** Add route-level tests proving a non-owner cannot create a workspace and an existing owner can create one. Confirm any legitimate agency multi-workspace workflow remains intact.

### P1 — Paystack settlement did not verify exact transaction details

**Files:** `src/routes/payments.ts`, `src/lib/paystack.ts`

**Finding:** A successful Paystack verification callback could mark an invoice paid without comparing the verified reference, amount and currency with the locally initialized transaction. The webhook checked only that the amount was at least the invoice amount and did not compare currency. Invoice updates also lacked an explicit organization predicate.

**Branch change:** Added a shared exact-match validator for Paystack transaction reference, amount (in minor units) and currency. Both signed success webhooks and server-side verification callbacks now require an exact match before settlement. Mismatched webhook events are rejected before idempotency receipts are stored. Invoice settlement updates include the transaction's organization ID. A callback without a matching transaction in the active workspace now returns 404.

**Tests added:** `tests/paystack.test.ts` covers exact matches, case-normalized currency, under/overpayment, wrong currency, wrong reference and non-integer amounts.

**Verification still required:** Run the full test suite and exercise Paystack test-mode success, failure, duplicate webhook and mismatched amount/currency cases against a sandbox account. Verify raw-body signature handling with the actual Express middleware.


### P1 — Financial scope is currently invoicing, not full accounting

**Files reviewed:** `src/db/schema.ts`, `src/routes/payments.ts`, `src/routes/reports.ts`

**Finding:** The current data model includes invoices, service packages and payment transactions, but there is no expense table or expense API route. The reporting endpoint computes paid invoice revenue and pipeline metrics; it does not produce an expense ledger, profit/loss statement, cash-flow statement, bank reconciliation or tax summary. The reported recurring revenue is a simple sum of paid invoices marked recurring; it does not normalize monthly versus quarterly billing intervals.

**Release/product implication:** Do not describe the current finance area as complete accounting or cash-flow management. It is an invoicing/payment tracker with basic revenue analytics.

**Next implementation phase:** Add organization-scoped expense records, categories, dates, payment methods and receipt references; build expense CRUD and role checks; then produce a period-based income/expense/profit report. Before implementing bank reconciliation or tax calculations, define the supported currencies, accounting basis, tax jurisdiction and reconciliation workflow.

### P1 — Invoice currency is not stored on the invoice

**Files reviewed:** `src/db/schema.ts`, `src/routes/payments.ts`

**Finding:** Invoice amounts are stored as integer minor units but the invoice schema has no currency field. Paystack checkout accepts a separate USD/KES currency parameter at initialization. This means the same stored amount could be interpreted in different currencies at checkout.

**Release/product implication:** Do not use the payment gateway for live collection until invoice currency is explicit and checkout currency is constrained to the invoice's stored currency.

**Next implementation phase:** Add a currency code to invoices with a safe migration default for existing records, expose it in create/update/read flows, and remove the independent checkout currency choice or validate it against the invoice. Test USD and KES invoices separately in Paystack test mode.


### Finance implementation — expense ledger API (initial backend phase)

**Files:** `src/db/schema.ts`, `src/db/index.ts`, `src/routes/expenses.ts`, `server.ts`

**Implemented on the development branch:**
- Added an `expenses` table with organization ownership, positive integer minor-unit amount, explicit USD/KES currency, expense date, category, payment method, vendor, reference, notes and creator.
- Added an idempotent startup migration and organization/date index for existing PGlite databases.
- Added authenticated, workspace-scoped expense list, create, update and delete endpoints under `/api/expenses`.
- Write operations require payment-module write permission and an administrative/manager role. Every read/update/delete is constrained by the active organization.
- Expense currency is explicit; reports must group amounts by currency and must never add USD and KES together.

**Not complete:** This is the backend foundation only. No expense-management screen has been connected yet. No P&L/cash-flow statement is claimed. Existing invoices still lack a currency column, so payment currency must be fixed separately before mixed-currency financial statements can be trusted.

**Verification required:** TypeScript/lint/build, fresh and existing PGlite migration, CRUD API tests, cross-organization ID access tests, and UI integration.


### Finance implementation — expense ledger UI connected

**File:** `src/components/PaymentsView.tsx`

**Implemented:** Added an Expenses tab to the existing Payments & Invoices workspace. Authorized managers can record expenses with description, category, amount, currency (USD/KES), date, payment method, vendor, reference and notes. The screen loads organization-scoped expense records and displays the original currency for each amount. Managers can delete records; ordinary users can view the ledger if their module permission allows it.

**Important limitations:** Editing expenses is supported by the API but not yet exposed in the UI. Receipt attachments, approval workflows, dedicated export/print layouts, and full period-close controls are not yet implemented. Profit-and-loss, balance sheet and cash-flow views now exist in the General Ledger reporting screen and use posted journals only. The expense reference is intentionally not unique because blank references are valid and can repeat.

**Verification:** UI and API code committed. GitHub Actions runs are still queued, so TypeScript, build, database migration and browser interaction have not yet been verified.


### Invoice currency integrity and currency-separated reporting

**Implemented:**
- New invoices require an explicit USD or KES selection and persist that currency with the invoice.
- Paystack checkout must use the currency already recorded on the invoice. The client cannot switch the currency at checkout.
- Legacy invoices retain a NULL currency; no automatic USD/KES assumption or silent historical backfill is performed. Their online checkout is blocked until they are replaced or explicitly classified through a future migration/admin workflow.
- Billing dashboard revenue, recurring revenue, outstanding balances and Paystack collections are grouped by currency; unclassified legacy invoices are counted separately.
- Reports now calculate paid revenue, recorded expenses, net after recorded expenses, and recurring revenue independently for USD and KES. CSV export includes those currency-specific lines.

**Limitations / verification still required:**
- There is not yet an admin UI to classify historical invoices. Do not alter legacy invoice currency directly in the database without reviewing source records.
- The report's net figure is revenue less expenses recorded in this system for the selected period; it is not a complete statutory profit-and-loss statement. It excludes unrecorded costs, tax adjustments, accruals, depreciation, and other accounting adjustments.
- Bank reconciliation and receipt attachments are not implemented.
- GitHub Actions has remained queued; no successful build, automated test, PGlite migration test, or browser test is claimed.


**Additional automated test coverage added:** `tests/paystack.test.ts` now checks that USD invoices only accept USD checkout, KES invoices only accept KES checkout, and legacy invoices with unknown currency accept neither. These tests are committed but have not yet executed in CI.


### Bank reconciliation — first working implementation

**Implemented in this branch:**
- Added organization-scoped bank account records. Only account name, bank name, currency, and optional last four digits are stored; no online banking credentials or full account numbers are requested.
- Added statement-line storage with duplicate-import fingerprints and explicit CREDIT/DEBIT direction.
- Added CSV import with a 1 MB file limit and 1,000-row limit. Import is all-or-nothing when any row is invalid.
- Supports normalized signed-amount CSV files and common M-PESA-style columns: Completion Time, Details, Receipt No., Paid In, and Withdrawn. Dates accept ISO values or DD/MM/YYYY with optional time. Negative signed amounts are withdrawals; separate Paid In/Withdrawn columns are also supported.
- Added exact matching only: bank credits can match successful Paystack payments or invoices already marked PAID; bank debits can match recorded CARD, BANK_TRANSFER, or MOBILE_MONEY expenses. Amount and currency must match exactly.
- A ledger record cannot be reconciled to multiple statement lines; database uniqueness protects against concurrent duplicate matches. Users can undo a match or ignore an unmatched line.
- All account, statement, and ledger lookups are scoped to the active organization.

**Important limitations:**
- This is a CSV-based reconciliation workflow, not a live bank feed or direct M-PESA API connection.
- The CSV importer expects normalized column layouts. Each bank may export a different format; unsupported headers or ambiguous rows are rejected rather than guessed.
- Matching does not automatically mark invoices paid, create expenses, or post journal entries. A paid invoice must already be marked PAID; a successful payment must already exist; an expense must already be recorded.
- Opening balances, statement closing balances, reconciliation periods/locking, bank fees, transfers between own accounts, split/partial payments, and formal reconciliation certificates are not yet implemented.
- Automated tests were added for CSV parsing, M-PESA-style credit/debit columns, duplicate-looking transactions, currency/amount/direction checks, and matching eligibility. GitHub Actions still needs to complete before these are verified as passing.


### Period-based finance reporting and Excel export

- Added monthly recorded cash movement by month and currency using paid invoices (paid date, with creation date as a legacy fallback) less recorded expenses (expense date). USD and KES are never combined.
- Added expense totals grouped by category and currency, including transaction counts.
- Added imported bank statement summaries by currency: credits, debits, matched/unmatched/ignored line counts, and unmatched deposit/withdrawal values.
- Reports screen now displays monthly movement, expense category totals, and bank reconciliation status for the selected 7/30/90/365-day window.
- Added a downloadable Excel-compatible SpreadsheetML workbook (.xls) with Summary, Cash Movement, Expense Categories, and Reconciliation sheets. CSV export also includes the new details.
- Added pure helper tests for monthly cash movement, date-window filtering, expense category totals, currency separation, and bank reconciliation status.

**Accounting interpretation:** The monthly movement is an operational cash proxy derived from paid invoices and recorded expenses. It is not a bank-derived statement of cash flows, accrual-basis profit and loss, trial balance, or statutory financial statement. The bank reconciliation sheet summarizes imported statement lines and does not imply that all bank transactions have been matched. Legacy invoices with unknown currency remain separately disclosed and are excluded from USD/KES totals. CRM pipeline values remain in a separate, unspecified currency because the existing deal schema has no currency field. Recurring invoice totals are not normalized for billing frequency.

- Period revenue and monthly recorded inflows now require an actual invoice paid date. Paid invoices with missing payment dates are excluded from period totals and disclosed separately by currency, rather than being assigned to their creation date.
- CRM pipeline and won-deal values are labeled as currency-unspecified in the report UI and exports; they are not presented as USD until the deal schema supports an explicit currency.


### General ledger foundation

- Added organization-scoped chart of accounts, journal headers, and journal lines with startup migrations for existing PGlite installations.
- The chart seeds standard asset, liability, equity, revenue, and expense accounts idempotently for each workspace.
- Added a manual journal-entry API and UI. Entries require 2–50 lines, whole-cent non-negative amounts, exactly one debit or credit per line, and equal debit/credit totals. All lines in an entry use one currency.
- Added a general-ledger account endpoint and a trial balance grouped by account and currency. USD and KES balances are never netted together.
- Posted journal entries are immutable through the API; corrections must be made with a new reversing entry. No update/delete endpoints are exposed.
- Database constraints enforce allowed account types, allowed normal balances, currency values, and valid debit/credit line shapes. Organization-scoped queries guard chart, entry, line, and ledger access.
- Added unit tests for balanced/unbalanced journals, invalid lines, amount safety, and currency-separated trial balances.

**Current scope and accounting controls:** The system now supports manual balanced journals plus explicit posting of recorded expenses, issued invoices, and verified successful Paystack payments. Income Statement, Balance Sheet and Cash Flow Statement reports are built from posted journals only. No historic invoices, payments, expenses or opening balances are automatically imported or inferred; users must explicitly post supported source records and enter opening balances with a balanced journal and appropriate supporting records. There is not yet a custom-account editor, period locking, approvals, tax handling, bank-statement-to-ledger auto-posting, reversal linkage, credit notes, refunds or statutory report configuration. A reversing entry can be posted manually.

## Controlled expense-to-ledger posting

- Expense records can be posted explicitly from Payments > Expenses; nothing is auto-posted in the background and historic expenses are not silently imported.
- Posting creates a balanced journal: debit the category-mapped expense account and credit Cash on Hand for cash payments or Bank for card, bank-transfer and mobile-money payments.
- Unsupported/uncategorized payment methods are rejected rather than guessed. Currency and source workspace are preserved.
- Journal entries carry source type and source ID, protected by a unique organization/source index so the same expense cannot be posted twice, including concurrent requests.
- The Expenses list shows the generated journal number. Once posted, the source expense cannot be edited or deleted; corrections must be made with a separate correcting journal entry so the ledger is not silently changed.
- This is a simple cash-payment classification: card, bank transfer and mobile money all credit the generic Bank account. It does not yet select a specific bank account, create Payables for unpaid expenses, or automatically post invoices/payment receipts.
- Tests cover category mappings, payment-account selection, and rejection of unsupported classifications.

## Ledger-based financial statements

- Added an organization-scoped `GET /api/accounting/financial-statements?from=YYYY-MM-DD&asOf=YYYY-MM-DD` endpoint and a Financial Statements screen in Payments.
- Income Statement totals revenue, expenses and net income for the selected date range. Balance Sheet uses all posted journal entries through the ending date and presents unclosed earnings separately within equity.
- KES and USD statements are calculated independently. No foreign-exchange conversion or mixed-currency totals are produced.
- Balance Sheet reports the actual difference and an explicit balanced/unbalanced status; it does not force totals to agree.
- These reports include posted journal entries only. They do not include invoices, Paystack transactions, unmatched bank statement lines, or expenses that have not been posted. They are management reports, not a claim of statutory compliance.
- The selected income statement start date includes the full first day; the end date includes the full final day. Invalid or reversed date ranges are rejected.
- Tests cover income statement totals, currency separation, balance sheet current earnings, and detection of an out-of-balance ledger.
- Still outstanding: cash flow statement, opening-balance import workflow, invoice/payment posting, bank-to-ledger matching, period close controls, and export/print layouts.

- Added a direct cash-flow view for the selected period, including opening cash, operating/investing/financing/unclassified movements, net change and closing cash.
- Cash and bank accounts (1000 and 1010) are treated as cash equivalents for this report. Transfers between these two accounts net to zero and are excluded from cash flows.
- The closing cash calculation is checked against the posted cash/bank ledger balance. Unknown counterpart classifications remain visible as unclassified instead of being hidden.
- Cash-flow classifications are based on the current chart-of-accounts types and standard account codes; this is a management view and needs review when custom accounts or additional current-asset categories are introduced.

## Controlled invoice and verified payment posting

- Issued invoices can be posted explicitly: debit Accounts Receivable and credit Service Revenue using the invoice's stored currency and issue date. Draft, void, unclassified-currency, or invalid-value invoices are rejected.
- A manually marked-paid invoice is not treated as cash received. To post a PAID invoice, the sum of its successful, verified Paystack transaction records must exactly equal the invoice total and use the same currency.
- Successful Paystack transactions can be posted explicitly only when linked to an invoice that has already been posted. Each payment debits the generic Bank account and credits Accounts Receivable, allowing partial payments without recognising revenue twice.
- The payment route accepts only SUCCESS transactions with provider PAYSTACK; those statuses are set by the existing Paystack verification/webhook flow. Currency mismatches and aggregate overpayments are rejected.
- Invoice and payment journal entries use source IDs and the unique organization/source index for idempotency. Posted invoices are locked from edits/deletion; invoices with payment transaction history cannot be deleted.
- The Payments screen shows journal status and exposes explicit posting actions for issued invoices and verified successful Paystack payments.
- Limitations: payment receipts currently post to a generic Bank account, not a selected bank account or settlement clearing account. Refunds, chargebacks, Paystack fees, manual cash receipts, tax, credit notes, and invoice write-offs still need dedicated workflows. A payment marked successful by Paystack is a verified provider receipt, not proof of bank settlement.


## Phase 3 additions: supplier reconciliation and customer statements

- Supplier bill payments can be matched to outgoing bank statement debits only when the supplier payment already exists, belongs to the active workspace, and has its VENDOR_BILL_PAYMENT journal posted.
- The bank line must be a debit and must match the supplier payment amount and currency exactly. The journal must debit Accounts Payable (2000) and credit Bank (1010) for the same amount. Cash payments are not bank-match candidates.
- Bank matching is a reconciliation link only; it does not create a payment, post a journal, or settle a supplier bill.
- Accounts Receivable now exposes customer account statements from linked business/contact records. Statements show posted invoices and successful receipts that have matching payment journals and matching invoice currency, with journal references and running balances calculated independently for KES and USD.
- Successful receipts without a corresponding journal, currency-mismatched receipts, and invoices with unclassified currency are disclosed as exceptions and excluded from currency balances.
- Statements are built from ledger-posted records; they are not a full customer subledger with brought-forward balances or credit-note/refund support. Invoice history without a customer link is not available through the customer statement selector.
- Printing uses the browser print function and may include surrounding application UI depending on the browser's print settings.


## Customer credit notes — first implementation slice

- Added a workspace-scoped `credit_notes` table with unique credit-note numbering per workspace. Existing invoices are not rewritten or backfilled.
- Added a guarded API to issue a credit note only against an invoice already posted to Accounts Receivable. The amount must be positive safe integer cents, currency must exactly match the invoice, and cumulative credit notes cannot exceed the original invoice amount.
- Each credit note and its balanced journal are saved in one database transaction. Posting debits Service Revenue and credits Accounts Receivable; the original invoice and its original amount remain unchanged.
- Closed accounting periods are enforced by the existing journal-entry database trigger.
- Receivables ageing subtracts posted credit notes as well as verified posted receipts. Customer statements include a separate credit-note line and distinguish receipts from credits.
- The Receivables screen now offers an Issue credit note action for authorized users and refreshes ageing and accounting after posting.
- Automated validation tests cover positive integer-cent amounts, currency matching, issued-invoice eligibility, over-crediting, and receivable balance calculations.

**Important limits / verification still required:** This first slice uses the standard Service Revenue account rather than preserving the exact revenue/tax allocation of a source invoice. Tax, discounts, line-level credits, and credit-note PDF/email delivery are not implemented. A credit note against an already-paid invoice creates a customer credit balance; cash refunds are not yet supported. Concurrent credit-note submissions against the same invoice still need transaction-level serialization. No local runtime, database migration, typecheck, build, or test suite has been executed in this environment; GitHub Actions must confirm these changes before they are treated as verified.


## Customer refunds and invoice-level serialization — implementation slice

- Added a separate `customer_refunds` record with workspace-scoped unique refund numbering, a link to the original invoice and posted credit note, reason, amount, currency, method, date, and optional external reference.
- Added an authorized refund endpoint and a Receivables customer-statement action. This records a refund that has actually been paid; it does **not** initiate a Paystack or bank-provider refund request.
- Refund validation requires a posted credit note and a matching supported currency. The amount cannot exceed the remaining value of that credit note, the customer's verified posted receipts, or the customer's total posted credits after earlier refunds.
- Refund posting debits Accounts Receivable to settle the credit balance created by the credit note, and credits Cash on Hand or Bank according to the recorded refund method. It does not debit revenue a second time.
- Customer statements show refunds as informational cash-return lines; they do not change the Accounts Receivable running balance a second time.
- Credit-note issuance, manual receipts, and customer refunds now lock the same invoice row before rechecking balances inside their database transaction. This serializes those three local workflows for a given invoice.
- Added unit tests for partial refunds, over-refunds, received-funds limits, currency/method checks, and unsafe cent amounts.

**Remaining limits / verification:** External provider refunds are not automated, and refunds received outside the system must be recorded manually. Paystack callback/webhook transaction updates are still provider-controlled flows and are not part of the invoice-row lock added to the three local workflows. No local database migration, runtime test, typecheck, build, or complete test suite has been executed here; GitHub Actions must verify the branch before release. Credit-note revenue/tax allocation and refund evidence attachments remain future work.


### Finance implementation — customer refund bank reconciliation

**Files:** `src/lib/bank-reconciliation.ts`, `src/routes/bank-reconciliation.ts`, `src/routes/accounting.ts`, `src/components/PaymentsView.tsx`, `src/db/index.ts`

**Implemented on the development branch:**
- Added workspace-scoped read-only candidates for recorded customer refunds, including their posted journal number.
- Bank reconciliation now offers customer refunds as candidates for outgoing statement debits only when the refund has a posted journal, the amount and currency match exactly, and the method is bank transfer, card or mobile money. Cash refunds are deliberately excluded from bank matching.
- The server verifies the journal source is `CUSTOMER_REFUND`, the journal currency and totals match, and the two posting lines are exactly debit Accounts Receivable (1100) / credit Bank (1010). A statement match does not create or alter a refund or journal.
- Added a database match-type constraint and an expanded unique index so one refund cannot be matched to multiple statement lines. Existing statement matches are preserved.
- Added helper tests for exact amount/currency/direction, allowed refund methods, and the required posted journal shape.

**Verification still required:** Run the automated suite and PGlite startup migration against both a fresh database and a copy of an existing database. Exercise a bank-transfer refund, card/mobile-money refund, cash refund exclusion, wrong amount/currency, duplicate statement match, unmatch and cross-workspace access. No test pass is claimed until CI completes.

**Accounting limitation retained:** The invoice schema stores one gross amount and currency, but no invoice-line tax breakdown or tax rate. Credit notes therefore cannot safely allocate a credit between revenue and tax payable. The current credit-note journal uses the Service Revenue account for the full credit amount; do not treat that as a tax-compliant credit-note workflow or use it to prepare statutory tax returns. A tax-aware invoice/credit-note model must be designed before adding tax allocation.


## Accounts Payable control reconciliation

- Added workspace-scoped `GET /api/payables/control`.
- Compares posted supplier bill amounts less posted supplier bill payments with the Accounts Payable control account (code 2000), separately for KES and USD.
- Reports unposted bills/payments, payment currency mismatches, invalid source records, and any control-account difference.
- The report deliberately does not silently classify manual journals as supplier bills/payments. Manual AP journals and other adjustments can therefore appear as a difference and require review.
- This is a control reconciliation, not a substitute for supplier statements or a full AP ageing audit. Unposted records are excluded from both sides and disclosed as exceptions.


### P1 — Accounts Receivable subledger-to-ledger control

**Files:** `src/lib/receivables.ts`, `src/routes/accounting.ts`, `src/components/PaymentsView.tsx`, `tests/receivables.test.ts`

**Branch change:** Added a workspace-scoped AR control endpoint and a KES/USD comparison of posted invoices less posted successful receipts and credit notes, plus posted customer refunds, against the Accounts Receivable control account (1100). The Receivables screen now shows subledger, General Ledger and difference for each currency, plus exception counts for unposted sources, currency mismatches and invalid records. Manual AR journals and other adjustments are explicitly disclosed as possible reconciling differences.

**Accounting treatment:** A refund journal debits AR and therefore increases the customer balance again. Legitimate customer credit balances (for example, a credit note issued after full payment) are retained as negative AR balances rather than silently floored at zero. The source calculation validates cumulative receipts and credits against invoice value and refunds against posted credits.

**Verification still required:** Run the receivables unit tests and full CI, then exercise the endpoint against a disposable PGlite workspace containing invoices, receipts, credit notes, refunds and manual AR adjustments. Confirm tenant isolation and verify the control against the trial balance.


### P1 — Financial report tenant scope and closed-period journal-line protection

**Files:** `src/routes/accounting.ts`, `src/db/index.ts`, `tests/financial-statements.test.ts`

**Branch changes:** Financial statement and trial-balance joins now explicitly require the journal entry and chart-of-account rows to belong to the active workspace as well as the journal line. Added cash-flow tests for opening cash, operating movements, closing cash reconciliation and independent KES/USD balances. Added a database trigger that blocks insertion, update or deletion of journal lines belonging to a closed accounting period.

**Important limitations:** Cash-flow classification is a direct-method approximation based on account codes/types and the current chart of accounts. It is not a bank-statement cash flow and custom asset/liability accounts may need review in the unclassified/other sections. The period trigger prevents later line edits after closure, but the close/post concurrency boundary still requires runtime testing under simultaneous transactions.

**Verification still required:** Run the financial statement, accounting-period and bank reconciliation tests; run full Linux CI and Windows smoke tests; verify the new trigger on PGlite and PostgreSQL-compatible deployments; test concurrent period-close and journal-post attempts before describing period closure as race-proof.


### P1 — Final Phase 3 accounting safeguards and verification coverage

**Files:** `src/db/index.ts`, `src/routes/accounting.ts`, `src/routes/bank-reconciliation.ts`, `src/lib/receivables.ts`, `tests/accounting-period-guards.test.ts`, `tests/receivables.test.ts`

**Branch changes:** Journal headers and lines in closed periods are now protected from update and deletion as well as insertion. Journal-line writes are checked at the database layer to ensure the journal header and chart-of-accounts record belong to the same workspace. Journal detail, account ledger, and bank-reconciliation account joins now explicitly scope the joined records to the active workspace. The AR control calculation also rejects refunds that exceed either posted credit notes or actual posted receipts.

**Integration test added:** A fresh in-memory PGlite test initializes the application schema, creates two workspaces, proves a cross-workspace account cannot be used on a journal line, and checks that closed-period journal headers and lines cannot be edited or deleted.

**Phase 3 accounting coverage now includes:** KES/USD-separated invoice and expense records; bank statement import and manual reconciliation; double-entry journals, chart of accounts and trial balance; financial statements and cash-flow reconciliation; accounting period close/reopen with audit history; customer receivables ageing and AR control; supplier bills, payments and AP control; customer statements, credit notes and refunds.

**Release gate — NOT YET PASSED:** GitHub Actions must complete the latest commit successfully for automated tests, TypeScript checking, frontend build and Windows backup/restore smoke checks. The PGlite integration test must pass. The app must also be exercised with disposable sample data to compare trial balance, income statement, balance sheet, cash flow, AR and AP controls; test bank import/matching/unmatching; and verify closed-period behavior. Cash-flow classifications remain an approximation based on the current chart of accounts, not a statutory cash-flow statement. Bank reconciliation is manual review and does not automatically settle invoices. The ledger is not yet a full tax/statutory accounting package.
