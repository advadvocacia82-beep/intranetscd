import { defineTool } from '@lovable.dev/mcp-js';
import { audited,textResult } from '../access';
import { date } from '../schemas';
export default defineTool({name:'financial_report',title:'Relatório financeiro por período',description:'Totais de receitas e despesas recebidas/pagas e pendentes por vencimento no período, com RLS e fonte local. Não substitui conciliação bancária.',inputSchema:{from:date,to:date},annotations:{readOnlyHint:true,openWorldHint:true},handler:({from,to},ctx)=>audited(ctx,'financial_report',async db=>{if(from>to) throw new Error('Invalid period'); const {data,error}=await db.rpc('mcp_financial_report',{p_from:from,p_to:to});if(error) throw error;return textResult(data);},true)});
