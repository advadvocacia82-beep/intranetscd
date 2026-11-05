import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Users, FileCheck, CheckSquare, RefreshCw, Send, Save, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { useSystemModules } from '@/hooks/useSystemModules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { REGISTRATION_REPORT_SECTOR, registrationMessage, registrationReport, weekRange, type RegistrationData } from '@/lib/advboxRegistrationReport';
import { advboxProxyGet } from '@/lib/advboxProxy';

type Group = { group_id: string; group_name: string };
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fmt = (s: string) => s.split('-').reverse().join('/');

export default function CadastrosSemanais() {
 const { isAdmin, loading } = useUserRole();
 const { enabledModules, isLoading: modulesLoading } = useSystemModules();
 const [day,setDay] = useState(today);
 const [groups,setGroups] = useState<Group[]>([]);
 const [group,setGroup] = useState<Group | null>(null);
 const [busy,setBusy] = useState<string | null>(null);
 const [confirm,setConfirm] = useState(false);
 const allowed = isAdmin && enabledModules.has('cadastros_semanais');
 const dataQuery = useQuery({queryKey:['registration-report-data'],enabled:allowed,queryFn:async()=>{const {data,error}=await supabase.rpc('advbox_registration_report_data');if(error) throw error;return data as unknown as RegistrationData;}});
 const config = useQuery({queryKey:['registration-report-config'],enabled:allowed,queryFn:async()=>{const {data,error}=await supabase.from('advbox_registration_report_config').select('*').eq('id','secretaria').maybeSingle();if(error)throw error;return data;}});
 const logs = useQuery({queryKey:['registration-report-logs'],enabled:allowed,queryFn:async()=>{const {data,error}=await supabase.from('advbox_registration_report_logs').select('*').order('created_at',{ascending:false}).limit(15);if(error)throw error;return data || [];}});
 const selected = group || (config.data?.group_id ? {group_id:config.data.group_id,group_name:config.data.group_name || config.data.group_id} : null);
 const baseReport = dataQuery.data && /^\d{4}-\d{2}-\d{2}$/.test(day) ? registrationReport(dataQuery.data,day) : null;
 const histories = useQuery({queryKey:['registration-process-history',baseReport?.start,baseReport?.processes.map(p=>p.id).join(',')],enabled:allowed && !!baseReport,queryFn:async()=>{
   const tasks: RegistrationData['tasks'] = [];
   for(const process of baseReport?.processes || []) {
     const response=await advboxProxyGet<{data?:Record<string,unknown>[]}|Record<string,unknown>[]>(`history/${process.id}`);
     const rows=Array.isArray(response)?response:response.data;
     if(!Array.isArray(rows))throw new Error('O histórico de tarefas não retornou uma lista válida.');
     for(const [index,row] of rows.entries()){
       const users=Array.isArray(row.users)?row.users as {name?:string;completed?:unknown}[]:[];
       const completed=row.status==='completed' || row.completed===true || !!row.completed_at || (users.length>0 && users.every(u=>!!u.completed));
       tasks.push({id:String(row.id || row.post_id || `history:${process.id}:${row.task}:${row.date}:${index}`),processId:process.id,title:String(row.task || row.title || 'Tarefa sem título'),status:completed?'completed':'pending',responsible:users.map(u=>u.name).filter(Boolean).join(', '),created:String(row.created_at || ''),syncedAt:new Date().toISOString()});
     }
     await new Promise(resolve=>setTimeout(resolve,2100));
   }
   return tasks;
 }});
 const report = dataQuery.data && baseReport ? registrationReport({...dataQuery.data,tasks:[...dataQuery.data.tasks,...(histories.data || [])]},day) : null;
 const message = report ? registrationMessage(report) : '';
 const stale = !dataQuery.data?.syncedAt || Date.now()-new Date(dataQuery.data.syncedAt).getTime()>86400000;
 const act = async (name:string,fn:()=>Promise<void>) => {setBusy(name);try{await fn();}catch(e){toast.error(e instanceof Error ? e.message : 'Não foi possível concluir. Tente novamente.');}finally{setBusy(null);}};
 const invoke = async (name:string,body:Record<string,unknown>) => {
   const {data,error}=await supabase.functions.invoke(name,{body});
   if(error){const context=(error as {context?:Response}).context;const detail=await context?.json().catch(()=>null);throw new Error(detail?.error || error.message);}
   if(data?.error || data?.ok===false || data?.success===false)throw new Error(data.error || 'A sincronização não foi concluída');
   return data;
 };
 const sync = () => act('sync',async()=>{
   for(const name of ['advbox-clients-sync','advbox-lawsuits-sync','advbox-sync-history']){
     const result=await invoke(name,{});
     if(result.errors?.length || typeof result.errors==='number' && result.errors>0 || typeof result.total==='number' && result.totalSynced<result.total) throw new Error('O ADVBox retornou uma sincronização incompleta. Atualize novamente antes de enviar.');
   }
   await dataQuery.refetch();await histories.refetch();toast.success('Clientes, processos e tarefas atualizados');
 });
 const save = () => act('save',async()=>{if(!selected)throw new Error('Escolha o grupo da secretaria');const {error}=await supabase.from('advbox_registration_report_config').upsert({id:'secretaria',group_id:selected.group_id,group_name:selected.group_name,updated_at:new Date().toISOString()});if(error)throw error;await config.refetch();toast.success('Grupo salvo');});
 const send = () => act('send',async()=>{
   if(!report || !selected)throw new Error('Escolha a semana e o grupo');
   if(stale || report.unknownDates || !histories.isSuccess || histories.isFetching)throw new Error('Atualize e confira os dados antes de enviar');
   if(message.length>30000)throw new Error('O relatório é grande demais para uma mensagem. Consulte os detalhes na tela.');
   const {data:lock,error}=await supabase.from('advbox_registration_report_logs').insert({week_start:report.start,week_end:report.end,group_id:selected.group_id,group_name:selected.group_name,clients_count:report.clients.length,processes_count:report.newProcesses.length,tasks_count:report.tasks.length}).select('id').single();
   if(error)throw new Error(error.code==='23505' ? 'Esta semana já tem um envio registrado para esse grupo. Confira o histórico para evitar duplicação.' : error.message);
   let status:'sent'|'uncertain'='uncertain'; let messageId:string|null=null;let failure:string|null=null;
   try{const result=await invoke('zapi-send-message',{sector:REGISTRATION_REPORT_SECTOR,phone:selected.group_id,content:message,messageType:'text'});messageId=result.messageId || result.zapiMessageId || result.zapi_message_id || result.data?.messageId || null;if(!messageId)throw new Error('A Z-API não retornou confirmação. Confira o grupo antes de tentar novamente.');status='sent';}
   catch(e){failure=e instanceof Error?e.message:'Envio sem confirmação';throw e;}
   finally{const {error:logError}=await supabase.from('advbox_registration_report_logs').update({status,message_id:messageId,error_message:failure}).eq('id',lock.id);await logs.refetch();if(logError)toast.error('Não foi possível atualizar o histórico; confira a entrega no grupo.');}
   toast.success('Relatório aceito pelo WhatsApp Escritório');
 });
 const move = (delta:number) => {const range=weekRange(day);const d=new Date(`${range.start}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+delta);setDay(d.toISOString().slice(0,10));};
 if(loading || modulesLoading)return <p className="p-6 text-muted-foreground">Carregando...</p>;
 if(!allowed)return <div className="p-6"><h1 className="text-xl font-semibold">Cadastros semanais</h1><p className="mt-3 text-muted-foreground">{!isAdmin?'Relatório reservado aos administradores.':'Este menu está desativado nas configurações.'}</p></div>;
 return <main className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
   <header className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">Cadastros semanais</h1><p className="text-sm text-muted-foreground">ADVBox · Secretaria · WhatsApp Escritório</p></div><Button variant="outline" disabled={!!busy} onClick={sync}><RefreshCw className={`mr-2 h-4 w-4 ${busy==='sync'?'animate-spin':''}`} />{busy==='sync'?'Atualizando...':'Sincronizar ADVBox'}</Button></header>
   <section className="flex flex-wrap items-end gap-3 border-b border-border pb-5"><div className="space-y-2"><Label htmlFor="report-week">Semana de referência</Label><Input id="report-week" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}} /></div><Button variant="outline" size="icon" aria-label="Semana anterior" onClick={()=>move(-7)}><ChevronLeft className="h-4 w-4"/></Button><Button variant="outline" size="icon" aria-label="Próxima semana" onClick={()=>move(7)}><ChevronRight className="h-4 w-4"/></Button>{report && <p className="py-2 text-sm">{fmt(report.start)} a {fmt(report.end)}</p>}</section>
   {(dataQuery.error || config.error || logs.error || histories.error) && <p role="alert" className="text-destructive">Não foi possível carregar todos os dados. <Button variant="link" onClick={()=>{void dataQuery.refetch();void config.refetch();void logs.refetch();void histories.refetch();}}>Tentar novamente</Button></p>}
   {histories.isFetching && <p className="text-sm text-muted-foreground">Conferindo o histórico de tarefas dos processos no ADVBox...</p>}
   {dataQuery.isLoading && <p className="text-muted-foreground">Consultando cadastros...</p>}
   {report && <><div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{[{label:'Clientes novos',value:report.clients.length,Icon:Users},{label:'Processos novos na semana',value:report.newProcesses.length,Icon:FileCheck},{label:'Tarefas dos clientes novos',value:report.tasks.length,Icon:CheckSquare}].map(({label,value,Icon})=><div key={label} className="rounded-lg border border-border bg-card p-4"><Icon className="mb-3 h-5 w-5 text-primary"/><p className="text-3xl font-semibold">{value}</p><p className="text-sm text-muted-foreground">{label}</p></div>)}</div>
     <p className="text-sm text-muted-foreground">{report.processes.length} processos vinculados aos novos clientes · {report.completed.length} tarefas concluídas no histórico · {report.tasks.length-report.completed.length} pendentes</p>
     <p className={`text-sm ${stale || report.unknownDates?'text-destructive':'text-muted-foreground'}`}>Última atualização: {dataQuery.data?.syncedAt?new Date(dataQuery.data.syncedAt).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}):'Não disponível'}{stale?' · Atualize antes de enviar.':''}{report.unknownDates?` · ${report.unknownDates} registros sem data oficial, fora da contagem.`:''}</p>
     <section className="space-y-3"><h2 className="text-lg font-semibold">Clientes e acompanhamento</h2>{!report.clients.length && <p className="py-6 text-muted-foreground">Nenhum cliente novo nesta semana.</p>}{report.clients.map(c=><details key={c.id} className="border-b border-border py-3"><summary className="cursor-pointer font-medium">{c.name || 'Nome não informado'} <span className="text-sm font-normal text-muted-foreground">· {report.processes.filter(p=>p.clientIds.some(id=>Number(id)===c.id)).length} processos</span></summary><div className="space-y-3 py-3">{report.processes.filter(p=>p.clientIds.some(id=>Number(id)===c.id)).map(p=><div key={p.id}><Link className="font-medium text-primary underline" to={`/juridico/processos/${p.id}`}>{p.number || `Processo ADVBox ${p.id}`}</Link><p className="text-sm text-muted-foreground">{p.name || 'Tipo não informado'}</p><ul className="mt-2 space-y-2">{report.tasks.filter(t=>t.processId===p.id).map(t=><li key={t.id} className="break-words text-sm">{t.status==='completed'?'✓':'○'} {t.title} — {t.responsible || 'Responsável não informado'} <span className="text-muted-foreground">({t.status==='completed'?'Concluída':'Pendente'})</span></li>)}</ul>{!report.tasks.some(t=>t.processId===p.id)&&<p className="text-sm text-muted-foreground">Sem tarefas registradas neste processo.</p>}</div>)}</div></details>)}</section>
   </>}
   <section className="space-y-4 border-t border-border pt-6"><h2 className="text-lg font-semibold">Envio para a secretaria</h2><div className="flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1 space-y-2"><Label>Grupo · WhatsApp Escritório</Label><Select value={selected?.group_id || '__none__'} onValueChange={id=>setGroup(groups.find(g=>g.group_id===id) || null)}><SelectTrigger><SelectValue placeholder="Escolher grupo"/></SelectTrigger><SelectContent><SelectItem value="__none__">Escolher grupo</SelectItem>{selected && !groups.some(g=>g.group_id===selected.group_id) && <SelectItem value={selected.group_id}>{selected.group_name}</SelectItem>}{groups.map(g=><SelectItem key={g.group_id} value={g.group_id}>{g.group_name || g.group_id}</SelectItem>)}</SelectContent></Select></div><Button variant="outline" disabled={!!busy} onClick={()=>act('groups',async()=>{const r=await invoke('zapi-list-groups',{sector:REGISTRATION_REPORT_SECTOR});setGroups(r.groups || []);if(!r.groups?.length)toast.info('Nenhum grupo encontrado no WhatsApp Escritório');})}><RefreshCw className="mr-2 h-4 w-4"/>Buscar grupos</Button><Button variant="outline" disabled={!!busy || !selected} onClick={save}><Save className="mr-2 h-4 w-4"/>Salvar grupo</Button></div>
    <details><summary className="cursor-pointer text-sm font-medium">Prévia do relatório</summary><pre className="mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap break-words bg-muted p-4 font-sans text-sm">{message || 'Selecione uma semana.'}</pre></details><Button disabled={!!busy || !selected || !report || stale || !!report.unknownDates || !histories.isSuccess || histories.isFetching} onClick={()=>setConfirm(true)}><Send className="mr-2 h-4 w-4"/>{busy==='send'?'Enviando...':'Enviar relatório da semana'}</Button>
   </section>
   <section className="space-y-3 border-t border-border pt-6"><h2 className="text-lg font-semibold">Histórico de envios</h2>{!logs.data?.length?<p className="text-sm text-muted-foreground">Nenhum relatório enviado.</p>:logs.data.map(log=><div key={log.id} className="border-b border-border py-3 text-sm"><p className="font-medium">{fmt(log.week_start)} a {fmt(log.week_end)} · {log.group_name}</p><p className="text-muted-foreground">{log.status==='sent'?'Aceito pela Z-API':log.status==='sending'?'Envio em andamento — confira o grupo':'Sem confirmação — confira o grupo'} · {log.clients_count} clientes · {log.processes_count} processos</p>{log.error_message&&<p className="text-destructive">{log.error_message}</p>}</div>)}</section>
   <AlertDialog open={confirm} onOpenChange={setConfirm}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Enviar relatório?</AlertDialogTitle><AlertDialogDescription>Enviar a semana {report && `${fmt(report.start)} a ${fmt(report.end)}`} para {selected?.group_name}, pelo WhatsApp Escritório.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={()=>void send()}>Confirmar envio</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </main>;
}