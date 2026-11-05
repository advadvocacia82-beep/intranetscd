import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging,date } from '../schemas';
import { audited,textResult } from '../access';
export default defineTool({
 name:'list_contracts',title:'Consultar contratos',description:'Consultar contratos com paginação, campos selecionados e permissões atuais. Dados locais; datas de sincronização são informadas.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional()},annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_contracts',async db=>{
 let q=db.from('contratos_honorarios').select('id,cliente_nome,valor_honorarios,forma_pagamento,status,created_at',{count:'exact'}).order('id').range(args.offset,args.offset+args.limit-1);
 if(args.search) q=q.ilike('cliente_nome',`%${args.search.replace(/[%_]/g,'')}%`);
 const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
 return textResult({source:'local_cache',rows:data??[],total:count,nextOffset:count && args.offset+args.limit<count?args.offset+args.limit:null});
 },false)
});
