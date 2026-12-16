import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging, date } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_charges',title:'Consultar cobranças Asaas sincronizadas',
 description:'Cobranças do Asaas (cópia local; para o valor ao vivo use consult_asaas). Filtros: cliente, situação e vencimento. Ordenadas pelo vencimento mais recente.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional().describe('Nome do cliente'),
  status:z.enum(['PENDING','OVERDUE','RECEIVED','CONFIRMED','RECEIVED_IN_CASH','REFUNDED']).optional(),from:date.optional(),to:date.optional()},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_charges',async db=>{
  let q=db.from('asaas_charges').select('asaas_id,asaas_customer_id,customer_name,billing_type,value,due_date,payment_date,status,last_sync_at',{count:'exact'})
   .order('due_date',{ascending:false}).order('asaas_id').range(args.offset,args.offset+args.limit-1);
  const t=termo(args.search); if(t) q=q.ilike('customer_name',`%${t}%`);
  if(args.status) q=q.eq('status',args.status); if(args.from) q=q.gte('due_date',args.from); if(args.to) q=q.lte('due_date',args.to);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },true)
});
