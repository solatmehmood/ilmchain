# accountant · Payment proof screenshot (new 2026-12-18)
Automation: `web/scripts/qa-knowledge/payment-proof-ui-check.cjs` (mock, :3010), `payment-proof-live-check.cjs` (Supabase, local DB), `web/scripts/sql/payment_proof_check.sql`, `paymentProof.test.ts`. Case IDs match the script check names.

### ACC-PROOF-001 · Pay without a file still works
- role: accountant  - page: /accountant/challans  - tags: flow
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: Record payment, no file, Save And issue receipt.
- expected: receipt issued; panel says "No screenshot attached" with an "Add proof" button, no "View proof".
- automation: ACC-PROOF-001

### ACC-PROOF-002 · Pay with a screenshot
- role: accountant  - page: /accountant/challans  - tags: flow
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: Choose a PNG in "Payment proof" (preview + name show), save, open View proof.
- expected: "Screenshot attached"; the image renders; challan status follows the payment, never the upload.
- automation: ACC-PROOF-002

### ACC-PROOF-003 · Proof is not printed
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: proof panel sits outside `#receipt-doc` and has `no-print`.
- automation: ACC-PROOF-003

### ACC-PROOF-004 · Add later, replace, remove
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: toasts "Proof attached." / "Proof replaced." / "Proof removed."; remove asks for confirmation; panel returns to "No screenshot attached".
- automation: ACC-PROOF-004

### ACC-PROOF-005 · Invalid files are refused
- severity: major  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: choose .txt, an 11 MB image, a 0-byte file.
- expected: inline errors ("Choose a screenshot…", "too large (max 10 MB)", "empty"); file not kept; drawer stays open.
- automation: ACC-PROOF-005

### ACC-PROOF-006 · Chosen file can be cleared before saving
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- automation: ACC-PROOF-006

### ACC-PROOF-007 · PDF accepted
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: "Open PDF" link instead of an inline image.
- automation: ACC-PROOF-007

### ACC-PROOF-008 · Failed upload never loses the payment
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- steps: choose a corrupt "png", save.
- expected: receipt issued, warning toast "Payment saved, but the proof could not be uploaded…", no proof attached.
- automation: ACC-PROOF-008

### ACC-PROOF-009 · Phone width
- severity: minor  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected: drawer fits 390 px, no page-level sideways scroll.
- automation: ACC-PROOF-009

### ACC-PROOF-010 · Live: scope, validation, replace, remove
- role: accountant, group, parent, teacher  - page: API  - tags: api, security
- severity: blocker  - status: verified  - found: 2026-12-18  - verified: 2026-12-18
- expected (all PASS in payment-proof-live-check.cjs): anonymous 401; parent/teacher 403; group read-only; other-campus path 400; traversal 400; never-uploaded file 400; unknown receipt and other-campus payment 404; malformed receipt no. 400; 0-byte, 600 KB, text-as-png, exe all refused; signed URL (300 s) serves the exact bytes; replace deletes the old file; remove clears column and file; no test file left in storage.
- automation: payment-proof-live-check.cjs

### ACC-PROOF-011 · Manual: real browser, real storage (not run)
- severity: major  - status: open  - found: 2026-12-18  - verified: -
- steps: in Supabase mode attach a real phone screenshot (3-4 MB) and confirm compressed size < 500 KB and it opens on the receipt.
- automation: manual
