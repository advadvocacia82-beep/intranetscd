import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { Search } from "lucide-react";

export type ClienteAdvbox = { advbox_id: number; name: string | null; cpf: string | null; document: string | null; phone: string | null; raw: any };

/** Busca nos clientes já cadastrados (sincronizados do ADVBox) — nunca cria cliente novo. */
export function ClienteBusca({ onSelect }: { onSelect: (c: ClienteAdvbox) => void }) {
  const [termo, setTermo] = useState("");
  const [lista, setLista] = useState<ClienteAdvbox[]>([]);
  useEffect(() => {
    const t = termo.trim();
    if (t.length < 3) { setLista([]); return; }
    const h = setTimeout(async () => {
      const dig = t.replace(/\D/g, "");
      let q = supabase.from("advbox_clients").select("advbox_id,name,cpf,document,phone,raw").limit(10);
      q = dig.length >= 5 ? q.ilike("cpf_digits", `%${dig}%`) : q.ilike("name", `%${t}%`);
      const { data } = await q;
      setLista((data as any) ?? []);
    }, 300);
    return () => clearTimeout(h);
  }, [termo]);
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input className="pl-9" placeholder="Buscar cliente cadastrado por nome ou CPF..." value={termo} onChange={(e) => setTermo(e.target.value)} />
      {lista.length > 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-popover shadow-md max-h-64 overflow-auto">
          {lista.map((c) => (
            <button key={c.advbox_id} type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-accent"
              onClick={() => { onSelect(c); setTermo(""); setLista([]); }}>
              <div className="font-medium">{c.name}</div>
              <div className="text-xs text-muted-foreground">{c.cpf || c.document || "sem CPF"}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
