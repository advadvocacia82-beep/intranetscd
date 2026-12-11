// Hook: lê advbox_birthdays (tabela dedicada) e devolve no shape esperado pela página.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAdvboxBirthdaysLocal() {
  return useQuery({
    queryKey: ["advbox_birthdays_table"],
    queryFn: async () => {
      const all: any[] = [];
      const pageSize = 1000;
      let from = 0;
      while (true) {
        const { data, error } = await supabase
          .from("advbox_birthdays" as any)
          .select("*")
          .range(from, from + pageSize - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }
      // Converte para shape compatível: { id, name, identification, email, cellphone, phone, birthdate, ... }
      const mapped = all.map((r: any) => ({
        id: Number(r.advbox_id),
        name: r.customer_name,
        email: r.email,
        cellphone: r.whatsapp,
        phone: r.phone,
        // birthdate em "DD/MM/YYYY" para compatibilidade com parseBirthdate existente
        // Preferência pela data já normalizada (AAAA-MM-DD → DD/MM/AAAA, sem passar por Date/UTC,
        // que deslocava o aniversário para o dia anterior em Fortaleza).
        birthdate: r.birth_date ? String(r.birth_date).slice(0, 10).split("-").reverse().join("/") : r.birth_date_raw || null,
        status: r.status,
      }));
      return { data: mapped };
    },
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
  });
}
