import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { Search, UserRound } from "lucide-react";

export type ClienteAdvbox = { advbox_id: number; name: string | null; cpf: string | null; document: string | null; phone: string | null; raw: any };

/**
 * Campo de cliente com busca integrada: enquanto o usuário digita, os clientes
 * já cadastrados (sincronizados do ADVBox) aparecem; ao selecionar, os dados
 * (CPF, telefone etc.) são preenchidos automaticamente. Nunca cria cliente novo.
 */
export function ClienteBusca({
  value,
  onChange,
  onSelect,
  placeholder = "Digite o nome ou CPF do cliente cadastrado...",
}: {
  value: string;
  onChange: (v: string) => void;
  onSelect: (c: ClienteAdvbox) => void;
  placeholder?: string;
}) {
  const [lista, setLista] = useState<ClienteAdvbox[]>([]);
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selecaoRef = useRef<string | null>(null);

  useEffect(() => {
    const t = value.trim();
    if (t.length < 2) { setLista([]); setAberto(false); setCarregando(false); return; }
    if (selecaoRef.current === value) { setAberto(false); return; }
    setCarregando(true);
    const h = setTimeout(async () => {
      const dig = t.replace(/\D/g, "");
      let q = supabase.from("advbox_clients").select("advbox_id,name,cpf,document,phone,raw").limit(10);
      q = dig.length >= 5 ? q.ilike("cpf_digits", `%${dig}%`) : q.ilike("name", `%${t}%`);
      const { data } = await q;
      setLista((data as any) ?? []);
      setAberto(true);
      setCarregando(false);
    }, 250);
    return () => clearTimeout(h);
  }, [value]);

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  return (
    <div className="relative" ref={rootRef}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input
        className="pl-9"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => { if (lista.length > 0 && selecaoRef.current !== value) setAberto(true); }}
        autoComplete="off"
      />
      {aberto && value.trim().length >= 2 && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-popover shadow-md max-h-64 overflow-auto">
          {lista.length === 0 && !carregando && (
            <div className="px-3 py-3 text-sm text-muted-foreground">Nenhum cliente cadastrado encontrado.</div>
          )}
          {lista.map((c) => (
            <button
              key={c.advbox_id}
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-accent flex items-start gap-2"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { selecaoRef.current = c.name ?? ""; onSelect(c); setAberto(false); }}
            >
              <UserRound className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" />
              <span className="min-w-0">
                <span className="block font-medium truncate">{c.name}</span>
                <span className="block text-xs text-muted-foreground">{c.cpf || c.document || "sem CPF"}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
