# SweetBox cleanup and responsive repair

- [x] Inspect live records, identify the dashboard's 72 stock items, and trace stock valuation.
- [x] Export a backup of all current business records before any deletion.
- [x] Reconcile the requested fresh start with previously protected genuine purchase bills; remove only authorized transactional records and preserve all masters, configuration, profile, and users.
- [x] Correct stock valuation and aggregation without hardcoding dashboard totals.
- [x] Make navigation, dashboard, forms, tables, charts, and module layouts usable at 360, 375, 390, and 430 px without regressing desktop.
- [x] Remove any remaining demo/sample loading or automatic generation paths.
- [x] Run focused calculation tests and existing tests; verify live data, module workflows, and mobile/desktop layouts in the browser.

# Master item type conversion

- [x] Add a required item-type selector to Edit Master Item with type-specific fields and explicit conversion confirmation.
- [x] Move the same master ID atomically between raw materials and ready boxes, preserving stock, details, recipes, and historical references without new ledger entries.
- [x] Add conversion and reference-integrity tests; verify both directions and mobile layout without retaining test records.

# Production worker selection

- [x] Replace the production free-text worker field with an unselected, mandatory dropdown of active Worker Master records.
- [x] Save worker ID and name, restore the saved worker during edits, and handle missing or inactive workers without changing worker records.
- [x] Run focused tests and verify new/edit validation and mobile layout without saving business transactions.

# Worker-wise labour payable

- [x] Calculate live worker-wise earned labour, paid wages, paid advances, payable, and credit using production worker IDs and exact-name legacy matching.
- [x] Add summary cards, a responsive worker payable register, unassigned labour, and a Pay Labour workflow with payment mode and notes.
- [x] Prevent repeated-click duplicate payments and test multiple workers, partial payments, advances, pending records, credits, and mobile layout without changing existing records.

# Production deletion and product labour rates

- [x] Add confirmed production-batch deletion with atomic material/finished-stock reversal and ledger tracking.
- [x] Block deletion when previously produced boxes have been sold or consumed, showing the exact unavailable quantity.
- [x] Use each product/BOM labour cost per box—including zero—as the only production labour rate, stored on the batch.
- [x] Preserve historical labour when product rates change and recalculate worker payable after batch edits/deletes.
- [x] Add calculation/UI tests and verify create, edit, safe delete, blocked delete, labour rates, and mobile/desktop layouts using only temporary records.

# Multi-product production batches

- [x] Add independent product rows, recipe deductions, shared worker details and combined totals.
- [x] Save linked lines and stock ledgers atomically; support legacy batches, editing and safe deletion.
- [x] Test calculations, rollback, payroll, legacy compatibility and mobile layouts without altering genuine records.

# Sales Invoice requested changes

- [x] Continue KP invoice numbering from KP-02, place Add Box Item below all rows, and default GST to zero with manual selection preserved.
- [x] Verify tests and the invoice form without saving or changing existing records.

# Customer receipt and invoice reconciliation

- [x] Audit invoice/customer totals and preserve the mismatched financial records.
- [x] Link general and invoice-specific receipts atomically, with duplicate protection.
- [x] Repair only the evidenced KP-03 receipt link and run focused payment checks.

# Invoice editing and WhatsApp customer ledger

- [x] Add reason-required invoice editing with immutable invoice numbers, saved change history, and preserved payment entries.
- [x] Recalculate stock and old/new customer balances atomically from invoice edit deltas.
- [x] Add a complete pre-filled WhatsApp ledger beside Print Ledger using the saved customer mobile number.
- [x] Run focused calculation and browser checks with uniquely marked temporary records, then remove only those records.

# Sales invoice edit stock validation

- [x] Re-read the invoice, finished stock, and linked ledger before validating an edit; reject ledger mismatches without writes.
- [x] Reverse the original quantity once, apply only the revised net difference, and block only corrections that create or worsen a shortage.
- [x] Show current stock, original and revised quantities, stock after reversal, final stock, and net correction in the edit form.
- [x] Run focused calculations and an isolated browser workflow without changing genuine records.

# Payment-only sales invoice editing

- [x] Bypass all stock reads, validation and writes when product IDs and quantities are unchanged.
- [x] Update only invoice payment fields, retained payment history and customer balances; prevent duplicate adjustments.
- [x] Test a marked temporary ₹700 invoice from Paid to Full Credit, clean up only test records and verify genuine records are unchanged.

# Negative finished-box stock

- [x] Allow sales and sales edits to deduct exact quantities into negative finished stock with accurate ledger balances.
- [x] Allow production edits and deletion to reverse exact finished output into negative stock without changing raw-material safety rules.
- [x] Display negative finished stock clearly in Dashboard, Ready Box Stock, Product Master and stock reports.
- [x] Run focused calculations and temporary-record browser workflows; clean up test records and verify genuine records are unchanged.

# Fast atomic edit saves and stable invoice order

