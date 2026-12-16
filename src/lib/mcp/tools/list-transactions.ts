import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging, date } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_transactions',title:'Consultar receitas e despesas',
 description:'Lançamentos do Financeiro (receitas e despesas; sem os excluídos). Busca por cliente ou descrição; filtros por tipo, situação e período de vencimento (ou de pagamento com date_field=pagamento). Ordenados pela data mais recente.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional(),type:z.enum(['receita','despesa']).optional(),
  status:z.enum(['pendente','recebido','pago','atrasado','cancelado']).optional(),from:date.optional(),to:date.optional(),
  date_field:z.enum(['vencimento','pagamento']).default('vencimento')},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_transactions',async db=>{
  const campo=args.date_field==='pagamento'?'data_pagamento':'data_vencimento';
  let q=db.from('fin_lancamentos').select('id,tipo,valor,data_vencimento,data_pagamento,status,categoria,cliente_nome,descricao,asaas_charge_id,origem,updated_at',{count:'exact'})
   .is('deleted_at',null).order(campo,{ascending:false,nullsFirst:false}).order('id').range(args.offset,args.offset+args.limit-1);
  const t=termo(args.search); if(t) q=q.or(`cliente_nome.ilike.%${t}%,descricao.ilike.%${t}%`);
  if(args.type) q=q.eq('tipo',args.type); if(args.status) q=q.eq('status',args.status);
  if(args.from) q=q.gte(campo,args.from); if(args.to) q=q.lte(campo,args.to);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },true)
});
