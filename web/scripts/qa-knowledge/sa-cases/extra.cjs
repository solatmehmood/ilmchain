const WEB=require('path').resolve(__dirname,'../../..'); const OUT=process.env.SA_OUT||__dirname;
const pickv=async(loc,re)=>{await loc.first().click(); const pg=loc.page(); await pg.locator('.ss-list:visible .ss-opt-lbl').filter({hasText:re}).first().click(); await pg.waitForTimeout(500);};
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

  const fs=require('fs'); const R={}; const rec=(id,ok,note)=>{R[id]={ok,note:ok?'':String(typeof note==='string'?note:JSON.stringify(note)).slice(0,200)}; console.log((ok?'PASS ':'FAIL ')+id+(ok?'':' '+R[id].note)); fs.writeFileSync(OUT+'/results-extra.json',JSON.stringify(R,null,1));};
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

  let A,B,campusA,adminE,adm;
  const q1=()=>page.locator('body').innerText().then(t=>t.replace(/\s+/g,' '));
  const dl=async(btn)=>{const [d]=await Promise.all([page.waitForEvent('download',{timeout:15000}),page.locator(btn).first().click()]); return fs.readFileSync(await d.path(),'utf8');};
  let E;
  await step('rev',async()=>{ E=await mk('rv'); const p=await api('POST',`/api/super-admin/schools/${E.row.id}`,{action:'mark_paid',due:(E.row.trial_ends_at||E.row.next_invoice_date),amount_pkr:777000,method:'Cash',reference:'QA-REV-'+stamp,paid_on:today,proof:null});
    await go('/super-admin/revenue'); const t=await q1(); const csv=await dl('button:has-text("Export Report")').catch(e=>''); 
    rec('SA-REV-02',p.s<300&&csv.includes(E.name)&&csv.includes('777000')&&!/No payments recorded/.test(t),{s:p.s,j:p.j,csv:csv.slice(0,150)});
    const st=page.locator('[aria-label="Filter payment status"]'); await pickv(st,/^\s*unpaid/i); await sleep(800); const u=await dl('button:has-text("Export Report")').catch(()=>''); await pickv(st,/^\s*paid/i); await sleep(800); const pd=await dl('button:has-text("Export Report")').catch(()=>'');
    rec('SA-REV-03',!u.includes(E.name)&&pd.includes(E.name)&&/MoM revenue change/i.test(t),'status filter'); await page.screenshot({path:OUT+'/revenue.png',fullPage:true}); });
  await step('deleted',async()=>{ const G=await mk('dz'); await api('DELETE',`/api/super-admin/schools/${G.row.id}`,{reason:'qa',confirmName:G.name}); await go('/super-admin/deleted');
    await page.fill('input[aria-label="Search deleted schools"]',G.name); await sleep(500); const n=await page.locator('tr.tr-deleted').count(); await page.fill('input[aria-label="Search deleted schools"]','zzzz-none'); await sleep(500); const z=await page.locator('tr.tr-deleted').count();
    rec('SA-DEL-09',n===1&&z===0,{n,z}); await page.fill('input[aria-label="Search deleted schools"]',''); const csv=await dl('button:has-text("Export")'); rec('SA-DEL-10',csv.includes(G.name),csv.slice(0,150)); });
  await step('bell',async()=>{ const H=await mk('bl'); await sb.from('schools').update({next_invoice_date:day(-2)}).eq('id',H.row.id); await go('/super-admin');
    await page.locator('[aria-label*="otification" i]').first().click(); await sleep(800); const it=page.getByText(`${H.name} — Payment Overdue`).first(); const has=await it.count(); if(has) await it.click(); await sleep(2500);
    rec('SA-NOTIF-01',has>0&&/schools\?open=/.test(page.url())&&(await q1()).includes(H.name),{has,url:page.url()});
    await go('/super-admin'); await page.keyboard.press('Control+k'); await sleep(500); await page.keyboard.type(H.name); await sleep(600); await page.keyboard.press('Enter'); await sleep(2500);
    rec('SA-SEARCH-01',/schools\?open=/.test(page.url()),page.url()); });
  await step('avatar',async()=>{ await go('/super-admin/settings'); const png=await page.screenshot({clip:{x:0,y:0,width:200,height:200}}); await page.setInputFiles('.sg-account-col input[type=file]',{name:'a.png',mimeType:'image/png',buffer:png}); await sleep(1500);
    await page.fill('input[placeholder="+92 300 000 0000"]','+92 300 1234567'); await page.locator('.sg-account-col button.btn-primary').first().click(); await sleep(3000); await page.reload(); await sleep(4000);
    const a=(await one('profiles','avatar_url','id',saId)).avatar_url; rec('SA-SET-03',!!a&&a.startsWith('data:image/'),String(a).slice(0,60)); });
  await step('two',async()=>{ const I=await mk('tw'); const [a,b2]=await Promise.all([api('PATCH',`/api/super-admin/schools/${I.row.id}`,{city:'Karachi'}),api('PATCH',`/api/super-admin/schools/${I.row.id}`,{monthly_fee_pkr:9100})]);
    const r=await one('schools','city,monthly_fee_pkr','id',I.row.id); rec('SA-EDIT-10',a.s===200&&b2.s===200&&r.city==='Karachi'&&r.monthly_fee_pkr===9100,r); });
  await step('rls',async()=>{ const {createClient}=require(WEB+'/node_modules/@supabase/supabase-js'); const c=(await sb.from('campuses').select('id').eq('school_id',E.row.id).limit(1).single()).data.id; const bad=[];
    for(const role of ['group','admin','accountant']){ const e=await user(role,E.row.id,role==='group'?null:c,'rls'+role); const cl=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{persistSession:false}}); const s=await cl.auth.signInWithPassword({email:e,password:L.TP}); if(s.error){bad.push(role+' signin');continue;}
      for(const t of ['school_payments','platform_settings']){ const r=await cl.from(t).select('*').limit(1); if(r.data?.length) bad.push(role+' read '+t); }
      const w=await cl.from('school_payments').insert({school_id:E.row.id,school_name:E.name,amount_pkr:1,method:'Cash',paid_on:today,period_due:today,next_due:today}); if(!w.error) bad.push(role+' insert payment');
      await cl.from('schools').update({status:'Trial',monthly_fee_pkr:1,next_invoice_date:day(400)}).eq('id',E.row.id); const now=await one('schools','status,monthly_fee_pkr','id',E.row.id); if(now.monthly_fee_pkr===1||now.status==='Trial') bad.push(role+' changed billing'); }
    rec('SA-AUTH-08',bad.length===0,bad); });
  await step('head768',async()=>{ await page.setViewportSize({width:768,height:900}); await go('/super-admin/settings'); await page.screenshot({path:OUT+'/set-768.png'}); await page.setViewportSize({width:1440,height:900}); });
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