- [x] Remove avoidable edit-time reads and duplicate post-save refreshes while retaining atomic stock/payment safeguards.
- [x] Keep Save single-click with clear pending, success and failure states that always release the form.
- [x] Preserve original invoice createdAt and latest-original-entry-first ordering after edits.
- [x] Test full and payment-only invoice editing with temporary records; clean up only test data and verify genuine records unchanged.

# Google sign-in reliability

- [x] Prevent concurrent popup attempts, catch popup/session failures, and show a clear error instead of closing silently.
- [x] Verify Google provider settings, callback domains, real desktop/mobile Google handoff, cancellation handling, and existing-session restoration without changing business records.
- [x] Add 11 focused authentication tests and confirm the preview builds without changing users or application data.

# Reliable invoice create/edit saves

- [x] Trace the captured failed-fetch request through the invoice form, atomic operation API, authentication, and backend function.
- [x] Fix the confirmed root cause and eliminate unnecessary save-time database requests without changing business calculations.
- [x] Preserve duplicate-submit protection, atomic all-or-nothing writes, and honest success/error states.
- [x] Test create, full edit, and payment-only update with marked temporary records; verify committed rows, no duplicates, cleanup, and unchanged genuine data.

# Supplier payment editing

- [x] Edit the original supplier payment ID, including date, amount, mode, reference, linked bill and notes.
- [x] Atomically reverse old bill allocations, apply revised links, and recalculate supplier and bill balances without duplicate entries.
- [x] Add Edit to payment rows in both the payment register and supplier account statement while preserving the existing UI.
- [x] Run focused tests and a temporary-record browser workflow; clean up only test data and verify genuine records unchanged.

# Supplier payment deletion and audit

- [x] Keep Edit and Delete actions on active payment entries in both the payment register and supplier account statement.
- [x] Replace hard deletion with an audited same-record deletion that reverses every linked bill exactly once.
- [x] Atomically recalculate supplier summaries, bill outstanding and statement running balances without duplicate ledger entries.
- [x] Add focused deletion/audit tests and verify both browser workflows using only marked temporary records, then clean them up and confirm genuine data is unchanged.

# Historical production reset

- [x] Back up and verify current production batches, production lines, linked stock-ledger entries, BOMs and inventory snapshots.
- [x] Test the approved production, sales, purchase, wastage and final-stock targets against current records and the historical timeline.
- [x] Confirm through a complete offline transaction simulation that Folding and Patti balances and ledger history can be preserved.
- [x] Owner approved archiving/replacing only the 38 four-standard-size batches and preserving both 4 Laddu/2 Pasty batches and their stock movements.
- [x] Present the exact 38 replacement batch dates and quantities before any commit; revalidate all protected records and Folding/Patti balances offline.
- [x] Verified MB-02 (`1794687076997_j0mki3r`) has Firestore purchase date `2026-11-01` and createdAt `2026-11-14T20:11:16.997Z`; Excel shows 11 October 2026. Confirmed the 19/20 September alternatives had no source and were assistant-generated errors. No purchase or reset records changed.
- [x] Applied only the owner-approved −1 PCS MB-02 2 KG Box Bottom correction atomically (`ledger_mb02_2kg_bottom_minus_1_20261119`); verified stock and ledger net are both 65 PCS, MB-02 is unchanged, all 40 production batches remain, and no reset records exist.
- [x] Owner confirmed MB-02 should retain **1 November 2026**, matching its existing stored date; no purchase rewrite was necessary.
- [x] Executed `production_reset_20261119_final_tally_v2` atomically: archived/replaced exactly 38 four-size batches with 851 operations, excluded the standalone −1 PCS correction, preserved both special batches and protected financial records, and verified 40 active batches, 61 linked lines, zero orphans and every approved final balance in the database and signed-in UI.

# Raw material wastage entry

- [x] Added Material Wastage / खराब माल की Entry beside Stock Ledger in Raw Material Stock with all seven requested fields.
- [x] Implemented one atomic stock deduction plus one separate stock-ledger OUT movement per save, Wastage History, Bottom/Folding/Patti support and existing Patti PCS→KG three-decimal conversion.
- [x] Created no new wastage records and changed no stock or financial records during implementation; history displays only the four existing reset movements without recreating them.
- [x] Nine focused tests passed; desktop and 390px mobile forms and existing history verified without submitting, with zero page errors and unchanged closing Bottom stock 164/865/0/162 PCS.
- [ ] Enter any historical wastage only after separate owner approval; current reconciled stock must not be deducted again automatically.

# Supplier payment stale-total repair

- [x] Audit MB-05, its embedded payment entries, linked supplier payments and supplier totals without changing genuine records.
- [x] Recalculate changed bills from their remaining embedded payment/discount entries instead of subtracting from stale cached totals.
- [x] Recalculate supplier summaries from the same reconciled bill values during both edit and delete, without duplicate ledger entries.
- [x] Add regression tests matching MB-05 and verify edit/delete browser flows using only marked temporary records, then clean up and compare the genuine-data fingerprint.

