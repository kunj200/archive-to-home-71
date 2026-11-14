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

- [ ] Calculate live worker-wise earned labour, paid wages, paid advances, payable, and credit using production worker IDs and exact-name legacy matching.
- [ ] Add summary cards, a responsive worker payable register, unassigned labour, and a Pay Labour workflow with payment mode and notes.
- [ ] Prevent repeated-click duplicate payments and test multiple workers, partial payments, advances, pending records, credits, and mobile layout without changing existing records.
