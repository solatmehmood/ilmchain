// Support login on staging: normal sign-ins, Super Admin log in as each role, Exit. Read only; prints no secrets.
// Usage: node scripts/staging-qa/support-login-stg.cjs <screenshot dir>. Fetches through Node (Chrome drops requests on the test laptop).
const W=require('path').resolve(__dirname,'../..');
const env=Object.fromEntries(require('fs').readFileSync(W+'/.env.staging.local','utf8').split('\n').map(l=>l.match(/^([A-Z_0-9]+)=(.*)$/)).filter(Boolean).map(m=>[m[1],m[2].trim().replace(/^['"]|['"]$/g,'')]));
const {chromium}=require(require(W+'/scripts/design-qa/roles.cjs').PW);
const {createClient}=require(W+'/node_modules/@supabase/supabase-js');
const APP='https://ilmchain-staging.vercel.app', SUP='https://ilmchain-staging-support.vercel.app', OUT=process.argv[2];
const db=createClient(env.STAGING_SUPABASE_URL,env.STAGING_SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
let pass=0,fail=0;const check=(n,ok,x='')=>{ok?pass++:fail++;console.log(`${ok?'PASS':'FAIL'}  ${n}${ok||!x?'':'  ['+x+']'}`)};
const errors=[];
async function ctx(b){const c=await b.newContext({viewport:{width:1440,height:900}});
 c.on('page',p=>p.on('console',m=>m.type()==='error'&&errors.push(m.text().slice(0,140))));
 for(const h of [APP,SUP]) await c.request.get(`${h}/login?x-vercel-protection-bypass=${env.VERCEL_AUTOMATION_BYPASS_SECRET}&x-vercel-set-bypass-cookie=true`);
 await c.route('**/*',async r=>{const q=r.request();for(let i=1;;i++){try{return await r.fulfill({response:await r.fetch({headers:await q.allHeaders(),maxRedirects:0,timeout:60000})})}catch(e){if(q.method()!=='GET'||i===3)return r.abort().catch(()=>{});}}});
 return c;}
async function signIn(c,path,email,pw,home){const p=await c.newPage();await p.goto(APP+path,{waitUntil:'networkidle'});
 await p.locator('input[type=email]').fill(email);await p.locator('input[type=password]').fill(pw);await p.locator('form button[type=submit]').first().click();
 await p.waitForURL(`${APP}/${home}**`,{timeout:60000});return p;}
(async()=>{
 fs=require('fs');fs.mkdirSync(OUT,{recursive:true});
 const roles=[['A_OWNER','owner'],['A_ADMIN1','admin'],['A_ACCT1','accountant'],['A1_T1','teacher'],['A1_P1','parent']];
 const who={};
 for(const [k,home] of roles){const {data}=await db.from('profiles').select('id,full_name,email,school_id,schools(slug)').eq('email',env[k+'_EMAIL'].toLowerCase()).maybeSingle();
  if(data) who[home]={...data,slug:data.schools.slug,pw:env[k+'_PW']}; else check(`account ${k} exists`,false);}
 const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
 try{
  const own={};
  for(const [,home] of roles){const u=who[home];if(!u)continue;try{const c=await ctx(b);const p=await signIn(c,`/${u.slug}/login`,u.email,u.pw,home);
    await p.waitForLoadState('networkidle');own[home]={c,p};check(`normal sign-in: ${home}`,(await p.locator('.support-bar').count())===0);}catch(e){check(`normal sign-in: ${home}`,false,e.message.split('\n')[0]);}}
  const sc=await ctx(b);const sa=await signIn(sc,'/login',env.STAGING_SA_EMAIL,env.STAGING_SA_PASSWORD,'super-admin');
  let tab=null;
  for(const home of ['teacher','parent','owner','admin','accountant']){const u=who[home];if(!u)continue;
   await sa.bringToFront();await sa.goto(`${APP}/super-admin/schools?open=${u.school_id}`,{waitUntil:'networkidle'});
   await sa.getByRole('tab',{name:'Roles'}).click();await sa.getByRole('searchbox',{name:'Search accounts'}).fill(u.email);
   const icon=sa.getByRole('button',{name:/^Log in as /});await icon.first().waitFor();
   const wait=tab&&!tab.isClosed()?null:sc.waitForEvent('page',{timeout:30000});
   await icon.first().click();if(wait)tab=await wait;
   try{await tab.waitForURL(`${SUP}/${home}**`,{timeout:90000});await tab.locator('.support-bar',{hasText:u.full_name}).waitFor({timeout:60000});
     await tab.waitForLoadState('networkidle');check(`support login: ${home}`,true);await tab.screenshot({path:`${OUT}/${home}.png`});}
   catch(e){check(`support login: ${home}`,false,(await tab.locator('body').innerText().catch(()=>'')).slice(0,200));}
  }
  await sa.reload({waitUntil:'networkidle'});check('Super Admin stays signed in',sa.url().startsWith(`${APP}/super-admin`),sa.url());
  if(tab&&!tab.isClosed()){const closed=tab.waitForEvent('close',{timeout:30000}).then(()=>true,()=>false);await tab.getByRole('button',{name:'Exit'}).click();check('Exit closes the tab',await closed);}
  for(const home of Object.keys(own)){const p=own[home].p;await p.reload({waitUntil:'networkidle'});check(`real ${home} still signed in`,new URL(p.url()).pathname.startsWith('/'+home),p.url());}
  console.log('console errors:',errors.length,errors.slice(0,4).join(' | '));
 }finally{await b.close();}
 console.log(`SUMMARY ${pass} PASS, ${fail} FAIL`);
})().catch(e=>{console.log('ERROR',e.message.split('\n')[0]);process.exit(1)});