# Ready-made products and fixed manufacturing labour

- [x] Classified 2 Laddu Box, 4 Laddu Box and the existing Pastry/Pasty product as purchased ready-made finished goods; new production excludes them while historical batches remain editable and unchanged. Added 2 Laddu Box at zero stock with no ledger entry.
- [x] Both purchase modes now add ready-made quantities directly to finished stock with BOX ledger entries and weighted average cost; sales continue using the existing direct finished-stock deduction, with no manufacturing labour or material consumption.
- [x] Enforced exact manufacturing labour rates of ₹1.00 for 2 KG, 1 KG and 1/2 KG Boxes and ₹0.40 for 1/4 KG Box in new production and recipe editing, while preserving historical batch rates.
- [x] Passed 146 focused/regression tests, typecheck and browser workflows for both purchase modes; temporary test records were removed and genuine purchase, sales, production and ledger fingerprints remained unchanged.

# Worker labour reconciliation
- [x] Audited active and archived production: active standard boxes are exactly 8,632 PCS, while eight 1 KG lines totaling 1,404 PCS retain ₹2.50 instead of ₹1.00, causing the entire ₹2,106 excess; archived/reversed batches are excluded by owner confirmation.
- [x] Corrected exactly eight active batches and eight linked lines atomically with exact preconditions and a local rollback backup; labour fell from ₹10,147 to ₹8,041, with no stock, quantity, payment, worker, archive or ledger changes.
- [x] Reconciled Vishnu's 38 active batches to 8,632 PCS and ₹8,041 earned; paid wages ₹0, advances ₹0 and remaining payable ₹8,041. Verified 40 batches/61 lines total, eight correction markers per collection and no obsolete 1 KG rates or duplicate wage documents.
- [x] Prevented demo workers from receiving new production or wage entries while preserving their existing worker and batch history; browser checks confirm only Vishnu is selectable and demo payments are disabled. Fifty-five focused tests passed.

# Customer ledger transaction corrections

- [x] Add same-ID editing for invoice metadata, receipts and settlement discounts with reasons and retained audit history.
- [x] Add confirmed, audited payment/discount deletion; owner confirmed sales invoices must not be deleted.
- [x] Atomically reconcile invoice allocations and customer summaries, deduplicate receipt mirrors and recompute dated running balances.
- [x] Passed 37 focused tests and signed-in edit/reallocation/delete/lost-response/rollback workflows; 390px forms verified, temporary records removed and all 1,198 genuine records unchanged.

# Read-only Excel data export

- [x] Add an Export All Data button in Settings with clear progress, success and error states.
- [x] Read every current and archived module record without writes, preserving IDs, dates, quantities, rates, amounts and complete nested data.
- [x] Generate 23 sheets for parent records, line items, stock, adjustments, payments, expenses, masters, archives and supporting records; include empty modules as sheets.
- [x] Verified a real 1,304-record XLSX download, all source row counts, zero write requests, unchanged database fingerprint `0fa177b877e0ca86f7b139187a67109a`, desktop/390px layouts, typecheck and all 195 tests.

# Stock history across inventory

- [x] Build a read-only shared ledger with actual movements, unit-separated balances, date/type/product filters and source-record details.
- [x] Add View Stock History to every raw-material and finished-goods card, Patti cards and Product Master rows; reuse it for the existing raw-material ledger.
- [x] Passed 23 focused tests and signed-in desktop/390px checks for purchase, sales, production, archived batch and correction links, product/date/type filters and Patti KG history; zero write requests and all 1,305 records retained fingerprint f668fd80c205d8555c23dcb5133a1120.

# Exact stock-history source references

- [x] Resolve source document and exact line by stored identifiers, with safe legacy matching and no guessed links; legacy MB-02 has no separate line IDs and resolves its unique material ID to item 8.
- [x] Show the selected source line before the complete bill and retain the original ledger details when source values differ; MB-02 source Patti is 0 KG at ₹0 while its ledger records 100 KG at ₹2.50, both preserved.
- [x] Passed 17 focused tests and signed-in desktop/390px MB-02 checks, zero write requests or page errors; all 1,305 records retain fingerprint 647254292cc9fd7f42f3165d5057b9f8. Transaction date is 1 November; 15 November is its IST creation time.

# Complete ERP audit and functionality repair

- [x] Audit inventory, purchases, production, sales, khata, labour, expenses, reports, product/BOM, security and failure paths against the uploaded requirements.
- [x] Implement evidenced fixes while preserving existing records, business rules, authentication and backend architecture; keep raw-material shortages blocked.
- [x] Add synthetic regressions for purchase units/duplicate lines, stock rollback, payment reversal, financial mirrors, reconciliation and paid-amount guards.
- [x] Pass the complete test/typecheck suite and signed-in desktop/390px browser checks with no business writes; 1,308 records remain across 17 collections.
- [x] Report fixed defects, verification evidence, the six disclosed stock variances, and remaining COGS/direct-write limitations honestly.
