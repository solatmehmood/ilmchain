// Records provider calls instead of sending; refuses every other non-local host.
const fs=require('fs'); const real=globalThis.fetch;
globalThis.fetch=async(input,init)=>{ const url=typeof input==='string'?input:input.url||String(input); const h=new URL(url,'http://localhost').hostname;
  if(h==='api.brevo.com'){ fs.appendFileSync((process.env.SA_OUT||__dirname)+'/mail.jsonl',init.body+'\n'); return new Response('{"messageId":"stub"}',{status:201,headers:{'content-type':'application/json'}}); }
  if(h!=='localhost'&&h!=='127.0.0.1') throw new Error('blocked host '+h); return real(input,init); };
