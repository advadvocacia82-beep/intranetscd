import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging,date } from '../schemas';
import { audited,textResult } from '../access';
export default defineTool({
 name:'list_transactions',title:'Consultar receitas e despesas',description:'Consultar receitas e despesas com paginação, campos selecionados e permissões atuais. Dados locais; datas de sincronização são informadas.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional(),type:z.enum(["receita","despesa"]).optional(),from:date.optional(),to:date.optional()},annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_transactions',async db=>{
 let q=db.from('fin_lancamentos').select('id,tipo,valor,data_vencimento,data_pagamento,status,categoria,cliente_nome,descricao,asaas_charge_id,origem,updated_at',{count:'exact'}).order('id').range(args.offset,args.offset+args.limit-1);
 if(args.search) q=q.ilike('cliente_nome',`%${args.search.replace(/[%_]/g,'')}%`);
 if(args.type) q=q.eq("tipo",args.type); if(args.from) q=q.gte("data_vencimento",args.from); if(args.to) q=q.lte("data_vencimento",args.to); q=q.is("deleted_at",null);
 const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
 return textResult({source:'local_cache',rows:data??[],total:count,nextOffset:count && args.offset+args.limit<count?args.offset+args.limit:null});
 },true)
});
