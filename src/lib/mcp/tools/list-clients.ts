import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_clients',title:'Consultar clientes ADVBox',
 description:'Clientes do ADVBox (cópia local). Busca por nome, CPF/CNPJ ou telefone. Use o advbox_id exato para consultar processos e tarefas do cliente.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional().describe('Nome, CPF/CNPJ ou telefone')},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_clients',async db=>{
  let q=db.from('advbox_clients').select('advbox_id,name,document,email,phone,updated_at',{count:'exact'}).order('name').order('advbox_id').range(args.offset,args.offset+args.limit-1);
  const t=termo(args.search); const dig=t.replace(/\D/g,'');
  if(t) q=dig.length>=6 ? q.or(`cpf_digits.ilike.%${dig}%,phone.ilike.%${dig}%,name.ilike.%${t}%`) : q.ilike('name',`%${t}%`);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },false)
});
