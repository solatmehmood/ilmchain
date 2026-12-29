const WEB=require('path').resolve(__dirname,'../../..'); const OUT=process.env.SA_OUT||__dirname;
const L={...require(WEB+'/scripts/qa-knowledge/sa-lib.cjs'),APP:'http://localhost:3012'}; const {chromium}=require(L.PW);
const stamp=Date.now().toString(36), sleep=ms=>new Promise(r=>setTimeout(r,ms)); const day=n=>{const d=new Date(Date.now()+n*864e5);return d.toLocaleDateString('en-CA',{timeZone:'Asia/Karachi'})};
let saId; const made=[]; const users=[]; let keep, t0;
(async()=>{
  const email=`qa-sa-${stamp}@gmail.com`; const {data:u}=await L.sb.auth.admin.createUser({email,password:L.TP,email_confirm:true}); saId=u.user.id;
  await L.sb.from('profiles').insert({id:saId,role:'superadmin',full_name:'QA Probe',email,is_active:true,must_change_password:false});
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}); const page=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  const api=(m,url,body)=>page.evaluate(async([m,url,body])=>{const r=await fetch(url,{method:m,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>null)}},[m,url,body]);
  await page.goto(L.APP+'/login'); await page.fill('input[type=email]',email); await page.fill('input[type=password]',L.TP); await page.keyboard.press('Enter'); await page.waitForURL(/super-admin/,{timeout:90000});
  const say=()=>{};

  const fs=require('fs'); const R={}; const rec=(id,ok,note)=>{R[id]={ok,note:ok?'':String(typeof note==="string"?note:JSON.stringify(note)).slice(0,2500)}; console.log((ok?'PASS ':'FAIL ')+id+(ok?'':' '+R[id].note)); fs.writeFileSync(OUT+'/results2.json',JSON.stringify(R,null,1));};
  const step=async(n,f)=>{try{await f()}catch(e){console.log('STEP ERROR',n,e.message.split('\n')[0])}};
  const M=OUT+'/mail.jsonl'; fs.writeFileSync(M,''); const mails=(to)=>fs.readFileSync(M,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(m=>m.to[0].email===to);
  t0=new Date().toISOString();
  const txt=async(sel)=>(await page.locator(sel).first().innerText()).replace(/\s+/g,' ');
  const go=async(p)=>{await page.goto(L.APP+p); await sleep(4000);};
  const sb=L.sb; const one=async(t,c,m,v)=>(await sb.from(t).select(c).eq(m,v).single()).data;
  const mk=async(tag,extra={})=>{const name=`QA-Run ${tag} ${stamp}`,slug=`qa-run-${tag}-${stamp}`,pe=`qa-${tag}-${stamp}@gmail.com`; const r=await api('POST','/api/super-admin/schools',{name,slug,city:'Lahore',principalEmail:pe,monthlyFeePKR:5000,billingCycle:'monthly',status:'Active',campusCount:1,...extra}); const row=(await sb.from('schools').select('*').eq('slug',slug).maybeSingle()).data; if(row) made.push(row); return {r,row,name,slug,pe};};
  const user=async(role,sid,cid,tag)=>{const e=`qa-${tag}-${stamp}@gmail.com`; const au=(await sb.auth.admin.createUser({email:e,password:L.TP,email_confirm:true})).data.user; users.push(au.id); await sb.from('profiles').insert({id:au.id,role,school_id:sid,campus_id:cid,full_name:tag,email:e,is_active:true,must_change_password:false}); return e;};
  const signIn=async(slug,e,pw=L.TP)=>{const q=await (await b.newContext({viewport:{width:1440,height:900}})).newPage(); await q.goto(L.APP+(slug?`/${slug}/login`:'/login')); await sleep(1500); if(!(await q.locator('input[type=email]').count())) return q; await q.fill('input[type=email]',e); await q.fill('input[type=password]',pw); await q.keyboard.press('Enter'); await sleep(6000); return q;};
  const path=q=>new URL(q.url()).pathname; const st=(q,m,u,body)=>q.evaluate(async([m,u,body])=>(await fetch(u,{method:m,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})).status,[m,u,body]);
  const today=day(0); const addM=(n)=>{const d=new Date(today+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); return d.toISOString().slice(0,10)};

  

  let A,B;
  await step('seed',async()=>{ A=await mk('a',{campusCount:2}); B=await mk('b',{billingCycle:'yearly',monthlyFeePKR:60000}); });
  await step('overview',async()=>{
    await sb.from('schools').update({status:'Active',next_invoice_date:day(20)}).in('id',[A.row.id,B.row.id]);
    const live=async()=>{const all=(await sb.from('schools').select('id,status,monthly_fee_pkr,billing_cycle,next_invoice_date').is('deleted_at',null)).data; const ids=new Set(all.map(x=>x.id));
      const studs=(await sb.from('students').select('id',{count:'exact',head:true}).eq('is_active',true).in('school_id',[...ids])).count; const camps=(await sb.from('campuses').select('school_id')).data.filter(x=>ids.has(x.school_id)).length;
      const paying=all.filter(x=>x.status==='Active'&&x.next_invoice_date>=today); const mrr=Math.round(paying.reduce((n,x)=>n+(x.billing_cycle==='yearly'?x.monthly_fee_pkr/12:x.monthly_fee_pkr),0)); return {n:all.length,studs,camps,mrr:mrr.toLocaleString('en-US')};};
    const e=await live(); await go('/super-admin'); let t=await txt('main');
    rec('SA-OVW-01',t.includes(`Registered Schools ${e.n} `)&&t.includes(`Total Students ${e.studs.toLocaleString('en-US')} `)&&t.includes(`${e.camps} campuses`),[e,t.slice(0,300)]);
    rec('SA-OVW-02',t.includes(`Monthly Revenue (MRR) PKR ${e.mrr} `),[e.mrr,t.slice(150,450)]);
    await sb.from('schools').update({status:'Locked'}).eq('id',A.row.id); await sb.from('schools').update({status:'Trial',trial_ends_at:day(10),next_invoice_date:day(10)}).eq('id',B.row.id);
    const e2=await live(); await go('/super-admin'); t=await txt('main'); rec('SA-OVW-03',t.includes(`Monthly Revenue (MRR) PKR ${e2.mrr} `)&&t.includes(`Monthly average: PKR ${e2.mrr}`),[e2.mrr,t]);
    const lr=await txt(`main tr:has-text("${A.name}")`), all=(await page.locator('body').innerText()).replace(/\s+/g,' '); rec('SA-OVW-09',/Locked/.test(lr)&&!/Expired|overdue/i.test(lr)&&all.includes(`${A.name} — Locked`),[lr,all.slice(0,400)]);
    await sb.from('schools').update({status:'Active',trial_ends_at:null,next_invoice_date:day(20)}).in('id',[A.row.id,B.row.id]);
  });
  await step('ui04',async()=>{
    await page.route('**/api/super-admin/schools**',r=>r.fulfill({status:500,contentType:'application/json',body:'{"error":"x"}'})); await go('/super-admin'); await sleep(3000); const e=(await page.locator('body').innerText()).replace(/\s+/g,' '); rec('SA-UI-04',/Could Not Load Data/i.test(e)&&/Try Again/i.test(e),e.slice(0,300)); await page.unroute('**/api/super-admin/schools**');
    await page.route('**/api/super-admin/schools**',r=>r.fulfill({status:200,contentType:'application/json',body:'{"ok":true,"schools":[]}'})); const n=errs.length; await go('/super-admin'); await sleep(3000); const em=(await page.locator('body').innerText()).replace(/\s+/g,' '); rec('SA-OVW-06',/Registered Schools 0/i.test(em)&&errs.length===n,em.slice(250,900)); await page.unroute('**/api/super-admin/schools**');
  });
  await step('edit03',async()=>{ await go(`/super-admin/schools?open=${A.row.id}`); await page.locator('.drawer.open button:has-text("Edit")').first().click(); await sleep(1500); const d=await page.locator('#edit-save').isDisabled(); const spin=await page.locator('#edit-save').evaluate(e=>getComputedStyle(e,'::after').content); rec('SA-EDIT-03',d&&(spin==='none'||spin==='normal'),[d,spin]); });
  await step('add13',async()=>{ await go('/super-admin/schools'); await page.locator('main button:has-text("Add School")').first().click(); await sleep(1500); await page.locator('.drawer.open input[type=text]').first().fill('QA discard'); await page.keyboard.press('Escape'); await sleep(1000); const t=await page.locator('body').innerText(); rec('SA-ADD-13',/discard/i.test(t),t.slice(-200)); });
  await step('feat03',async()=>{ await go('/super-admin/features'); await page.locator("main button",{hasText:A.name}).first().click({timeout:5000}).catch(async()=>console.log("PICK",(await page.locator("main").innerHTML()).slice(0,1500))); await sleep(1500);
    const flags=async()=>(await one('schools','features','id',A.row.id)).features;
    await page.locator('main button:has-text("Disable All")').click(); await sleep(800); await page.locator('button:has-text("Yes, Disable All")').click(); await sleep(3500); const off=await flags(); const onScreen=(await txt('main')).match(/(\d+) of (\d+) modules enabled/);
    await page.locator('main button:has-text("Enable All")').click(); await sleep(3500); const on=await flags(); const n=Object.values(off).filter(Boolean).length;
    rec('SA-FEAT-03',!!onScreen&&Number(onScreen[1])===n&&Object.values(on).every(Boolean),[onScreen?.[0],off]); });
  await step('set',async()=>{ await go('/super-admin/settings'); const r=(await api('PATCH','/api/auth/me',{name:'QA Renamed',phone:'03001234567'})).s; await go('/super-admin/settings'); const v=[await page.inputValue('#sg-prof-name'),await page.inputValue('#sg-prof-phone')]; rec('SA-SET-01',r===200&&v[0]==='QA Renamed'&&v[1].replace(/\D/g,'').endsWith('3001234567'),[r,v]);
    const other=await signIn('',email); const np='QaTest!Pass2027y'; const c=(await api('POST','/api/auth/password',{currentPassword:L.TP,newPassword:np})).s; await sleep(6000); const otherApi=await st(other,'GET','/api/super-admin/schools'); await other.context().close();
    const old=await signIn('',email,L.TP), neu=await signIn('',email,np); rec('SA-SET-02',c===200&&/login/.test(path(old))&&path(neu).startsWith('/super-admin')&&[401,403].includes(otherApi),[c,path(old),path(neu),otherApi]); await old.context().close(); await neu.context().close(); });
  console.log('page errors',errs.slice(0,5)); await b.close();
})().catch(e=>console.log('PROBE ERROR',e.message.split('\n')[0])).finally(async()=>{
  if(keep===undefined){} 
  for(const s of made){ await L.sb.from('school_payments').delete().eq('school_name',s.name); await L.sb.from('school_payments').delete().eq('school_id',s.id); const ps=(await L.sb.from('profiles').select('id').eq('school_id',s.id)).data||[]; for(const p of ps) users.push(p.id); await L.sb.from('schools').delete().eq('id',s.id); }
  await L.sb.from('school_payments').delete().like('school_name',`QA-Run %${stamp}%`);
  for(const u of [saId,...users]) if(u) await L.sb.auth.admin.deleteUser(u).catch(()=>{});
  for(const u of [saId,...users]) if(u) await L.sb.from('profiles').delete().eq('id',u);
  for(const s of made) await L.sb.from('platform_settings').delete().like('key',`%${s.id}%`);
  if(t0) await L.sb.from('notification_logs').delete().like('event_type','billing_%').gte('created_at',t0);
  console.log('cleanup left =',(await L.sb.from('schools').select('id').like('name',`QA-Run %${stamp}%`)).data.length);
});
