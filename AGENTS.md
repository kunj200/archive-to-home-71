<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- App data lives in one `app_documents` table (collection, id, user_id, jsonb data) accessed through `src/app/lib/docstore.ts`, a Firestore-style shim; all writes go through the `apply_doc_ops` RPC so batches and increments stay atomic. Why: preserves the migrated app's business logic unchanged.
- Files under `src/app/` imported from the original project may carry `// @ts-nocheck`; remove it only when fixing that file's types. Why: source was written for a looser TS config.
- Production parents embed line snapshots and atomically mirror them into `production_lines`; reports and payroll read parents only to avoid double counting. Why: supports multi-product runs while retaining legacy batch consumers.
- Production writes use exact stock/version preconditions inside `apply_doc_ops` before committing any movements. Why: stale concurrent clients must not double-reverse stock or overspend available inventory.
- Sales invoice defaults are centralized in a pure utility and numbering reads existing invoice numbers. Why: prevents random numbering and makes default rules testable without changing records.
- Customer ledger corrections use deterministic receipt links and a pure transaction planner, then atomically guard and update existing payment/invoice/customer records with same-ID audit history and request confirmation markers. Why: receipt mirrors must not double-count, and payment corrections must never touch stock or partially update balances.

- Stock history uses the shared read-only StockHistory component and pure movement planner; resolve stored source/line IDs first, match legacy lines only by unique material/product ID within the referenced document, and show source/ledger differences without writes. Why: avoids first-item or duplicate-reference mislinks while preserving original movements and separate KG/PCS balances.
