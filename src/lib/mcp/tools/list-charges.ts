import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging,date } from '../schemas';
import { audited,textResult } from '../access';
export default defineTool({
 name:'list_charges',title:'Consultar cobranças Asaas sincronizadas',description:'Consultar cobranças Asaas sincronizadas com paginação, campos selecionados e permissões atuais. Dados locais; datas de sincronização são informadas.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional()},annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_charges',async db=>{
 let q=db.from('asaas_charges').select('asaas_id,asaas_customer_id,customer_name,billing_type,value,due_date,payment_date,status,last_sync_at',{count:'exact'}).order('asaas_id').range(args.offset,args.offset+args.limit-1);
 if(args.search) q=q.ilike('customer_name',`%${args.search.replace(/[%_]/g,'')}%`);
 const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
 return textResult({source:'local_cache',rows:data??[],total:count,nextOffset:count && args.offset+args.limit<count?args.offset+args.limit:null});
 },true)
});
