import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging } from '../schemas';
import { audited, pagina, termo } from '../access';
export default defineTool({
 name:'list_contracts',title:'Consultar contratos',
 description:'Contratos de honorários (mais recentes primeiro). Busca pelo nome do cliente; filtro por situação.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional(),status:z.string().trim().min(2).max(40).optional()},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_contracts',async db=>{
  let q=db.from('contratos_honorarios').select('id,cliente_nome,valor_honorarios,forma_pagamento,status,created_at',{count:'exact'}).order('created_at',{ascending:false}).order('id').range(args.offset,args.offset+args.limit-1);
  const t=termo(args.search); if(t) q=q.ilike('cliente_nome',`%${t}%`);
  if(args.status) q=q.eq('status',args.status);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit);
 },false)
});
