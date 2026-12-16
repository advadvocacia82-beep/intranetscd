import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_financial_clients',title:'Consultar clientes financeiros',
 description:'Clientes cadastrados no Asaas (cópia local). Busca por nome ou CPF/CNPJ.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional()},annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_financial_clients',async db=>{
  let q=db.from('asaas_customers').select('asaas_id,name,cpf_cnpj,email,last_synced_at',{count:'exact'}).order('name').order('asaas_id').range(args.offset,args.offset+args.limit-1);
  const t=termo(args.search); const dig=t.replace(/\D/g,'');
  if(t) q=dig.length>=6 ? q.or(`cpf_cnpj.ilike.%${dig}%,name.ilike.%${t}%`) : q.ilike('name',`%${t}%`);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },true)
});
