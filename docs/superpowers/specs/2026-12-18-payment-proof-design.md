# Payment proof screenshot (accountant upload) — short design

Date: 2026-12-18 · Branch: `feat/payment-proof-upload` · Status: awaiting approval

## Intent
When the accountant records a fee payment, they can attach a screenshot (bank/JazzCash/Easypaisa transfer) as proof. Payment stays manual: the accountant verifies the money and records it. User decision 2026-12-18: accountant uploads, not the parent. Parent upload and a reject flow are out of scope.

## Goals
- Attach one image/PDF to a payment in the Record Payment drawer (optional).
- View it later from the payment/receipt screen (accountant, campus admin, group).
- Private storage, tenant- and campus-scoped, size/MIME/magic-byte checked.

## Non-goals / anti-goals
- No auto-confirm, no OCR, no gateway, no parent upload, no status change from an upload.
- Must not let one campus read another's proofs.

## Approaches
1. **Reuse the existing `receipts` bucket + `proof_path` column on `fee_payments`** (chosen). The bucket, accountant write policy, tenant read policy and `/api/storage/upload` rules already exist (500 KB, WebP/JPG/PNG/PDF). Needs one nullable column and a signed-URL read.
2. New `payment_proofs` table with many files per payment: more flexible, more UI; not needed for one screenshot.
3. New `payment-proofs` bucket: duplicates policies already in `receipts`.

## Design
- Migration: `alter table fee_payments add column proof_path text` (nullable, additive, old code unaffected).
- Upload: browser compresses to WebP (existing helper), posts to `/api/storage/upload` bucket `receipts`; the returned `path` is sent with the payment POST and stored in `proof_path`. Server checks the path starts with `<school_id>/<campus_id>/`.
- Read: `GET /api/accountant/payments/proof?paymentId=` returns a 5-minute signed URL after an RLS-scoped lookup. Roles accountant, admin, group.
- UI: file picker with preview in the pay drawer; "Proof" button on the payment row/receipt preview opens it. Mock mode keeps the image as a data URL in localStorage.
- Tests: size/MIME/signature rejection, cross-campus path rejection, other-campus read denied, payment saves without proof, UI cases in `docs/qa-cases/accountant/`.

## Left to the builder
Exact component placement, copy, compression settings.
