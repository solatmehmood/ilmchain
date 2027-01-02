// Day 3: School Admin answers the van complaint; the parent reads the reply.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-reply');
const REPLY = 'We have spoken to the driver. The van will now start ten minutes earlier from Monday.';
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  for (const [admin, parent, slug] of [['A_ADMIN1', 'A1_P1', 'crescent-model'], ['B_ADMIN1', 'B1_P1', 'margalla-heights'], ['D_ADMIN1', 'D1_P1', 'green-valley']].filter(x => !process.env.ONLY || x[0].startsWith(process.env.ONLY))) {
    const open = async key => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { ctx, p: r.page }; };
    try {
      const me = (await s.from('profiles').select('school_id').eq('email', u[admin + '_EMAIL']).single()).data;
      const issue = async () => (await s.from('issues').select('status,official_response').eq('school_id', me.school_id).eq('subject', 'School van arrives late').single()).data;
      if (!(await issue()).official_response) {
        const { ctx, p } = await open(admin); await p.goto(g.app + '/admin/complaints', { waitUntil: 'networkidle' }); await wait(3500);
        await p.getByRole('button', { name: 'View and reply' }).first().click(); await wait(1500);
        await p.locator('#sg-adm-iss-reply').fill(REPLY); await p.locator('.drawer.open').getByRole('button', { name: /Save And Update/i }).click(); await wait(5000); await ctx.close();
      }
      const i = await issue(); const { ctx, p } = await open(parent); await p.goto(g.app + '/parent/complaints', { waitUntil: 'networkidle' }); await wait(3500);
      await p.getByText('School van arrives late').first().click(); await wait(1500); const t = await p.locator('body').innerText(); await shot(p, `d3-${parent}-reply`); await ctx.close();
      L.log(t.includes(REPLY) ? 'PASS' : 'FAIL', 'd3-reply', `${admin}: status ${i.status}, parent ${parent} sees reply ${t.includes(REPLY)}`);
    } catch (e) { L.log('FAIL', 'd3-reply', `${admin}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
  }
  await b.close();
})();
