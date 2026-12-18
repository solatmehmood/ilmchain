# Payment proof (accountant screenshot) — handoff, 2026-12-18
Branch `feat/payment-proof-upload` (cut from `feat/syllabus-timetable`). Spec `docs/superpowers/specs/2026-12-18-payment-proof-design.md`, plan `docs/superpowers/plans/2026-12-18-payment-proof.md`.

## What it is
Accountant (or school admin) optionally attaches one screenshot/PDF to a recorded fee payment, in the Record Payment drawer or later from the receipt preview. Parent upload and a reject flow are NOT built (user decision). Payment stays manual: an upload never changes a challan.

## How it works
- DB: `fee_payments.proof_path text` (migration `202612240002_payment_proof.sql`, additive; check constraint pins the `<school>/<campus>/` prefix). Clients cannot write `fee_payments`; only the service-side route does.
- Storage: existing private `receipts` bucket (500 KB; WebP/JPG/PNG/PDF), uploaded through `/api/storage/upload`.
- API: `app/api/accountant/payments/proof/route.ts` — POST attach/replace (accountant, admin; deletes the old object), GET 5-minute signed URL (accountant, admin, group), DELETE. Keyed by `receipt_no`. Path validator `lib/services/paymentProof.ts`.
- Client: `accountantApi.ts` (`prepareProofFile` compresses images with preset `voucher-receipt`, `apiAttachProof`, `apiProofUrl`, `apiRemoveProof`), `accountantStore.tsx` (`attachProof`, `removeProof`, `proofUrl`; mock mode keeps a data URL on the payment), UI `components/accountant/PaymentProof.tsx` (`ProofPicker`, `ProofPanel`).
- Attach is a separate call after the payment is saved, so a failed upload shows a warning toast and never loses the payment.

## Run results (2026-12-18)
| Layer | Command | Result |
|---|---|---|
| Unit | `node --test web/src/lib/services/paymentProof.test.ts` | 4/4 |
| SQL | `docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < web/scripts/sql/payment_proof_check.sql` | OK |
| Live API (local DB :3011) | `APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node web/scripts/qa-knowledge/payment-proof-live-check.cjs` | all passed |
| UI mock (:3010) | `APP_URL=http://127.0.0.1:3010 node web/scripts/qa-knowledge/payment-proof-ui-check.cjs` | 9/9 (5 runs; 1 first-run failure, see below) |
| Layout | `ROLE=accountant node web/scripts/qa-knowledge/layout-audit.cjs` | 0 findings |
| Tokens / tsc | `npm run lint:tokens`; `tsc` filtered to `src/` | clean |

Live check seeds QA payments `RC-QA0001/2` (and a throw-away class, student and challan on Apex's empty second campus) and removes them in `finally`.

## Open / pending
- Migration `202612240002` is applied to the LOCAL DB only. Staging/prod: needs the user's go-ahead; apply before the code.
- Seen once on a first run after a code change: the mock login landed on the Executive dashboard instead of the accountant (same thing hit a syllabus script once). 20/20 clean logins and 4 clean reruns afterwards; looks dev-server related (compile or hot reload), not reproduced. Re-check if it comes back.
- Not run: ACC-PROOF-011 (real 3-4 MB phone screenshot in Supabase mode), `qa:api` matrix, controls sweep.
- Parent upload / reject-with-reason: deferred, not requested.

## Final review (fresh agent, code reading only) and what was done
- **Important, fixed:** one storage file could be attached to two payments, so removing one proof deleted the other's file. Now a unique partial index on `fee_payments.proof_path` (migration `202612240002`, still local-only so edited in place) plus a 409 in the route. Tests: live check ("same file cannot be attached to a second payment", RED then GREEN) and `payment_proof_check.sql` (g).
- **Deferred minors (not fixed):**
  1. `storage.remove` results are ignored on replace/remove (an orphan file, never a dangling pointer).
  2. If the attach POST fails after a successful upload, the uploaded file is orphaned (private bucket; space only).
  3. Mock mode "Open PDF" uses a `data:` URL that Chrome blocks in a new tab (Supabase mode uses https signed URLs and works).
  4. The pay form's warning toast drops the real error text.
  5. Two simultaneous attaches to one receipt could orphan one file (make the update conditional on the old `proof_path`).
  6. The existence check uses fuzzy `list({search})`; harmless with server-generated names.
  7. No test for "POST fails after a successful upload".
