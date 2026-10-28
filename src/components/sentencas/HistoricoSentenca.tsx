import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import Campo from './Campo';
import { toast } from 'sonner';
import type { Sentenca } from '@/lib/sentencas';
import AcessosSentenca from './AcessosSentenca';
export default function HistoricoSentenca({sentenca}:{sentenca:Sentenca}) {
 const [title,setTitle]=useState('');const [date,setDate]=useState('');
 const history=useQuery({queryKey:['sentencas-historico',sentenca.id],queryFn:async()=>{const {data,error}=await supabase.from('sentencas_historico').select('*').eq('sentenca_id',sentenca.id).order('created_at',{ascending:false});if(error)throw error;return data;}});
 const tasks=useQuery({queryKey:['sentencas-tarefas',sentenca.id],queryFn:async()=>{const {data,error}=await supabase.from('tarefas_processuais').select('id,titulo,status,prazo').eq('sentenca_id',sentenca.id);if(error)throw error;return data;}});
 const create=async()=>{if(!window.confirm('Confirmar a atribuição desta providência ao responsável da sentença?'))return;const {error}=await supabase.rpc('sentencas_criar_tarefa',{p_sentenca:sentenca.id,p_titulo:title,p_prazo:date||null,p_responsavel:sentenca.responsavel_id||sentenca.created_by,p_confirmado:true});if(error)toast.error(error.message);else{toast.success('Providência atribuída.');setTitle('');setDate('');tasks.refetch();history.refetch();}};
 return <div className="space-y-5"><div className="grid md:grid-cols-2 gap-4"><Campo label="Providência" value={title} onChange={setTitle}/><Campo label="Data da providência" type="date" value={date} onChange={setDate}/></div><Button disabled={title.trim().length<3} onClick={create}>Atribuir tarefa</Button>{tasks.data?.map(t=><p className="text-sm border-b py-3" key={t.id}>{t.titulo} · {t.status}</p>)}<h3 className="font-semibold pt-3">Histórico de alterações</h3>{history.error&&<p className="text-destructive">Não foi possível consultar o histórico.</p>}{history.data?.map(h=><div key={h.id} className="border-l-2 border-primary/30 pl-4 py-2"><p className="text-sm">{h.acao.replace('sentencas_','').replace(':INSERT',': cadastro').replace(':UPDATE',': atualização')}</p><p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'})} · Autor: {h.autor_id||'Serviço autorizado'}</p></div>)}<AcessosSentenca id={sentenca.id}/></div>;
}