// Records the exact login error message for each failure case (toast on login pages is the legacy Tailwind toast container z-[150]).
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW); const { ok, bad, info } = L;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const t = async (path_, e, pw) => { const c = await b.newContext(); const p = await c.newPage(); await p.goto(L.APP + path_, { waitUntil: 'networkidle' }).catch(() => {});
    for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', e); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === e) break; }
    await p.fill('input[type=password]', pw); await p.keyboard.press('Enter'); let m = '';
    for (let i = 0; i < 10 && !m; i++) { await p.waitForTimeout(400); m = await p.evaluate(() => { const e = document.querySelector('[class*="z-[150]"]'); return e ? e.innerText.trim().replace(/\s+/g, ' ') : ''; }); }
    const u = p.url(); await c.close(); return { m, u }; };
  const SAE = process.env.QA_SUPERADMIN_EMAIL, SAP = process.env.QA_SUPERADMIN_PASSWORD;
  const w = await t('/login', SAE, 'WrongPass!123'); info('login-msg', `wrong password: "${w.m}"`);
  const u = await t('/login', 'qa-test-nobody@ilmchain.test', 'WrongPass!123'); (u.m === w.m && w.m ? ok : bad)('login-msg', `unknown email message equals wrong-password message ("${u.m}")`);
  const e = await t('/login', '', ''); info('login-msg', `empty fields: "${e.m}" url ${e.u}`); (e.m ? ok : bad)('login-msg', 'empty fields show a message');
  info('login-msg', `bad email format: "${(await t('/login', 'not-an-email', 'x')).m}"`);
  info('login-msg', `short password: "${(await t('/login', SAE, 'x')).m}"`);
  info('login-msg', `parent on SA login: "${(await t('/login', 'qa-test-parent@ilmchain.test', L.TP)).m}"`);
  info('login-msg', `SA on school login: "${(await t('/qa-test-school-one/login', SAE, SAP)).m}"`);
  info('login-msg', `inactive admin: "${(await t('/qa-test-school-one/login', 'qa-test-admin-inactive@ilmchain.test', L.TP)).m}"`);
  info('login-msg', `inactive SA: "${(await t('/login', 'qa-test-sa-inactive@ilmchain.test', L.TP)).m}"`);
  info('login-msg', `admin of school one on school three: "${(await t('/qa-test-school-three/login', 'qa-test-admin@ilmchain.test', L.TP)).m}"`);
  const emj = await t('/login', "' OR 1=1 --@x.com", "' OR '1'='1"); info('login-msg', `sqli-ish: "${emj.m}"`);
  await b.close();
})();
