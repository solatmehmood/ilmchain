const WEB=require('path').resolve(__dirname,'../../..'); const OUT=process.env.SA_OUT||__dirname;
const L={...require(WEB+'/scripts/qa-knowledge/sa-lib.cjs'),APP:'http://localhost:3012'}; const {chromium}=require(L.PW);
const stamp=Date.now().toString(36), sleep=ms=>new Promise(r=>setTimeout(r,ms)); const day=n=>{const d=new Date(Date.now()+n*864e5);return d.toLocaleDateString('en-CA',{timeZone:'Asia/Karachi'})};
let saId; const made=[]; let keep, t0;
(async()=>{
  const email=`qa-sa-${stamp}@gmail.com`; const {data:u}=await L.sb.auth.admin.createUser({email,password:L.TP,email_confirm:true}); saId=u.user.id;
  await L.sb.from('profiles').insert({id:saId,role:'superadmin',full_name:'QA Probe',email,is_active:true,must_change_password:false});
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'}); const page=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  const api=(m,url,body)=>page.evaluate(async([m,url,body])=>{const r=await fetch(url,{method:m,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return {s:r.status,j:await r.json().catch(()=>null)}},[m,url,body]);
  await page.goto(L.APP+'/login'); await page.fill('input[type=email]',email); await page.fill('input[type=password]',L.TP); await page.keyboard.press('Enter'); await page.waitForURL(/super-admin/,{timeout:90000});
  const say=(k,v)=>console.log(k.padEnd(30),typeof v==='string'?v:JSON.stringify(v));
  const name=`QA-Audit rule ${stamp}`, slug='qa-audit-rule-'+stamp; const c=await api('POST','/api/super-admin/schools',{name,slug,city:'Lahore',principalEmail:`qa-r-${stamp}@gmail.com`,monthlyFeePKR:5000,billingCycle:'monthly',status:'Active',campusCount:1,campusMode:'single'}); say('create',c.s);
  const {data:sch}=await L.sb.from('schools').select('id').eq('name',name).single(); const id=sch.id; made.push(sch);
  const cp=(await L.sb.from('campuses').select('id').eq('school_id',id).limit(1).single()).data.id; const ae=`qa-adm-${stamp}@gmail.com`; const au=(await L.sb.auth.admin.createUser({email:ae,password:L.TP,email_confirm:true})).data.user; await L.sb.from('profiles').insert({id:au.id,role:'admin',school_id:id,campus_id:cp,full_name:'A',email:ae,is_active:true,must_change_password:false});
  const login=async()=>{ const q=await (await b.newContext({viewport:{width:1440,height:900}})).newPage(); await q.goto(L.APP+`/${slug}/login`); await q.fill('input[type=email]',ae); await q.fill('input[type=password]',L.TP); await q.keyboard.press('Enter'); await sleep(6000); return q; };
  const set=(n,st='Active',extra={})=>L.sb.from('schools').update({status:st,next_invoice_date:day(n),trial_ends_at:st==='Trial'?day(n):null,...extra}).eq('id',id);
  const row=async()=>(await L.sb.from('schools').select('status,next_invoice_date,trial_ends_at').eq('id',id).single()).data;
  const read=(q)=>q.evaluate(async()=>(await fetch('/api/admin/students/parent-logins')).status);
  const write=(q)=>q.evaluate(async()=>(await fetch('/api/admin/students',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status);
  const writable=async()=>(await L.sb.rpc('sg_is_school_writable',{target_school_id:id})).data;
  const cron=async(auth)=>{ const r=await fetch(L.APP+'/api/cron/billing-emails',{headers:auth?{Authorization:'Bearer '+auth}:{}}); return [r.status,(await r.json()).data]; };
  const logs=async()=>(await L.sb.from('notification_logs').select('event_type').eq('school_id',id).like('event_type','billing_%')).data.map(x=>x.event_type.slice(8)).sort().join(',')||'none';
  const fs=require('fs'); const M=OUT+'/mail.jsonl'; const before=(await L.sb.from('platform_settings').select('*').eq('key','billing_emails').maybeSingle()).data; keep=before; t0=new Date().toISOString();
  const get=async()=>(await api('GET','/api/super-admin/billing-emails')).j; const def=(await get()); say('get defaults',[def.settings?.remindDaysBefore??def.data?.settings?.remindDaysBefore]);
  const base=def.settings??def.data.settings; const save=(p)=>api('PATCH','/api/super-admin/billing-emails',{settings:{...base,...p}});
  say('bad days 0,15,2.5',[(await save({remindDaysBefore:0})).s,(await save({remindDaysBefore:15})).s,(await save({remindDaysBefore:2.5})).s]);
  say('bad address, empty subject',[(await save({replyTo:'x'})).s,(await save({senderEmail:'x'})).s,(await save({senderName:'a<b'})).s,(await save({emails:{...base.emails,before:{on:true,subject:'',body:'x'}}})).s]);
  const run=async()=>{fs.writeFileSync(M,''); const r=await cron('s3cret'); const mine=fs.readFileSync(M,'utf8').split('\n').filter(Boolean).map(JSON.parse).filter(m=>m.to[0].email===`qa-r-${stamp}@gmail.com`); return mine;};
  const clear=()=>L.sb.from('notification_logs').delete().eq('school_id',id);
  say('cron without secret',(await cron())[0]);
  await page.goto(L.APP+'/super-admin/billing'); await sleep(4000);
  const btn=()=>page.locator('main button[type=submit]'); say('no save button untouched',(await btn().count())===0);
  say('closed: inputs shown',await page.locator('main input, main textarea').count()); await page.screenshot({path:OUT+'/rule-closed.png',fullPage:true}); await page.click('[data-tab=sender]'); await page.fill('input[name=senderName]','QA Billing'); await page.fill('input[name=replyTo]','qa-reply@gmail.com'); await page.click('[data-tab=before]'); await page.fill('input[name=days]','3'); await page.fill('input[name=subject]','QA {{school_name}} due {{due_date}}'); await page.fill('textarea[name=body]','Pay {{amount}} or out on {{logout_date}}'); await btn().click(); await sleep(3000);
  await page.reload(); await sleep(4000); await page.click('[data-tab=sender]'); const sn=[await page.inputValue('input[name=senderName]'),await page.inputValue('input[name=replyTo]')]; await page.click('[data-tab=before]'); say('after reload',[await page.inputValue('input[name=days]'),...sn,await page.inputValue('input[name=subject]')]); await page.screenshot({path:OUT+'/rule.png',fullPage:true}); 0&&([await page.inputValue('input[name=days]'),await page.inputValue('input[name=senderName]'),await page.inputValue('input[name=replyTo]'),await page.inputValue('input[name=subject]')]);
  
  await set(4); await clear(); say('4 days before (set 3)',(await run()).length);
  await set(3); await clear(); const m=await run(); say('3 days before',m.map(x=>[x.sender,x.replyTo,x.subject,x.textContent])); say('second run',(await run()).length); say('log',await logs());
  await set(0); await clear(); say('due day, default off',(await run()).length);
  const em=(await get()); const cur=em.settings??em.data.settings; const all=Object.fromEntries(Object.entries(cur.emails).map(([k,v])=>[k,{...v,on:true}])); await save({...cur,emails:all});
  for(const [d,k] of [[0,'due'],[-1,'overdue'],[-6,'locked']]){ await set(d); await clear(); const x=await run(); say(`due ${d} on`,[x.length,x[0]?.subject,await logs(),(await run()).length]); }
  await save({...cur,emails:{...all,overdue:{...all.overdue,on:false}}}); await set(-1); await clear(); say('overdue off',(await run()).length);
  for(const w of [375,1440]){ await page.setViewportSize({width:w,height:900}); await sleep(800); say('sideways '+w,await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)); if(w===375) await page.screenshot({path:OUT+'/rule-375.png',fullPage:true}); }
  say('other roles',[(await (await (await b.newContext()).newPage()).request.get(L.APP+'/api/super-admin/billing-emails')).status()]);
  console.log('page errors',errs.slice(0,5)); await b.close();
})().catch(e=>console.log('PROBE ERROR',e.message.split('\n')[0])).finally(async()=>{
  if(t0){ if(keep) await L.sb.from('platform_settings').upsert(keep); else await L.sb.from('platform_settings').delete().eq('key','billing_emails'); await L.sb.from('notification_logs').delete().like('event_type','billing_%').gte('created_at',t0); }

  for(const s of made){ const us=(await L.sb.from('profiles').select('id').eq('school_id',s.id)).data||[]; await L.sb.from('schools').delete().eq('id',s.id); for(const x of us) await L.sb.auth.admin.deleteUser(x.id); await L.sb.from('platform_settings').delete().eq('key',`school_extra:${s.id}`); }
  await L.sb.from('profiles').delete().eq('id',saId); await L.sb.auth.admin.deleteUser(saId); console.log('cleanup left =',(await L.sb.from('schools').select('id').like('name',`%${stamp}`)).data.length); process.exit(0);
});
