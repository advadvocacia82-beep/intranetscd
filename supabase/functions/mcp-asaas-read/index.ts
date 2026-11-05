import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { z } from 'npm:zod@3.25.76';
import { requireApprovedUser,corsHeaders } from '../_shared/auth.ts';
import { asaasLer } from '../_shared/asaas-leitura.ts';
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const input=z.object({resource:z.enum(['balance','customers','payments','payment','boleto','pix']),payment_id:z.string().regex(/^pay_[a-zA-Z0-9]+$/).optional(),customer_id:z.string().regex(/^cus_[a-zA-Z0-9]+$/).optional(),status:z.enum(['PENDING','OVERDUE','RECEIVED','CONFIRMED','RECEIVED_IN_CASH','REFUNDED']).optional(),from:day.optional(),to:day.optional(),date_field:z.enum(['paymentDate','dueDate']).default('paymentDate'),offset:z.number().int().min(0).default(0),limit:z.number().int().min(1).max(100).default(50)}).strict();
Deno.serve(async req=>{
 if(req.method==='OPTIONS') return new Response(null,{headers:corsHeaders}); if(req.method!=='POST') return json({error:'Method not allowed'},405);
 try {
 const ctx=await requireApprovedUser(req); if(ctx.isServiceRole) return json({error:'User session required'},403);
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}}});
 const {data:role,error:roleError}=await db.rpc('get_financial_role',{_user_id:ctx.userId}); if(roleError || !['viewer','operator','manager'].includes(role)) return json({error:'Financial permission denied'},403);
 const parsed=input.safeParse(await req.json());if(!parsed.success) return json({error:'Invalid input'},400);const a=parsed.data;
 let path='';
 if(a.resource==='balance') path='/finance/balance';
 else if(a.resource==='customers') {const p=new URLSearchParams({limit:String(a.limit),offset:String(a.offset)});path='/customers?'+p;}
 else if(a.resource==='payments') {const p=new URLSearchParams({limit:String(a.limit),offset:String(a.offset)});if(a.customer_id)p.set('customer',a.customer_id);if(a.status)p.set('status',a.status);if(a.from)p.set(`${a.date_field}[ge]`,a.from);if(a.to)p.set(`${a.date_field}[le]`,a.to);path='/payments?'+p;}
 else {if(!a.payment_id) return json({error:'Exact payment ID required'},400); const {data:charge,error}=await db.from('asaas_charges').select('asaas_id').eq('asaas_id',a.payment_id).single();if(error || !charge) return json({error:'Charge unavailable'},403);path=`/payments/${a.payment_id}`;if(a.resource==='boleto') path+='/identificationField';if(a.resource==='pix') path+='/pixQrCode';}
 const started=await db.from('mcp_audit_logs').insert({user_id:ctx.userId,tool:'asaas_live_read',outcome:'started'});if(started.error)return json({error:'Audit unavailable'},503);
 const r=await asaasLer(path,{signal:req.signal}); if(!r.ok) return json({error:'Asaas unavailable or operation refused'},502);
 const pick=(o:Record<string,unknown>,fields:string[])=>Object.fromEntries(fields.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
 const paymentFields=['id','customer','billingType','value','netValue','status','dueDate','paymentDate','confirmedDate','description','invoiceUrl','bankSlipUrl','installment'];
 const result=a.resource==='balance'?pick(r.data,['balance','totalBalance']):a.resource==='payments'?{rows:(r.data.data??[]).map((p:Record<string,unknown>)=>pick(p,paymentFields)),totalCount:r.data.totalCount,hasMore:r.data.hasMore}:a.resource==='customers'?{rows:(r.data.data??[]).map((p:Record<string,unknown>)=>pick(p,['id','name','cpfCnpj','email'])),totalCount:r.data.totalCount,hasMore:r.data.hasMore}:a.resource==='payment'?pick(r.data,paymentFields):a.resource==='boleto'?pick(r.data,['identificationField','barCode']):pick(r.data,['payload','encodedImage','expirationDate']);
 await db.from('mcp_audit_logs').insert({user_id:ctx.userId,tool:'asaas_live_read',outcome:'success'});
 return json({source:'Asaas live',checked_at:new Date().toISOString(),...result});
 }catch(e){if(e instanceof Response)return e;return json({error:'Consulta indisponível'},502);}
});
