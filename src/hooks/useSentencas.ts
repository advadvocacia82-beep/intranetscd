import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
export function useSentencas() {
 return useQuery({queryKey:['sentencas'],queryFn:async()=>{ const rows=[]; for(let offset=0;;offset+=500) {const {data,error}=await supabase.from('sentencas').select('*,sentencas_recursos(*)').eq('validacao',false).order('created_at',{ascending:false}).range(offset,offset+499);if(error)throw error;rows.push(...data);if(data.length<500)break;}return rows;},staleTime:300000,refetchOnWindowFocus:false});
}