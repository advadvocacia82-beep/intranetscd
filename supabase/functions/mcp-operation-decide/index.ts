import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { requireApprovedUser,corsHeaders } from '../_shared/auth.ts';
import { z } from 'npm:zod@3.25.76';
import { asaasLer } from '../_shared/asaas-leitura.ts';
const json=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const pay=z.string().regex(/^pay_[a-zA-Z0-9]+$/);const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const create=z.object({lancamento_id:z.string().uuid(),billing_type:z.enum(['BOLETO','PIX']),customer_name:z.string(),customer_cpf_cnpj:z.string(),customer_email:z.string().nullable(),customer_phone:z.string().nullable(),value:z.number().positive(),due_date:date,description:z.string().nullable()}).strict();
const snapshot=z.object({customer_name:z.string().nullable(),value:z.number(),due_date:date});
const cancel=z.object({asaas_id:pay,motivo:z.string().trim().min(5).max(300),review_snapshot:snapshot}).strict();
const update=z.object({asaas_id:pay,value:z.number().positive().optional(),due_date:date.optional(),description:z.string().max(500).optional(),review_snapshot:snapshot}).strict();
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:corsHeaders});if(req.method!=='POST')return json({error:'Method not allowed'},405);
 let requestId:string|undefined;let claimed=false;
 const service=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
 try {
 const ctx=await requireApprovedUser(req);if(ctx.isServiceRole || !ctx.isAdmin)return json({error:'Human administrator required'},403);
 const parsed=z.object({request_id:z.string().uuid(),approve:z.boolean()}).strict().safeParse(await req.json());if(!parsed.success)return json({error:'Invalid request'},400);
 requestId=parsed.data.request_id;
 const user=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}},auth:{persistSession:false}});
 const {data:decision,error}=await user.rpc('mcp_decide_operation',{p_id:requestId,p_approve:parsed.data.approve});if(error || !decision)return json({error:'Somente Sueli pode confirmar pessoalmente; solicitação expirada, permissão revogada ou já decidida.'},403);
 if(!parsed.data.approve){await service.from('mcp_audit_logs').insert({user_id:ctx.userId,tool:'human_rejection',outcome:'rejected'});return json({status:'rejected'});}
 claimed=true;
 const {data:requesterRole,error:requesterError}=await service.rpc('get_financial_role',{_user_id:decision.requested_by});if(requesterError || !['operator','manager'].includes(requesterRole))throw new Error('Requester revoked');
 let fn='';let payload:Record<string,unknown>={};
 if(decision.operation==='create_charge') {
 const p=create.parse(decision.payload);
 const requester=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')??''}}});
 const {data:l,error}=await requester.from('fin_lancamentos').select('id,tipo,status,valor,data_vencimento,descricao,cliente_advbox_id,sigilo').eq('id',p.lancamento_id).is('deleted_at',null).single();
 if(error || !l || l.tipo!=='receita' || ['recebido','pago'].includes(l.status) || (l.sigilo && !(await service.rpc('has_role',{_user_id:decision.requested_by,_role:'admin'})).data))throw new Error('Unavailable revenue');
 const {data:c,error:ce}=await requester.from('advbox_clients').select('name,cpf,cnpj,document,email,phone').eq('advbox_id',l.cliente_advbox_id).single();
 const cpf=String(c?.cpf || c?.cnpj || c?.document || '').replace(/\D/g,'');if(ce || !c?.name || ![11,14].includes(cpf.length) || !(Number(l.valor)>0) || !l.data_vencimento)throw new Error('Incomplete client');
 if(c.name!==p.customer_name || cpf!==p.customer_cpf_cnpj || Number(l.valor)!==p.value || l.data_vencimento!==p.due_date || l.descricao!==p.description || c.email!==p.customer_email || c.phone!==p.customer_phone)throw new Error('Data changed; new review required');
 payload=p;fn='asaas-create-charge';
 } else {
 const p=decision.operation==='update_charge'?update.parse(decision.payload):cancel.parse(decision.payload);
 const {data:charge,error:ce}=await user.from('asaas_charges').select('asaas_id').eq('asaas_id',p.asaas_id).single();if(ce || !charge)throw new Error('Charge unavailable');
 const live=await asaasLer(`/payments/${p.asaas_id}`);if(!live.ok || !['PENDING','OVERDUE'].includes(String(live.data.status)) || Number(live.data.value)!==p.review_snapshot.value || live.data.dueDate!==p.review_snapshot.due_date)throw new Error('Charge changed; new review required');
 const {review_snapshot,...operationPayload}=p;
 payload=operationPayload;fn=decision.operation==='update_charge'?'asaas-update-charge':'asaas-delete-charge';
 }
 const {data,error:upstreamError}=await user.functions.invoke(fn,{body:payload});
 if(upstreamError || data?.error || data?.ok!==true)throw new Error('Upstream result uncertain');
 const result={ok:true,operation:decision.operation,asaas_id:data.charge?.asaas_id ?? payload.asaas_id ?? null,reused:data.reused===true};
 const saved=await service.from('mcp_operation_requests').update({status:'completed',result}).eq('id',requestId).eq('status','executing');if(saved.error)throw new Error('Persistence uncertain');
 await service.from('mcp_audit_logs').insert({user_id:ctx.userId,tool:'human_financial_confirmation',outcome:'completed'});return json({status:'completed',result});
 }catch(e){if(e instanceof Response)return e;if(claimed && requestId){await service.from('mcp_operation_requests').update({status:'uncertain',result:{message:'Conferir o Asaas antes de nova solicitação. Não repetir automaticamente.'}}).eq('id',requestId).eq('status','executing');}return json({error:'Operação não confirmada. Confira o Asaas; não repita automaticamente.'},409);}
});
