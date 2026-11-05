import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging,date } from '../schemas';
import { audited,textResult } from '../access';
export default defineTool({
 name:'list_tasks',title:'Consultar tarefas ADVBox',description:'Consultar tarefas ADVBox com paginação, campos selecionados e permissões atuais. Dados locais; datas de sincronização são informadas.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional()},annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_tasks',async db=>{
 let q=db.from('advbox_tarefas_cache').select('advbox_task_id,lawsuit_id,process_number,task,status,date_deadline,responsible,synced_at',{count:'exact'}).order('advbox_task_id').range(args.offset,args.offset+args.limit-1);
 if(args.search) q=q.ilike('task',`%${args.search.replace(/[%_]/g,'')}%`);
 const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
 return textResult({source:'local_cache',rows:data??[],total:count,nextOffset:count && args.offset+args.limit<count?args.offset+args.limit:null});
 },false)
});
