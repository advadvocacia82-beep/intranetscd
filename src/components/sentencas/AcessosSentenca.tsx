import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useUserRole } from '@/hooks/useUserRole';
import { Button } from '@/components/ui/button';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
export default function AcessosSentenca({id}:{id:string}) {
 const {isAdmin}=useUserRole();const [user,setUser]=useState('__none__');
 const profiles=useQuery({queryKey:['sentencas-acesso-perfis'],enabled:isAdmin,queryFn:async()=>{const {data,error}=await supabase.rpc('get_all_profiles');if(error)throw error;return data.filter(p=>p.approved);}});
 const q=useQuery({queryKey:['sentencas-acessos',id],enabled:isAdmin,queryFn:async()=>{const {data,error}=await supabase.from('sentencas_acessos').select('user_id').eq('sentenca_id',id);if(error)throw error;return data;}});
 const add=async()=>{if(user==='__none__'||!window.confirm('Autorizar este colaborador a acessar a sentença e seus documentos restritos?'))return;const {error}=await supabase.from('sentencas_acessos').insert({sentenca_id:id,user_id:user});if(error)toast.error(error.message);else{toast.success('Acesso concedido.');q.refetch();}};
 if(!isAdmin)return null;return <section className="space-y-3 border-t pt-4"><h3 className="font-semibold">Acessos autorizados</h3><div className="flex flex-wrap gap-2"><Select value={user} onValueChange={setUser}><SelectTrigger className="w-full sm:w-80"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="__none__">Selecionar colaborador</SelectItem>{profiles.data?.map(p=><SelectItem key={p.user_id} value={p.user_id}>{p.full_name||'Colaborador aprovado'}</SelectItem>)}</SelectContent></Select><Button disabled={user==='__none__'} onClick={add}>Conceder acesso</Button></div>{q.data?.map(a=><div key={a.user_id} className="flex justify-between items-center border-b py-2"><span className="text-sm">{profiles.data?.find(p=>p.user_id===a.user_id)?.full_name||'Colaborador autorizado'}</span><Button variant="outline" onClick={async()=>{if(!window.confirm('Revogar o acesso adicional deste colaborador?'))return;const {error}=await supabase.from('sentencas_acessos').delete().eq('sentenca_id',id).eq('user_id',a.user_id);if(error)toast.error(error.message);else q.refetch();}}>Revogar</Button></div>)}</section>;
}