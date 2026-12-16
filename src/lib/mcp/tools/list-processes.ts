import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_processes',title:'Consultar processos ADVBox',
 description:'Processos do ADVBox (cópia local). Busca por número do processo, nome da pasta ou nome do cliente; filtro pelo advbox_id do cliente. Ordenados pela última movimentação.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional().describe('Número, pasta ou cliente'),customer_id:z.number().int().positive().optional().describe('advbox_id do cliente')},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_processes',async db=>{
  let q=db.from('advbox_lawsuits').select('advbox_id,number,name,status,phase,area,court,customer_id,customer_name,responsible_name,last_movement_at,updated_at',{count:'exact'})
   .order('last_movement_at',{ascending:false,nullsFirst:false}).order('advbox_id').range(args.offset,args.offset+args.limit-1);
  if(args.customer_id) q=q.eq('customer_id',args.customer_id);
  const t=termo(args.search); const dig=t.replace(/\D/g,'');
  if(t) q=dig.length>=6 ? q.or(`number.ilike.%${dig.slice(0,7)}%,name.ilike.%${t}%,customer_name.ilike.%${t}%`) : q.or(`name.ilike.%${t}%,customer_name.ilike.%${t}%`);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },false)
});
