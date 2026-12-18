# Payment Proof Screenshot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Accountant can attach one screenshot/PDF to a recorded fee payment and view it later.

**Architecture:** Reuse private `receipts` bucket and `/api/storage/upload` (already accountant/admin write, campus-scoped path `<school>/<campus>/<file>`). New nullable `fee_payments.proof_path`. One new route `/api/accountant/payments/proof` (POST attach, GET signed URL) keyed by `receipt_no` (unique per school, already the client-visible id). Mock mode keeps the image as a data URL on the in-memory payment.

**Tech Stack:** Next.js 15 API routes, Supabase Postgres + Storage, existing `compressImageFile`, `node --test`, Playwright (system Chrome).

**Spec:** `docs/superpowers/specs/2026-12-18-payment-proof-design.md`

## Global Constraints
- Additive migration only; old app code must keep working. Name `supabase/migrations/202612240002_payment_proof.sql`, local DB only (no staging/prod without asking).
- Payment status is never changed by an upload. Proof is optional.
- Formats WebP/JPG/PNG/PDF, max 500 KB after compression (bucket limit). Images compressed in browser with preset `voucher-receipt`; PDFs must already be under 500 KB.
- Roles: attach = accountant, admin (own campus); view = accountant, admin, group. Parent and teacher: 403.
- UI follows the shared kit (`DesignDrawer`, `Field`, `FormError`, toasts); new colours only from the palette file (`npm run lint:tokens`).
- English UI copy, Title Case headings like the rest of the accountant module.

## Review Focus
- Path belonging to another campus/school attached to a payment → rejected (400/403), not stored.
- Attaching a proof to a payment of another campus → 404.
- Re-attaching replaces the proof; the old object is deleted (no orphan files).
- Payment saves normally when the upload fails or no file is chosen (proof is best-effort, payment never lost).
- 0-byte, oversize, wrong-MIME and renamed-extension (bad magic bytes) files rejected with a plain message.

---

### Task 1: Migration + types + API mapping
**Files:** Create `supabase/migrations/202612240002_payment_proof.sql`, `web/scripts/sql/payment_proof_check.sql`. Modify `web/src/lib/types/domain.ts` (`FeePayment`), `web/src/lib/services/accountantApi.ts` (payment mapping ~line 188).
**Interfaces:** Produces `FeePayment.proofPath?: string` (storage path in DB mode, data URL in mock mode); `fee_payments.proof_path text null`.
- [ ] Write `payment_proof_check.sql` (transactional, rolled back): column exists and is nullable; an existing payment row still selects with `proof_path` null; the accountant of campus A updating `proof_path` on a campus-B payment affects 0 rows (use the same role-impersonation pattern as `syllabus_timetable_check.sql`). Run it → FAIL (column missing).
- [ ] Migration: `alter table public.fee_payments add column if not exists proof_path text;` plus a check that the value starts with `school_id/campus_id/` (`check (proof_path is null or proof_path like school_id::text || '/' || campus_id::text || '/%')`). Note: direct writes to `fee_payments` are already revoked for clients; only the service-side route writes it.
- [ ] Add `proofPath?: string` to `FeePayment`; map `x.proof_path` in `accountantApi.ts`.
- [ ] Apply to local DB (`docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < …`), re-run check → `OK`; `npx tsc --noEmit` clean for `src/`.
- [ ] Commit.

