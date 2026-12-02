import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hojeFortaleza } from "@/lib/inssJudicial";
import { classificarPrazo, dataBrDeIso, somarDiasIso, type SituacaoPrazo } from "@/lib/prazos-processuais";

type PrazoRow = {
  id: string;
  titulo: string;
  descricao: string | null;
  data_prazo: string;
  tipo_prazo: string;
  status: string;
  responsavel_id: string;
  sentenca_id: string | null;
  lawsuit_advbox_id: number | null;
  processo: { titulo: string | null; numero_processo: string | null } | null;
};

const ROTULO: Record<SituacaoPrazo, string> = {
  vencido: "Vencido",
  hoje: "Vence hoje",
  proximo: "Próximos 7 dias",
  futuro: "No prazo",
  cumprido: "Cumprido",
};
const COR: Record<SituacaoPrazo, string> = {
  vencido: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  hoje: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300",
  proximo: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300",
  futuro: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300",
  cumprido: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
};

/**
 * Prazos processuais de verdade (tabela prazos_processuais): os criados por Publicações DJEN ("Transformar em
 * prazo"), INSS Judicial e Sentenças. Antes a tela Prazos só mostrava processos do ADVBox e estes não
 * apareciam em lugar nenhum.
 */
export default function PrazosProcessuaisTab() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"abertos" | SituacaoPrazo | "todos">("abertos");
  const [salvando, setSalvando] = useState<string | null>(null);

  const { data: prazos = [], isLoading, error } = useQuery<PrazoRow[]>({
    queryKey: ["prazos", "tela-prazos"],
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      const out: PrazoRow[] = [];
      // Paginado: o PostgREST corta em 1000 linhas.
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("prazos_processuais" as any)
          .select("id, titulo, descricao, data_prazo, tipo_prazo, status, responsavel_id, sentenca_id, lawsuit_advbox_id, processo:processos(titulo, numero_processo)")
          .order("data_prazo", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw error;
        out.push(...((data || []) as unknown as PrazoRow[]));
        if (!data || data.length < 1000) break;
      }
      return out;
    },
  });

  const hoje = hojeFortaleza();
  const lista = useMemo(() => {
    const q = busca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    return prazos
      .map((p) => ({ ...p, situacao: classificarPrazo(p.data_prazo, p.status, hoje) }))
      .filter((p) => {
        if (filtro === "abertos" && p.situacao === "cumprido") return false;
        if (filtro !== "abertos" && filtro !== "todos" && p.situacao !== filtro) return false;
        if (!q) return true;
        const alvo = [p.titulo, p.descricao, p.processo?.numero_processo, p.processo?.titulo, p.tipo_prazo]
          .join(" ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
        return alvo.includes(q);
      });
  }, [prazos, busca, filtro, hoje]);

  const contagem = useMemo(() => {
    const c: Record<SituacaoPrazo, number> = { vencido: 0, hoje: 0, proximo: 0, futuro: 0, cumprido: 0 };
    for (const p of prazos) c[classificarPrazo(p.data_prazo, p.status, hoje)] += 1;
    return c;
  }, [prazos, hoje]);

  const marcarCumprido = async (p: PrazoRow) => {
    setSalvando(p.id);
    try {
      const { data, error } = await supabase
        .from("prazos_processuais" as any)
        .update({ status: "cumprido" } as any)
        .eq("id", p.id)
        .select("id");
      if (error) throw error;
      if (!data || (data as unknown[]).length === 0) throw new Error("Sem permissão para alterar este prazo.");
      toast.success("Prazo marcado como cumprido.");
      qc.invalidateQueries({ queryKey: ["prazos"] });
    } catch (e) {
      toast.error((e as Error).message || "Não foi possível atualizar o prazo.");
    } finally {
      setSalvando(null);
    }
  };

  if (isLoading) {
    return <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando prazos…</div>;
  }
  if (error) {
    return <p className="py-6 text-sm text-destructive">Não foi possível carregar os prazos: {(error as Error).message}</p>;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(["vencido", "hoje", "proximo", "futuro"] as SituacaoPrazo[]).map((s) => (
          <button
            key={s}
            onClick={() => setFiltro(filtro === s ? "abertos" : s)}
            className={`rounded-lg border p-3 text-left transition-colors ${filtro === s ? "border-primary bg-primary/5" : "bg-card hover:bg-muted/50"}`}
          >
            <p className="text-[11px] uppercase text-muted-foreground">{ROTULO[s]}</p>
            <p className="text-2xl font-bold tabular-nums">{contagem[s]}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por título, processo ou tipo" className="pl-8" />
        </div>
        <Select value={filtro} onValueChange={(v) => setFiltro(v as typeof filtro)}>
          <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="abertos">Em aberto</SelectItem>
            <SelectItem value="vencido">Vencidos</SelectItem>
            <SelectItem value="hoje">Vencem hoje</SelectItem>
            <SelectItem value="proximo">Próximos 7 dias</SelectItem>
            <SelectItem value="futuro">No prazo</SelectItem>
            <SelectItem value="cumprido">Cumpridos</SelectItem>
            <SelectItem value="todos">Todos</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          Nenhum prazo {filtro === "abertos" ? "em aberto" : "neste filtro"}. Prazos são criados em Publicações (“Transformar em prazo”), INSS Judicial e Sentenças.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card">
          {lista.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <div className="w-24 shrink-0 text-sm font-semibold tabular-nums">{dataBrDeIso(p.data_prazo)}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{p.titulo}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {[p.processo?.numero_processo, p.processo?.titulo, p.tipo_prazo, p.sentenca_id ? "Sentença" : null].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Badge className={`${COR[p.situacao]} border-0 text-[11px]`}>{ROTULO[p.situacao]}</Badge>
              {p.situacao !== "cumprido" && (
                <Button size="sm" variant="outline" disabled={salvando === p.id} onClick={() => marcarCumprido(p)}>
                  {salvando === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  <span className="ml-1">Cumprido</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] text-muted-foreground">Situação calculada pela data de hoje em Fortaleza ({dataBrDeIso(hoje)}). Próximos 7 dias = até {dataBrDeIso(somarDiasIso(hoje, 7))}.</p>
    </div>
  );
}
