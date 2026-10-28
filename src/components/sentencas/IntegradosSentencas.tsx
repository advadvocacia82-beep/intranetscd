import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { dataBr } from '@/lib/sentencas';
export default function IntegradosSentencas({tipo}:{tipo:'prazos'|'tarefas'}) {
 const q=useQuery({queryKey:['sentencas-integrados',tipo],queryFn:async()=>{if(tipo==='prazos'){const {data,error}=await supabase.from('prazos_processuais').select('id,titulo,status,data_prazo,sentenca_id').not('sentenca_id','is',null).order('data_prazo');if(error)throw error;return data.map(r=>({...r,data:r.data_prazo}));}const {data,error}=await supabase.from('tarefas_processuais').select('id,titulo,status,prazo,sentenca_id').not('sentenca_id','is',null).order('prazo');if(error)throw error;return data.map(r=>({...r,data:r.prazo}));}});
 return <section className="space-y-3 py-4">{q.isLoading?<p>Carregando…</p>:q.error?<p className="text-destructive">Não foi possível consultar os vínculos.</p>:q.data?.length===0?<p className="text-muted-foreground">Nenhum {tipo==='prazos'?'prazo':'tarefa'} vinculado a sentenças.</p>:q.data?.map(r=><div key={r.id} className="flex items-center justify-between gap-3 border-b py-3"><div><p className="font-medium text-sm">{r.titulo}</p><p className="text-xs text-muted-foreground">{dataBr(r.data)} · {r.status}</p></div><Button asChild variant="outline"><Link to={`/juridico/sentencas/${r.sentenca_id}`}>Abrir sentença</Link></Button></div>)}</section>;
}