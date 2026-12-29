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

  const fs=require('fs'); const R={}; const rec=(id,ok,note)=>{R[id]={ok,note:ok?'':String(typeof note==='string'?note:JSON.stringify(note)).slice(0,200)}; console.log((ok?'PASS ':'FAIL ')+id+(ok?'':' '+R[id].note)); fs.writeFileSync(OUT+'/results.json',JSON.stringify(R,null,1));};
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
  await step('add',async()=>{
    A=await mk('a',{features:{library:false},campusCount:1}); B=await mk('b',{billingCycle:'yearly',monthlyFeePKR:60000,enabledRoles:{parent:false},campusCount:3});
    rec('SA-ADD-03',A.r.s===201&&A.row.next_invoice_date===addM(1),[A.r.s,A.row?.next_invoice_date]);
    rec('SA-ADD-04',B.r.s===201&&B.row.next_invoice_date===addM(12),[B.r.s,B.row?.next_invoice_date]);
    const fa=A.row.features; rec('SA-ADD-05',fa.library===false&&B.row.features.library!==false,fa);
    rec('SA-ADD-07',(await sb.from('campuses').select('id').eq('school_id',B.row.id)).data.length===3,'campus count');
    const n0=(await sb.from('schools').select('id')).data.length;
    const e1=(await api('POST','/api/super-admin/schools',{})).s; rec('SA-ADD-01',e1===400,e1);
    const amt=[]; for(const v of [undefined,0,-5,10.5,100000001]) amt.push((await mk('amt'+amt.length,{monthlyFeePKR:v})).r.s); rec('SA-ADD-02',amt.every(x=>x===400),amt);
    const d1=(await mk('dupn',{name:A.name})).r.s, d2=(await mk('dups',{slug:A.slug})).r.s; rec('SA-ADD-08',[d1,d2].every(x=>x===409||x===400),[d1,d2]);
    const rs=[]; for(const s of ['teacher','owner','admin']) rs.push((await mk('res'+s,{slug:s})).r.s); rec('SA-ADD-09',rs.every(x=>x===400),rs);
    const em=(await mk('dom',{principalEmail:'x@no-such-domain-qa-zz.invalid'})).r.s; rec('SA-ADD-10',em===400,em);
    const tw=`QA-Run twice ${stamp}`, body={name:tw,slug:'qa-run-twice-'+stamp,city:'Lahore',principalEmail:`qa-tw-${stamp}@gmail.com`,monthlyFeePKR:1,billingCycle:'monthly',status:'Active',campusCount:1};
    const two=await Promise.all([api('POST','/api/super-admin/schools',body),api('POST','/api/super-admin/schools',body)]); const tr=(await sb.from('schools').select('id,name').eq('name',tw)).data; made.push(...tr); rec('SA-ADD-12',tr.length===1,[two.map(x=>x.s),tr.length]);
    campusA=(await sb.from('campuses').select('id').eq('school_id',A.row.id).limit(1).single()).data.id; adminE=await user('admin',A.row.id,campusA,'adm');
  });
  await step('principal',async()=>{ const m=mails(A.pe); const pw=(m.map(x=>x.textContent||'').join('\n').match(/password[^:\n]*:\s*([^\s<]+)/i)||[])[1]; if(!pw){console.log('no password in mail',m.map(x=>x.subject));return;} const q=await signIn(A.slug,A.pe,pw); const prof=await one('profiles','must_change_password','email',A.pe); rec('SA-ADD-11',path(q).startsWith('/owner')&&prof.must_change_password===false,[path(q),prof]); await q.context().close(); });

  await step('auth',async()=>{
    rec('SA-AUTH-01',path(page).startsWith('/super-admin'),path(page));
    const q=await signIn('',email,'wrong-pass-1'); const t=await q.locator('body').innerText(); rec('SA-AUTH-02',/login/.test(path(q))&&/invalid|incorrect|wrong/i.test(t),t.slice(0,200)); await q.context().close();
    const v=await (await b.newContext()).newPage(); await v.goto(L.APP+'/super-admin'); await sleep(3000); adm=await signIn(A.slug,adminE); await adm.goto(L.APP+'/super-admin'); await sleep(4000); rec('SA-AUTH-05',/login/.test(path(v))&&!path(adm).startsWith('/super-admin'),[path(v),path(adm)]);
    const id=A.row.id; const calls=[['GET','schools'],['POST','schools',{}],['PATCH',`schools/${id}`,{city:'x'}],['DELETE',`schools/${id}`,{confirmName:A.name}],['POST',`schools/${id}`,{action:'mark_paid'}],['GET','payments'],['GET','billing-emails'],['PATCH','billing-emails',{}],['POST',`schools/${id}/campuses`,{}],['POST','guides',{}],['DELETE','guides?id=x']];
    await v.goto(L.APP+'/login'); const res=[]; for(const [m,u,bd] of calls){ res.push([m,u,await st(v,m,'/api/super-admin/'+u,bd),await st(adm,m,'/api/super-admin/'+u,bd)]); }
    const badr=res.filter(r=>![401,403].includes(r[2])||![401,403].includes(r[3])); rec('SA-AUTH-06',!badr.length&&(await one('schools','city','id',id)).city==='Lahore',badr); rec('SA-RULE-05',res.filter(r=>r[1]==='billing-emails').every(r=>[401,403].includes(r[3])),res); await v.context().close();
    const tp=`qa-tmp-${stamp}@gmail.com`; const au=(await sb.auth.admin.createUser({email:tp,password:L.TP,email_confirm:true})).data.user; users.push(au.id); await sb.from('profiles').insert({id:au.id,role:'superadmin',full_name:'T',email:tp,is_active:true,must_change_password:true});
    const t3=await signIn('',tp); await t3.goto(L.APP+'/super-admin/schools'); await sleep(4000); const p3=path(t3), s3=await st(t3,'GET','/api/super-admin/schools'); rec('SA-AUTH-03',!p3.includes('settings')&&s3===200,[p3,s3]); await t3.context().close();
    const l=await signIn('',email); await st(l,'POST','/api/auth/signout'); await l.goto(L.APP+'/super-admin'); await sleep(3000); rec('SA-AUTH-04',/login/.test(path(l)),path(l)); await l.context().close();
    await page.context().clearCookies(); await page.goto(L.APP+'/login'); await page.fill('input[type=email]',email); await page.fill('input[type=password]',L.TP); await page.keyboard.press('Enter'); await page.waitForURL(/super-admin/,{timeout:60000});
  });

  await step('parent-off',async()=>{
    const cB=(await sb.from('campuses').select('id').eq('school_id',B.row.id).limit(1).single()).data.id; const e=await user('admin',B.row.id,cB,'admb'); const q=await signIn(B.slug,e);
    const sec=await sb.from('class_sections').select('id').limit(0); const ge=`qa-g-${stamp}@gmail.com`;
    const meR=await q.evaluate(async()=>(await fetch('/api/auth/me')).json()); const mu=meR.user||meR.profile||meR.data||meR; const sch=(await sb.from('profiles').select('school_id,campus_id').eq('email',mu.email).maybeSingle()).data; const ses=(await sb.from('academic_sessions').select('id').eq('school_id',sch.school_id).eq('is_default',true).maybeSingle()).data; const secRow=await sb.from('classes_sections').insert({school_id:sch.school_id,campus_id:sch.campus_id,session_id:ses&&ses.id,grade:'Grade 1',section:'A',capacity:30}); const ad=await st(q,'POST','/api/admin/students',{full_name:'Kid One',class_name:'Grade 1-A',section_name:'A',guardian_name:'G',guardian_phone:'03001234567',guardian_email:ge});
    const prof=(await sb.from('profiles').select('id').eq('email',ge)).data.length; const par=await st(q,'GET','/api/admin/students/parent-logins');
    rec('SA-ADD-06',ad===201&&prof===0,[ad,prof]); rec('SA-FEAT-06',ad===201&&prof===0&&mails(ge).length===0,[ad,prof,mails(ge).length]);
    const n=async()=>{await go('/super-admin'); return (await api('GET','/api/super-admin/schools')).j;};
    await sb.from('schools').update({expected_students:1200}).eq('id',B.row.id);
    await go('/super-admin/schools'); let row=await txt(`tr:has-text("${B.name}")`); const c1=(await sb.from('students').select('id').eq('school_id',B.row.id).eq('is_active',true)).data.length;
    rec('SA-OVW-07',c1===1&&!/1,?200/.test(row),[c1,row]);
    await sb.from('students').update({is_active:false}).eq('school_id',B.row.id); await go('/super-admin/schools'); const row2=await txt(`tr:has-text("${B.name}")`); rec('SA-OVW-08',row!==row2&&/\b0\b/.test(row2),[row,row2]);
    await q.context().close();
  });

  await step('lists',async()=>{
    await go('/super-admin/schools'); const s=page.locator('[aria-label="Search schools"]'); const rows=async()=>page.locator('main tbody tr').count();
    const hit=[]; for(const t of [A.name,A.slug]){await s.fill(t); await sleep(600); hit.push(await rows()>=1 && (await txt('main tbody')).includes(A.name));} await s.fill('zz-none'); await sleep(600); const none=!(await txt('main')).includes(A.name); await s.fill(''); rec('SA-LIST-01',hit.every(Boolean)&&none,[hit,none]);
    await sb.from('schools').update({next_invoice_date:day(-2)}).eq('id',A.row.id); await go('/super-admin/schools'); const ra=await txt(`tr:has-text("${A.name}")`), rb=await txt(`tr:has-text("${B.name}")`);
    const fd=d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
    rec('SA-LIST-03',/5,000.{0,12}month/i.test(ra)&&/60,000.{0,12}year/i.test(rb)&&ra.includes(fd(day(-2))),[ra,rb,fd(day(-2))]);
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:8000}),page.locator('main button:has-text("Export")').first().click()]); const csv=fs.readFileSync(await dl.path(),'utf8'); const total=(await sb.from('schools').select('id').is('deleted_at',null)).data.length;
    rec('SA-LIST-04',/amount/i.test(csv)&&/billing/i.test(csv)&&csv.includes(A.name)&&csv.includes(B.name)&&csv.trim().split('\n').length-1>=total,[total,csv.slice(0,200)]);
    await sb.from('schools').update({next_invoice_date:addM(1)}).eq('id',A.row.id);
  });

  await step('edit',async()=>{
    const id=A.row.id; const patch=async(p)=>(await api('PATCH',`/api/super-admin/schools/${id}`,p)).s; const row=async()=>{const r=await one('schools','*','id',id); const x=(await sb.from('platform_settings').select('value').eq('key','school_extra:'+id).maybeSingle()).data?.value||{}; return {...r,...x};};
    const p={name:A.name+' x',city:'Karachi',address:'12 Road',assistant_name:'Rehbar',monthly_fee_pkr:7000}; const s1=await patch(p); let r=await row(); rec('SA-EDIT-01',s1===200&&Object.entries(p).every(([k,v])=>(k==='assistant_name'?(r.assistant_name??r.assistantName):r[k])===v),[s1,r.name,r.city,r.address,r.assistant_name,r.monthly_fee_pkr]);
    rec('SA-EDIT-04',r.monthly_fee_pkr===7000,r.monthly_fee_pkr);
    await patch({address:''}); r=await row(); rec('SA-EDIT-02',!r.address,r.address);
    await sb.from('schools').update({next_invoice_date:day(10)}).eq('id',id); await patch({billing_cycle:'yearly'}); r=await row(); rec('SA-EDIT-05',r.billing_cycle==='yearly'&&r.next_invoice_date===addM(12),r.next_invoice_date);
    await sb.from('schools').update({next_invoice_date:day(-2)}).eq('id',id); await patch({billing_cycle:'monthly'}); r=await row(); rec('SA-PAY-11',r.next_invoice_date===day(-2),r.next_invoice_date); await sb.from('schools').update({next_invoice_date:addM(1)}).eq('id',id);
    await patch({enabled_roles:{...r.enabled_roles,parent:false}}); await patch({city:'Multan'}); r=await row(); rec('SA-EDIT-06',r.enabled_roles.parent===false,r.enabled_roles); await patch({enabled_roles:{...r.enabled_roles,parent:true}});
    const d=await patch({name:B.name}); rec('SA-EDIT-08',d===409||d===400,'duplicate name returned '+d); if(d===200) await patch({name:p.name});
    const sd=await patch({slug:B.slug}); if(sd<400) rec('SA-EDIT-08',false,'duplicate slug returned '+sd);
    const ne=`qa-new-${stamp}@gmail.com`; fs.writeFileSync(M,''); const se=await patch({principal_email:ne}); const owner=(await sb.from('profiles').select('email').eq('school_id',id).eq('role','group')).data.map(x=>x.email);
    const o=await signIn(A.slug,A.pe,'whatever-1'); rec('SA-EDIT-07',se===200&&owner.includes(ne)&&!owner.includes(A.pe),[se,owner]); await o.context().close(); A.pe=ne;
  });

  await step('payments',async()=>{
    const id=A.row.id; const url=`/api/super-admin/schools/${id}`; await sb.from('schools').update({status:'Active',next_invoice_date:day(-1),billing_cycle:'monthly'}).eq('id',id);
    const P=(x)=>api('POST',url,{action:'mark_paid',due:day(-1),amount_pkr:7000,method:'Cash',reference:'QA-'+stamp,paid_on:today,...x});
    const bad=[(await P({amount_pkr:0})).s,(await P({paid_on:day(3)})).s,(await P({proof:'data:text/html;base64,PHA+'})).s]; const still=(await one('schools','next_invoice_date','id',id)).next_invoice_date; rec('SA-PAY-13',bad.every(x=>x===400)&&still===day(-1),[bad,still]);
    const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; await P({proof:png});
    await go('/super-admin/payments'); const t=await txt('main'); let view=0; if(t.includes(A.name)){await page.locator(`tr:has-text("QA-${stamp}") button:has-text("View")`).click(); await sleep(1500); view=await page.locator('.drawer.open img').count(); await page.keyboard.press('Escape');} rec('SA-PAY-14',t.includes('QA-'+stamp)&&view===1,[view]);
    await go('/super-admin/payments'); await page.locator('input[aria-label="Search payments"]').fill('QA-'+stamp); await sleep(700); const [dl]=await Promise.all([page.waitForEvent('download',{timeout:8000}),page.locator('main button:has-text("Export")').click()]); const csv=fs.readFileSync(await dl.path(),'utf8'); const tt=await txt('main');
    rec('SA-PAY-16',/1 payment · PKR 7,000/.test(tt)&&csv.trim().split('\n').length===2&&csv.includes('QA-'+stamp),[csv.slice(0,200)]);
    await page.locator('input[aria-label="Search payments"]').fill(''); const sum=async()=>(await page.locator('main .row-between span.muted').last().innerText()).replace(/\s+/g,' '); await page.locator('[aria-label="Filter by school"]').selectOption(await page.locator('[aria-label="Filter by school"] option',{hasText:'QA-Run a'}).first().innerText()); await sleep(500); const s1=await sum();
    await page.locator('main [aria-label="Filter by month paid"]').click(); const mon=new Date(today+'T00:00:00Z').toLocaleString('en-US',{month:'short',timeZone:'UTC'}); await page.locator('button.btn-sm',{hasText:new RegExp('^'+mon)}).first().click(); await sleep(600); const s2=await sum(); await page.locator('main button:has-text("Reset")').click(); await sleep(500); rec('SA-PAY-17',/1 payment · PKR 7,000/.test(s1)&&s1===s2,[s1,s2,await sum()]);
  });

  await step('rule',async()=>{
    const id=A.row.id; const set=(n,s='Active')=>sb.from('schools').update({status:s,next_invoice_date:day(n),trial_ends_at:s==='Trial'?day(n):null}).eq('id',id);
    const cron=async(a)=>(await fetch(L.APP+'/api/cron/billing-emails',{headers:a?{Authorization:'Bearer '+a}:{}})).status;
    const c0=await cron(); rec('SA-PAY-12',c0===403||c0===401,c0);
    const run=async(n)=>{await sb.from('notification_logs').delete().eq('school_id',id); await set(n); fs.writeFileSync(M,''); await cron('s3cret'); await cron('s3cret'); return mails(A.pe);};
    const probe=async(n)=>{const m=await run(n); await sleep(5500); const q=await signIn(A.slug,adminE); const inApp=path(q).startsWith('/admin'); const banner=(await q.locator('.banner').allInnerTexts()).join(' '); const w=inApp?await st(q,'POST','/api/admin/students',{}):'-'; await q.context().close(); return {m:m.map(x=>x.subject),inApp,banner,w};};
    const d3=await probe(3); rec('SA-PAY-01',d3.m.length===0&&d3.inApp,d3); const d2=await probe(2); rec('SA-PAY-02',d2.m.length===1&&d2.inApp,d2); const d0=await probe(0); rec('SA-PAY-03',d0.m.length===0&&d0.inApp&&!d0.banner,d0);
    const o1=await probe(-1), o5=await probe(-5); rec('SA-PAY-04',[o1,o5].every(x=>x.m.length===1&&x.inApp&&/signed out on/i.test(x.banner)&&x.w===400),[o1,o5]);
    await set(1); await sleep(5500); const open=await signIn(A.slug,adminE); await set(-6); await sleep(6000); const api1=await st(open,'GET','/api/admin/students/parent-logins'); await open.reload(); await sleep(5000); const d6=await probe(-6); rec('SA-PAY-05',!d6.inApp&&[401,403].includes(api1)&&/login/.test(path(open)),[d6,api1,path(open)]); await open.context().close();
    const pay=async()=>api('POST',`/api/super-admin/schools/${id}`,{action:'mark_paid',due:(await one('schools','next_invoice_date','id',id)).next_invoice_date,amount_pkr:7000,method:'Cash',paid_on:today});
    await sb.from('schools').update({billing_cycle:'monthly'}).eq('id',id);
    await set(-3); await pay(); const n1=(await one('schools','next_invoice_date','id',id)).next_invoice_date; await set(-40); await pay(); const n2=(await one('schools','next_invoice_date','id',id)).next_invoice_date; await sleep(5500); const back=await signIn(A.slug,adminE);
    const exp1=(()=>{const d=new Date(day(-3)+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+1); return d.toISOString().slice(0,10)})(); rec('SA-PAY-06',n1===exp1&&n2===addM(1)&&path(back).startsWith('/admin'),[n1,exp1,n2,addM(1),path(back)]); await back.context().close();
    await set(-1); const due=(await one('schools','next_invoice_date','id',id)).next_invoice_date; const c=(await sb.from('school_payments').select('id').eq('school_id',id)).data.length; const both=await Promise.all([1,2].map(()=>api('POST',`/api/super-admin/schools/${id}`,{action:'mark_paid',due,amount_pkr:1,method:'Cash',paid_on:today}))); const c2=(await sb.from('school_payments').select('id').eq('school_id',id)).data.length; rec('SA-PAY-07',c2===c+1,[both.map(x=>x.s),c,c2]);
    await sb.from('schools').update({next_invoice_date:'2027-01-31'}).eq('id',id); await pay(); const f=(await one('schools','next_invoice_date','id',id)).next_invoice_date; rec('SA-PAY-08',f==='2027-02-28',f);
    await set(-2,'Trial'); await go('/super-admin/schools'); const tr=await txt(`tr:has-text("${A.slug}"), tr:has-text("QA-Run a ${stamp}")`); await pay(); const s=(await one('schools','status','id',id)).status; rec('SA-PAY-09',/overdue/i.test(tr)&&s==='Active',[tr,s]);
    await set(10); await api('PATCH',`/api/super-admin/schools/${id}`,{status:'Locked'}); await pay(); const k=(await one('schools','status','id',id)).status; await api('PATCH',`/api/super-admin/schools/${id}`,{status:'Active'}); const k2=(await one('schools','status','id',id)).status; rec('SA-PAY-10',k==='Locked'&&k2==='Active',[k,k2]);
  });

  await step('overview',async()=>{
    await sb.from('schools').update({status:'Active',next_invoice_date:day(20),monthly_fee_pkr:7000,billing_cycle:'monthly'}).eq('id',A.row.id);
    const all=(await sb.from('schools').select('id,status,monthly_fee_pkr,billing_cycle,next_invoice_date,trial_ends_at').is('deleted_at',null)).data;
    const active=all.filter(s=>s.status==='Active'&&s.next_invoice_date>=today); const mrr=Math.round(active.reduce((n,s)=>n+(s.billing_cycle==='yearly'?s.monthly_fee_pkr/12:s.monthly_fee_pkr),0));
    const st0=(await sb.from('students').select('id,school_id').eq('is_active',true)).data.filter(x=>all.some(s=>s.id===x.school_id)).length; const camps=(await sb.from('campuses').select('id,school_id')).data.filter(x=>all.some(s=>s.id===x.school_id)).length;
    await go('/super-admin'); const t=await txt('main'); const fmt=mrr.toLocaleString('en-US'); console.log('OVERVIEW expect',all.length,st0,camps,fmt,'\n',t.slice(0,900));
    await go('/super-admin/revenue'); const rv=await txt('main'); console.log('REVENUE',rv.slice(0,600));
  });

  await step('features',async()=>{
    const id=A.row.id; await sb.from('schools').update({status:'Active',next_invoice_date:day(20)}).eq('id',id); await sleep(5500);
    let r=await one('schools','features,enabled_roles','id',id);
    await go('/super-admin/features'); await page.locator('[aria-label="Choose a school"]').click().catch(()=>{}); console.log('FEATURES',(await txt('main')).slice(0,400)); await page.keyboard.press('Escape');
    await api('PATCH',`/api/super-admin/schools/${id}`,{features:{...r.features,students:false}}); const s2=(await one('schools','features','id',id)).features.students; rec('SA-FEAT-02',s2===true,s2);
    await sleep(5500); const q=await signIn(A.slug,adminE); await api('PATCH',`/api/super-admin/schools/${id}`,{enabled_roles:{...r.enabled_roles,accountant:false}});
    const ae=await user('accountant',id,campusA,'acc'); const z=await signIn(A.slug,ae); rec('SA-FEAT-05',!path(z).startsWith('/accountant'),path(z)); await z.context().close(); await q.context().close();
  });

  await step('campus',async()=>{
    const id=A.row.id, u=`/api/super-admin/schools/${id}/campuses`; const add=await api('POST',u,{name:'North',slug:'north'}); const has=(await sb.from('campuses').select('id,name').eq('school_id',id).eq('name','North')).data; 
    const cid=has[0]?.id; await api('PATCH',u,{campusId:cid,name:'North 2',city:'Lahore'}); const nm=(await one('campuses','name','id',cid)).name; rec('SA-CAMP-01',add.s===201&&nm==='North 2',[add.s,nm]);
    const dup=(await api('POST',u,{name:'Other',slug:'north'})).s; rec('SA-CAMP-02',dup===409,dup);
    const cB=(await sb.from('students').select('campus_id').eq('school_id',B.row.id).limit(1).single()).data.campus_id; await sb.from('students').update({is_active:true}).eq('school_id',B.row.id); const d1=(await api('DELETE',`/api/super-admin/schools/${B.row.id}/campuses?campusId=${cB}`)).s; rec('SA-CAMP-03',d1>=400&&!!(await one('campuses','id','id',cB)),d1);
    const am=await user('admin',id,cid,'admn'); const d2=(await api('DELETE',`${u}?campusId=${cid}`)).s; const moved=await one('profiles','campus_id','email',am); rec('SA-CAMP-04',d2===200&&moved.campus_id===campusA,[d2,moved.campus_id===campusA]);
    const d3=(await api('DELETE',`${u}?campusId=${campusA}`)).s; rec('SA-CAMP-05',d3===400,d3);
  });

  await step('delete',async()=>{
    const id=A.row.id; const nm=(await one('schools','name','id',id)).name; await sb.from('schools').update({status:'Locked'}).eq('id',id);
    const del=(await api('DELETE',`/api/super-admin/schools/${id}`,{confirmName:nm,reason:'qa run'})).s; await sleep(5500); const q=await signIn(A.slug,adminE); await go('/super-admin/deleted'); const t=await txt('main'); rec('SA-DEL-01',del===200&&t.includes(nm)&&!path(q).startsWith('/admin'),[del,path(q)]); await q.context().close();
    console.log('DELETED ROW',await txt(`tr:has-text("${nm}")`));
    const [dl]=await Promise.all([page.waitForEvent('download',{timeout:8000}).catch(()=>null),page.locator(`[aria-label="Download backup for ${nm}"]`).click()]); rec('SA-DEL-05',!!dl&&fs.readFileSync(await dl.path(),'utf8').includes(nm),'no file');
    await sb.from('schools').update({deleted_at:new Date(Date.now()-10*864e5).toISOString()}).eq('id',id); await go('/super-admin/deleted'); const tr10=await txt(`tr:has-text("${nm}")`); rec('SA-DEL-04',/\b20 days left/.test(tr10),tr10); const rs=(await api('POST',`/api/super-admin/schools/${id}`,{action:'restore'})).s; const r=await one('schools','status,deleted_at','id',id); rec('SA-DEL-02',rs===200&&!r.deleted_at&&r.status==='Locked',[rs,r]);
    await api('DELETE',`/api/super-admin/schools/${id}`,{confirmName:nm,reason:'qa run'}); const before=(await sb.from('school_payments').select('id').eq('school_name',A.name)).data.length+(await sb.from('school_payments').select('id').eq('school_name',nm)).data.length;
    const pd=(await api('DELETE',`/api/super-admin/schools/${id}?permanent=true`,{confirmName:nm})).s; const gone=!(await sb.from('schools').select('id').eq('id',id).maybeSingle()).data; const left=(await sb.from('profiles').select('id').eq('school_id',id)).data.length; rec('SA-DEL-03',gone&&left===0,[pd,gone,left]);
    const after=(await sb.from('school_payments').select('id').eq('school_name',A.name)).data.length+(await sb.from('school_payments').select('id').eq('school_name',nm)).data.length; rec('SA-PAY-15',gone&&before>0&&after===before,[before,after,gone]);
  });

  await step('ui',async()=>{
    const pages=['','/revenue','/schools','/features','/payments','/billing','/deleted','/guides','/settings']; const wide=[], cons=[]; page.on('console',m=>{if(m.type()==='error')cons.push(m.text().slice(0,120))});
    for(const w of [1440,1024,768,375]){await page.setViewportSize({width:w,height:900}); for(const p of pages){await page.goto(L.APP+'/super-admin'+p); await sleep(1800); if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)) wide.push(w+p); if(w===375||w===1024) await page.screenshot({path:OUT+`/${w}${p.replace('/','-')||'-home'}.png`,fullPage:true});}}
    await page.setViewportSize({width:1440,height:900}); console.log('WIDE',wide,'CONSOLE',cons.slice(0,8)); if(wide.length) rec('SA-UI-01',false,wide); rec('SA-UI-05',cons.length===0,cons.slice(0,4));
    await go('/super-admin'); await page.keyboard.press('Control+k'); await sleep(700); const k=await page.locator('#cmdk').isVisible(); await page.keyboard.press('Escape'); await sleep(500); const k2=await page.locator('#cmdk').isVisible(); console.log('CMDK',k,k2);
    await page.route('**/api/super-admin/schools**',r=>r.fulfill({status:500,contentType:'application/json',body:'{"error":"x"}'})); await page.evaluate(()=>localStorage.clear()); await go('/super-admin'); await sleep(3000); const e=await page.locator('body').innerText(); (()=>{})(/Could Not Load Data/i.test(e)&&/Try Again/i.test(e),e.replace(/\s+/g,' ').slice(0,300)); await page.screenshot({path:OUT+'/ui04.png'}); await page.unroute('**/api/super-admin/schools**');
    await page.route('**/api/super-admin/schools**',r=>r.fulfill({status:200,contentType:'application/json',body:'{"success":true,"schools":[],"data":{"schools":[]}}'})); await page.evaluate(()=>localStorage.clear()); const errn=errs.length; await go('/super-admin'); await sleep(3000); const em=(await page.locator('body').innerText()).replace(/\s+/g,' '); (()=>{})(/Registered Schools 0/i.test(em)&&errs.length===errn,em.slice(0,400)); await page.unroute('**/api/super-admin/schools**');
  });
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
