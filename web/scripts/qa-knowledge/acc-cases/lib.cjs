// Shared helpers for the Accountant case runners. LOCAL DB ONLY (sa-lib guard). Throwaway school: qa-acc (seed.cjs / cleanup.cjs).
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const A = require('../ad-cases/lib.cjs');
const SLUG = 'qa-acc';
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const state = () => JSON.parse(fs.readFileSync(path.join(L.OUT, 'acc.json'), 'utf8'));
// The dev server can take over 30s to answer a first sign-in: try again before failing.
const session = async (email, o = {}) => { for (let i = 1; ; i++) { try { return await A.session(email, { slug: SLUG, ...o }); } catch (e) { if (i === 3) throw e; console.log('sign-in retry', i); } } };
// Visible input of a design dropdown, found by the field name (the name sits on a hidden input).
const dd = (p, scope, name) => p.locator(`${scope} .ss-wrap:has(> input[name="${name}"]) .ss-input`);
module.exports = { dd, ...A, L, sb, must, state, session, SLUG };
