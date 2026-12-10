import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { Loader2, MessageSquarePlus, Smartphone, Briefcase } from "lucide-react";
import {
  chaveTelefone,
  extrairTelefones,
  telefoneBR,
  type ContatoEncontrado,
} from "../../../supabase/functions/_shared/wa-contatos-core";

function formatarTelefone(t: string) {
  const local = t.startsWith("55") ? t.slice(2) : t;
  const ddd = local.slice(0, 2);
  const n = local.slice(2);
  return n.length === 9 ? `(${ddd}) ${n.slice(0, 5)}-${n.slice(5)}` : `(${ddd}) ${n.slice(0, 4)}-${n.slice(4)}`;
}

/**
 * Resultados extras da busca do WhatsApp: contatos do celular (agenda e
 * conversas da Z-API) e clientes do ADVBox que AINDA NÃO têm conversa aqui.
 * Clicar abre a conversa no sistema (não envia nada).
 */
export function BuscaContatos({
  sector,
  termo,
  conversas,
  onAberta,
}: {
  sector: "atendimento" | "comercial";
  termo: string;
  conversas: Array<{ contact_phone?: string | null }>;
  onAberta: (conversationId: string) => void | Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [abrindo, setAbrindo] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(termo.trim()), 400);
    return () => clearTimeout(t);
  }, [termo]);

  const ativo = q.length >= 3 || q.replace(/\D/g, "").length >= 4;

  const celular = useQuery({
    queryKey: ["wa_busca_celular", sector, q],
    enabled: ativo,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("zapi-contatos", {
        body: { acao: "buscar", sector, q },
      });
      if (error) throw error;
      return ((data as any)?.contatos || []) as ContatoEncontrado[];
    },
  });

  const advbox = useQuery({
    queryKey: ["wa_busca_advbox", q],
    enabled: ativo,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("wa_buscar_clientes_advbox", {
        p_termo: q,
        p_limit: 15,
      });
      if (error) throw error;
      const out: ContatoEncontrado[] = [];
      for (const r of (data || []) as Array<{ name: string | null; phone: string | null }>) {
        for (const tel of extrairTelefones(r.phone)) {
          out.push({ nome: r.name || "", telefone: tel, origem: "advbox" });
        }
      }
      return out;
    },
  });

  // Quem já tem conversa aparece na lista de cima — aqui só o que falta.
  const jaTem = useMemo(() => {
    const s = new Set<string>();
    for (const c of conversas) {
      const k = chaveTelefone(c.contact_phone);
      if (k) s.add(k);
    }
    return s;
  }, [conversas]);

  const resultados = useMemo(() => {
    const vistos = new Set<string>();
    const out: ContatoEncontrado[] = [];
    for (const c of [...(celular.data || []), ...(advbox.data || [])]) {
      const k = chaveTelefone(c.telefone);
      if (!k || jaTem.has(k) || vistos.has(k)) continue;
      vistos.add(k);
      out.push(c);
    }
    return out;
  }, [celular.data, advbox.data, jaTem]);

  // Termo que é um telefone completo e sem conversa: permite abrir direto.
  const telefoneDigitado = useMemo(() => {
    if (!/^[\d\s()+-]+$/.test(q)) return null;
    const t = telefoneBR(q);
    if (!t) return null;
    const k = chaveTelefone(t);
    if (!k || jaTem.has(k) || resultados.some((r) => chaveTelefone(r.telefone) === k)) return null;
    return t;
  }, [q, jaTem, resultados]);

  if (!ativo) return null;

  const abrir = async (c: ContatoEncontrado) => {
    setAbrindo(c.telefone);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-contatos", {
        body: { acao: "abrir", sector, telefone: c.telefone, nome: c.nome || null },
      });
      const erroCorpo = (data as any)?.error;
      if (error || erroCorpo || !(data as any)?.conversation_id) {
        let msg = erroCorpo as string | undefined;
        if (!msg && error && (error as any).context?.json) {
          msg = (await (error as any).context.json().catch(() => null))?.error;
        }
        throw new Error(msg || (error as any)?.message || "Não foi possível abrir a conversa.");
      }
      await onAberta((data as any).conversation_id);
    } catch (e: any) {
      toast({ title: "Não foi possível abrir a conversa", description: e?.message || String(e), variant: "destructive" });
    } finally {
      setAbrindo(null);
    }
  };

  const carregando = celular.isFetching || advbox.isFetching;

  return (
    <div className="border-t">
      <div className="px-3 pt-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground flex items-center gap-2">
        Contatos sem conversa
        {carregando && <Loader2 className="h-3 w-3 animate-spin" />}
      </div>
      {celular.isError && (
        <div className="px-3 pb-1 text-[11px] text-destructive">
          Não consegui ler os contatos do celular agora. Mostrando só os clientes do ADVBox.
        </div>
      )}
      {telefoneDigitado && (
        <ContatoRow
          c={{ nome: "Número digitado", telefone: telefoneDigitado, origem: "whatsapp" }}
          abrindo={abrindo === telefoneDigitado}
          onClick={abrir}
        />
      )}
      {!carregando && resultados.length === 0 && !telefoneDigitado && (
        <div className="px-3 pb-3 text-xs text-muted-foreground">
          Nenhum contato encontrado no celular nem no ADVBox.
        </div>
      )}
      {resultados.map((c) => (
        <ContatoRow key={`${c.origem}-${c.telefone}`} c={c} abrindo={abrindo === c.telefone} onClick={abrir} />
      ))}
    </div>
  );
}

function ContatoRow({
  c,
  abrindo,
  onClick,
}: {
  c: ContatoEncontrado;
  abrindo: boolean;
  onClick: (c: ContatoEncontrado) => void;
}) {
  const Icone = c.origem === "advbox" ? Briefcase : Smartphone;
  return (
    <div className="px-3 py-2 flex items-center gap-2 hover:bg-muted/50">
      <Icone className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex-1 min-w-0">
        <div className="text-sm truncate">{c.nome || formatarTelefone(c.telefone)}</div>
        <div className="text-[11px] text-muted-foreground truncate">
          {formatarTelefone(c.telefone)} · {c.origem === "advbox" ? "Cliente ADVBox" : "Contato do celular"}
        </div>
      </div>
      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={abrindo} onClick={() => onClick(c)}>
        {abrindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquarePlus className="h-3.5 w-3.5" />}
        <span className="ml-1">Abrir</span>
      </Button>
    </div>
  );
}