### Task 2: Proof API route
**Files:** Create `web/src/app/api/accountant/payments/proof/route.ts`, `web/src/lib/services/paymentProof.ts` (pure validators), `web/src/lib/services/paymentProof.test.ts`.
**Interfaces:** `validateProofPath(path: string, schoolId: string, campusId: string): boolean` (true only for `<schoolId>/<campusId>/<name>.(webp|jpg|png|pdf)`, no `..`, no extra slashes). Route: `POST {receipt_no, path}` → `{ok:true}`; `GET ?receiptNo=` → `{url, expiresInSec:300}` or `{url:null}`; `DELETE ?receiptNo=` removes proof and object.
- [ ] Test first (`node --test`): `validateProofPath` accepts the good path; rejects other campus, other school, `../`, nested folder, `.exe`, empty string, uppercase UUID mismatch. Run → FAIL.
- [ ] Implement `validateProofPath` → tests PASS.
- [ ] Route with `requireApiAuth` (POST/DELETE accountant+admin, `requireWritable`, feature `fees`; GET also group). Look the payment up by `school_id` + `receipt_no` (+ campus for non-group), 404 if absent. POST: validate path, confirm the object exists via storage `list`/`createSignedUrl`, update `proof_path`, delete the previous object when replaced. GET: `createSignedUrl(path, 300)`. Mock mode: `{mode:"mock"}`.
- [ ] Extend `web/scripts/qa-knowledge/` live check `payment-proof-live-check.cjs` (pattern of `schedule-live-check.cjs`, QA-prefixed data cleaned in `finally`): attach own-campus file ok; other-campus path 400; unknown receipt 404; parent 403; anonymous 401; replace deletes old object; 0-byte, 600 KB, text-renamed-to-png (via `/api/storage/upload`) all 400; GET returns a URL that serves the bytes; group GET ok, group POST 403.
- [ ] Run live check against `npm run dev:local` → all PASS. Commit.

### Task 3: Store + API client
**Files:** Modify `web/src/lib/services/accountantApi.ts`, `web/src/lib/services/accountantStore.tsx`.
**Interfaces:** Consumes Task 2 route. Produces `apiAttachProof(receiptNo, file: File): Promise<string>` (compress → `/api/storage/upload` bucket `receipts` → POST proof), `apiProofUrl(receiptNo): Promise<string|null>`; store `attachProof(receiptId: string, file: File): Promise<void>` and `proofUrl(receiptId: string): Promise<string|null>`. Mock: compress to data URL and set `proofPath` on the payment; `proofUrl` returns it.
- [ ] Implement; `recordPayment` is unchanged (attach is a separate call so a failed upload never loses the payment).
- [ ] `tsc` clean. Commit.

### Task 4: Pay drawer + receipt viewing UI
**Files:** Modify `web/src/components/accountant/AccountantOverlays.tsx` (`PayForm`, `ReceiptModal`), `web/src/components/accountant/FeesChallansView.tsx` or the payments list where receipts are opened (a "Proof" indicator), `web/scripts/design-qa/roles.cjs` only if a new page is added (not expected).
**Interfaces:** Consumes `attachProof`, `proofUrl` (Task 3).
- [ ] `PayForm`: optional file field "Payment proof (optional)" (accept `image/*,application/pdf`), shows file name + small preview, remove button; inline error for >10 MB raw, wrong type. After `recordPayment` resolves, if a file is chosen call `attachProof`; on failure show toast "Payment saved, but the proof could not be uploaded. Add it from the receipt." and still open the receipt.
- [ ] `ReceiptModal`: "Payment proof" row: "View proof" (opens image in a lightbox/new tab via signed URL, PDFs in a new tab) or "Add proof" (file picker) when none; "Replace" / "Remove" when present. Hidden when printing.
- [ ] Browser check in mock mode via a new `web/scripts/qa-knowledge/payment-proof-ui-check.cjs` (pattern `schedule-ui-check.cjs`): record payment with a PNG fixture → receipt shows "View proof"; record without file → no proof, payment saved; add proof later; replace; remove; oversize file → error and drawer stays open; non-image → error; accountant logs, 0 console errors. Run → all PASS.
- [ ] `npm run lint:tokens`, `layout-audit.cjs` on `/accountant/challans` at 375/1280/1920 → 0 findings. Commit.

### Task 5: Docs, QA cases, handoff
**Files:** Create `docs/qa-cases/accountant/payment-proof.md` (cases ACC-PROOF-001… matching the check names, status `verified` once run), `docs/progress/payment-proof.md`; modify `docs/modules/accountant.md`, `docs/KNOWN_ISSUES.md` (migration pending staging/prod), `docs/ARCHITECTURE.md`; update memory `fee-payment-manual.md` (accountant upload built, parent upload still out).
- [ ] Write docs; run the whole set once more (unit, SQL check, live check, UI check); record results in the progress file. Commit.
