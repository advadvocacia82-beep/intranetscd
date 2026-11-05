import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { audited,textResult } from '../access';
import { financialProposal } from '../schemas';
export default defineTool({
 name:'request_financial_operation',title:'Solicitar autorização financeira',description:'Prepara criação de boleto/PIX de lançamento existente ou alteração/cancelamento/exclusão lógica de cobrança. NÃO executa. Sueli deve revisar e confirmar pessoalmente na intranet. Use a mesma request_key ao retentar.',
 inputSchema:{request_key:z.string().uuid(),proposal:financialProposal},
 annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'request_financial_operation',async db=>{
 const {data:role,error:roleError}=await db.rpc('get_financial_role',{_user_id:ctx.getUserId()}); if(roleError || !['operator','manager'].includes(String(role))) throw new Error('Write permission required');
 const p=args.proposal;
 let payload:Record<string,unknown>=p.payload;
 if(p.operation==='create_charge') { const {data,error}=await db.from('fin_lancamentos').select('id,status,tipo,cliente_advbox_id,valor,data_vencimento,descricao').eq('id',p.payload.lancamento_id).is('deleted_at',null).single(); if(error || !data || data.tipo!=='receita' || ['recebido','pago'].includes(data.status) || !data.cliente_advbox_id) throw new Error('Unpaid linked revenue required');
 const {data:c,error:ce}=await db.from('advbox_clients').select('name,cpf,cnpj,document,email,phone').eq('advbox_id',data.cliente_advbox_id).single(); const cpf=String(c?.cpf || c?.cnpj || c?.document || '').replace(/\D/g,'');if(ce || !c?.name || ![11,14].includes(cpf.length))throw new Error('Verified client required');
 payload={...p.payload,customer_name:c.name,customer_cpf_cnpj:cpf,customer_email:c.email,customer_phone:c.phone,value:Number(data.valor),due_date:data.data_vencimento,description:data.descricao}; }
 else { const {data,error}=await db.from('asaas_charges').select('asaas_id,status,customer_name,value,due_date').eq('asaas_id',p.payload.asaas_id).single(); if(error || !data || ['RECEIVED','CONFIRMED','RECEIVED_IN_CASH','REFUNDED','DELETED'].includes(data.status)) throw new Error('Active unpaid charge required'); payload={...p.payload,review_snapshot:{customer_name:data.customer_name,value:Number(data.value),due_date:data.due_date}}; }
 const {data,error}=await db.rpc('mcp_request_operation',{p_operation:p.operation,p_payload:payload,p_request_key:args.request_key}); if(error) throw error;
 return textResult({request_id:data,status:'awaiting_human_confirmation',review_url:'https://intranetscd.lovable.app/integracoes/mcp',message:'Nenhuma operação financeira foi executada. Sueli deve confirmar pessoalmente na intranet.'});
 },true)
});
