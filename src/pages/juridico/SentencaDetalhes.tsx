import { useState } from 'react';
import { Link,useParams } from 'react-router-dom';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Tabs,TabsContent,TabsList,TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft,Edit,ExternalLink,ShieldCheck } from 'lucide-react';
import { resultados,dataBr,moeda } from '@/lib/sentencas';
import SentencaForm from '@/components/sentencas/SentencaForm';
import DocumentosSentenca from '@/components/sentencas/DocumentosSentenca';
import AnaliseSentenca from '@/components/sentencas/AnaliseSentenca';
import RecursosSentenca from '@/components/sentencas/RecursosSentenca';
import CumprimentoSentenca from '@/components/sentencas/CumprimentoSentenca';
import HistoricoSentenca from '@/components/sentencas/HistoricoSentenca';
import { useSystemModules } from '@/hooks/useSystemModules';
export default function SentencaDetalhes() {
 const {id}=useParams();const [editing,setEditing]=useState(false);const cache=useQueryClient();const modules=useSystemModules();
 const q=useQuery({queryKey:['sentencas-detalhe',id],enabled:Boolean(id),queryFn:async()=>{if(!id)throw new Error('Sentença não identificada.');const {data,error}=await supabase.from('sentencas').select('*').eq('id',id).single();if(error)throw error;return data;}});
 if(!modules.isLoading&&!modules.enabledModules.has('sentencas'))return <p>Sentenças está desativado.</p>;
 if(q.isLoading)return <p>Carregando sentença…</p>;if(q.error||!q.data)return <div className="space-y-4"><p>Sentença não encontrada ou acesso não autorizado.</p><Button asChild variant="outline"><Link to="/juridico/sentencas">Voltar</Link></Button></div>;
 const s=q.data;const refresh=()=>{q.refetch();cache.invalidateQueries({queryKey:['sentencas']});};
 return <div className="space-y-6 min-w-0"><div className="flex flex-wrap gap-3 items-center justify-between"><Button asChild variant="ghost"><Link to="/juridico/sentencas"><ArrowLeft className="mr-2 h-4 w-4"/>Sentenças</Link></Button><div className="flex gap-2"><Button variant="outline" onClick={()=>setEditing(true)}><Edit className="mr-2 h-4 w-4"/>Editar</Button>{s.lawsuit_advbox_id&&<Button asChild variant="outline"><Link to={`/juridico/processos/${s.lawsuit_advbox_id}`}><ExternalLink className="mr-2 h-4 w-4"/>Processo</Link></Button>}</div></div><header className="space-y-2"><h1 className="text-2xl font-display font-bold break-words">{s.cliente_nome}</h1><p className="font-mono text-sm break-words">{s.numero_processo}</p><p className="text-xs text-muted-foreground flex gap-2 items-center"><ShieldCheck className="h-4 w-4"/>Acesso restrito aos usuários autorizados</p></header>
 <Tabs defaultValue="dados"><div className="overflow-x-auto"><TabsList className="w-max"><TabsTrigger value="dados">Dados da Sentença</TabsTrigger><TabsTrigger value="documentos">Documento Original</TabsTrigger><TabsTrigger value="analise">Análise com IA</TabsTrigger><TabsTrigger value="recursos">Prazos e Recursos</TabsTrigger><TabsTrigger value="cumprimento">Cumprimento de Sentença</TabsTrigger><TabsTrigger value="historico">Histórico e Providências</TabsTrigger></TabsList></div>
 <TabsContent value="dados" className="space-y-6 pt-4"><dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{[['Resultado',resultados[s.resultado as keyof typeof resultados]||s.resultado],['Tribunal',s.tribunal],['Vara',s.vara],['Comarca',s.comarca],['Área',s.area],['Tipo de ação',s.tipo_acao],['Parte contrária',s.parte_contraria],['Advogado',s.responsavel_nome],['Magistrado',s.magistrado],['Tipo de decisão',s.tipo_decisao],['Sentença',dataBr(s.data_sentenca)],['Publicação',dataBr(s.data_publicacao)],['Intimação',dataBr(s.data_intimacao)],['Condenação',moeda(s.valor_condenacao)],['Honorários',moeda(s.honorarios)],['Custas',moeda(s.custas)]].map(([l,v])=><div key={l}><dt className="text-xs text-muted-foreground mb-1">{l}</dt><dd className="text-sm break-words">{v||'—'}</dd></div>)}</dl>{[['Resumo',s.resumo],['Obrigações',s.obrigacoes],['Observações',s.observacoes]].map(([l,v])=><section key={l} className="border-t pt-4"><h3 className="font-medium mb-2">{l}</h3><p className="text-sm whitespace-pre-wrap break-words">{v||'—'}</p></section>)}</TabsContent>
 <TabsContent value="documentos" className="pt-4"><DocumentosSentenca id={s.id}/></TabsContent><TabsContent value="analise" className="pt-4"><AnaliseSentenca id={s.id} processo={s.numero_processo}/></TabsContent><TabsContent value="recursos" className="pt-4"><RecursosSentenca sentenca={s}/></TabsContent><TabsContent value="cumprimento" className="pt-4"><CumprimentoSentenca sentenca={s} onSaved={refresh}/></TabsContent><TabsContent value="historico" className="pt-4"><HistoricoSentenca sentenca={s}/></TabsContent></Tabs>
 <SentencaForm open={editing} onClose={()=>setEditing(false)} initial={s} onSaved={refresh}/></div>;
}