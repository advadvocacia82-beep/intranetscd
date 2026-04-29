// Hook local: lê advbox_clients e devolve no MESMO shape de useAdvboxBirthdays
// (cada item com { id, name, identification, email, cellphone, phone, birthdate, ... })
// para evitar refatoração invasiva na página de Aniversariantes.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { mapAdvboxClient } from "@/lib/advboxLocalAdapter";

export function useAdvboxBirthdaysLocal() {
  return useQuery({
    queryKey: ["advbox_local", "birthdays"],
    queryFn: async () => {
      // pegamos todos os clientes; o filtro por aniversário acontece no front (já existia)
      const { data, error } = await supabase
        .from("advbox_clients")
        .select("*")
        .limit(5000);
      if (error) throw error;
      const mapped = (data ?? []).map(mapAdvboxClient).filter((c) => !!c.birthdate);
      // shape compatível com useAdvboxBirthdays (que devolvia { data: [...] } ou array)
      return { data: mapped };
    },
    staleTime: 1000 * 60 * 5,
  });
}
