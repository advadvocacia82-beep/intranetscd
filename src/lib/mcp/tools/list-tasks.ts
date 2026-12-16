import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { paging, date } from '../schemas';
import { audited, diaDeHoje, pagina, termo } from '../access';
export default defineTool({
 name:'list_tasks',title:'Consultar tarefas ADVBox',
 description:'Tarefas do ADVBox (cópia local, sincronizada de hora em hora). Filtros: situação (pendentes, concluídas, atrasadas), responsável (nome), cliente, processo e prazo. Ordenadas pelo prazo. Para o resumo por colaborador use tasks_summary.',
 inputSchema:{...paging,search:z.string().trim().min(1).max(100).optional().describe('Texto da tarefa, cliente ou número do processo'),
  situacao:z.enum(['pendentes','concluidas','atrasadas','todas']).default('pendentes'),
  responsavel:z.string().trim().min(2).max(80).optional().describe('Parte do nome do responsável'),
  from:date.optional().describe('Prazo a partir de'),to:date.optional().describe('Prazo até')},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'list_tasks',async db=>{
  let q=db.from('advbox_tarefas_cache').select('advbox_task_id,lawsuit_id,process_number,task,customers_display,status,date_deadline,responsible,concluida_em,synced_at',{count:'exact'})
   .order('date_deadline',{ascending:true,nullsFirst:false}).order('id').range(args.offset,args.offset+args.limit-1);
  if(args.situacao==='pendentes') q=q.neq('status','completed');
  if(args.situacao==='concluidas') q=q.eq('status','completed');
  if(args.situacao==='atrasadas') q=q.neq('status','completed').lt('date_deadline',diaDeHoje()).neq('date_deadline','');
  if(args.responsavel) q=q.ilike('responsible',`%${termo(args.responsavel)}%`);
  if(args.from) q=q.gte('date_deadline',args.from); if(args.to) q=q.lte('date_deadline',`${args.to} 23:59:59`);
  const t=termo(args.search); if(t) q=q.or(`task.ilike.%${t}%,customers_display.ilike.%${t}%,process_number.ilike.%${t}%`);
  const {data,error,count}=await q.abortSignal(ctx.signal); if(error) throw error;
  return pagina(data,count,args.offset,args.limit,{hoje:diaDeHoje()});
 },false)
});
