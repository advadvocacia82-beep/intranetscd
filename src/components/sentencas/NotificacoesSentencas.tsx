import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
export function useAvisosSentencas() {
 const {user}=useAuth();return useQuery({queryKey:['sentencas-avisos',user?.id],enabled:Boolean(user),queryFn:async()=>{const {data,error}=await supabase.from('notifications').select('id,title,body,link,created_at').eq('type','sentencas').eq('is_read',false).order('created_at',{ascending:false}).limit(50);if(error)throw error;return data;},refetchInterval:60000,refetchOnWindowFocus:false});
}
export default function NotificacoesSentencas({onClose}:{onClose:()=>void}) {
 const q=useAvisosSentencas();const nav=useNavigate();return <div className="max-h-72 overflow-auto">{q.error?<p className="p-4 text-sm text-destructive">Não foi possível carregar os avisos.</p>:q.data?.length===0?<p className="p-6 text-sm text-muted-foreground text-center">Nenhum aviso de sentença pendente.</p>:q.data?.map(n=><Button key={n.id} variant="ghost" className="w-full h-auto py-3 px-4 flex-col items-start text-left whitespace-normal border-b rounded-none" onClick={async()=>{await supabase.from('notifications').update({is_read:true}).eq('id',n.id);q.refetch();onClose();if(n.link)nav(n.link);}}><span className="text-sm font-medium">{n.title}</span><span className="text-xs text-muted-foreground">{n.body}</span></Button>)}</div>;
}