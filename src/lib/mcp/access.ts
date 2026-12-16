import { ToolError, type ToolContext } from '@lovable.dev/mcp-js';
import { supabaseForUser } from './supabase';
import { diaFortaleza } from '../../../supabase/functions/_shared/tarefas-painel-core';
export async function access(ctx:ToolContext, financial=false, manager=false) {
 if(!ctx.isAuthenticated() || !ctx.getUserId() || !ctx.getClientId()) throw new ToolError('OAuth sign-in required');
 const db=supabaseForUser(ctx); const {data:approved,error}=await db.rpc('is_approved',{_user_id:ctx.getUserId()});
 if(error || approved!==true) throw new ToolError('Account approval required');
 if(financial) { const {data:role,error:roleError}=await db.rpc('get_financial_role',{_user_id:ctx.getUserId()}); if(roleError || !['viewer','operator','manager'].includes(String(role)) || (manager && role!=='manager')) throw new ToolError('Financial permission denied'); }
 return db;
}
export async function audited<T>(ctx:ToolContext,tool:string,work:(db:ReturnType<typeof supabaseForUser>)=>Promise<T>,financial=false) {
 const db=await access(ctx,financial);
 const started=await db.from('mcp_audit_logs').insert({user_id:ctx.getUserId(),client_id:ctx.getClientId(),tool,outcome:'started'});
 if(started.error) throw new ToolError('Audit unavailable; operation blocked');
 try { const result=await work(db); const logged=await db.from('mcp_audit_logs').insert({user_id:ctx.getUserId(),client_id:ctx.getClientId(),tool,outcome:'success'}); if(logged.error) throw new ToolError('Audit failed'); return result; }
 catch (e) { await db.from('mcp_audit_logs').insert({user_id:ctx.getUserId(),client_id:ctx.getClientId(),tool,outcome:'error'});
  // Mensagens escritas por nós (ToolError) são seguras e úteis ao assistente; erros técnicos continuam ocultos.
  if (e instanceof ToolError) throw e;
  throw new ToolError('Operation unavailable or permission denied. No automatic retry of financial requests.'); }
}
export function textResult(value:unknown) { return {content:[{type:'text' as const,text:JSON.stringify(value)}]}; }

/** Termo de busca seguro para ilike (sem curingas nem separadores do filtro .or). */
export function termo(v:string|undefined|null) { return String(v??'').replace(/[%_,()*\\"]/g,' ').trim(); }
/** Resultado paginado padrão. */
export function pagina(rows:unknown[]|null, count:number|null, offset:number, limit:number, extra:Record<string,unknown>={}) {
 return textResult({source:'local_cache',...extra,rows:rows??[],total:count,nextOffset:count && offset+limit<count?offset+limit:null});
}
/** Dia de hoje em Fortaleza (AAAA-MM-DD) — helper compartilhado, sem nova implementação de fuso. */
export function diaDeHoje() { return diaFortaleza(); }
