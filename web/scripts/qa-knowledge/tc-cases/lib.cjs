// Teacher runners: School Admin helpers pointed at the Teacher fixture school (seed.cjs). LOCAL DB ONLY.
process.env.QA_SLUG = 'qa-teacher';
const fs = require('fs'), path = require('path');
const K = require('../ad-cases/lib.cjs');
const F = JSON.parse(fs.readFileSync(path.join(K.OUT, 'fixture.json'), 'utf8'));
const { createClient } = require(path.join(K.L.WEB, 'node_modules/@supabase/supabase-js'));
const pkt = (off = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(Date.now() + off * 864e5));
const hm = (offMin = 0) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now() + offMin * 6e4));
const email = (k) => F.u[k].email;
const as = (k, opts = {}) => K.session(email(k), k === 'x' ? { slug: 'qa-teacher2', ...opts } : opts);
/** A direct database client signed in with the user's own password: what row policies alone allow. */
async function db(k) { const c = createClient(K.L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); K.must(await c.auth.signInWithPassword({ email: email(k), password: K.L.TP }), 'db sign in ' + k); return c; }
const row = async (table, match) => K.must(await K.sb.from(table).select('*').match(match), table);
module.exports = { ...K, F, pkt, hm, email, as, db, row };
