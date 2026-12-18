import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { GitBranch, Search, ArrowRight, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useObSetores, useObPassagens, useObModulos, useObAulas, useObDecisoes,
} from "@/hooks/useOnboarding";

export default function FluxosEscritorio() {
  const { data: setores, isLoading } = useObSetores();
  const { data: passagens } = useObPassagens();
  const { data: modulos } = useObModulos();
  const { data: aulas } = useObAulas();
  const { data: decisoes } = useObDecisoes();
  const [busca, setBusca] = useState("");

  // Passagens guardam o setor pelo NOME (ou por apelido curto, ex.: "Recepção"); aceita id também.
  const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const casaSetor = (ref: string, s: { id: string; nome: string; slug?: string | null }) => {
    if (!ref) return false;
    if (ref === s.id) return true;
    const a = norm(ref), b = norm(s.nome);
    if (a === b || (s.slug && a === norm(s.slug))) return true;
    const ta = a.split(" "), tb = b.split(" ");
    return ta.every((t) => tb.includes(t)) || tb.every((t) => ta.includes(t));
  };
  const nomeSetor = (ref: string) => setores?.find((s) => s.id === ref)?.nome || ref || "—";
  const listaSistemas = (v: unknown) => (Array.isArray(v) ? v.filter(Boolean).join(", ") : (v as string | null) || "");

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return setores || [];
    return (setores || []).filter((s) =>
      [s.nome, s.descricao, s.sistemas].filter(Boolean).some((t) => t!.toLowerCase().includes(q)),
    );
  }, [setores, busca]);

  return (
    <ModulePage
      title="Fluxos do escritório"
      description="Manual de consulta: o que cada setor faz, o que entrega e para quem"
      icon={GitBranch}
    >
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Buscar setor, sistema ou etapa..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-40 w-full" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtrados.map((s) => {
            const saidas = (passagens || []).filter((p) => casaSetor(p.de_setor, s) && !casaSetor(p.para_setor, s));
            const entradas = (passagens || []).filter((p) => casaSetor(p.para_setor, s) && !casaSetor(p.de_setor, s));
            const mods = (modulos || []).filter((m) => m.setor_id === s.id);
            const primeiraAula = (aulas || []).find((a) => mods.some((m) => m.id === a.modulo_id) && a.publicado);
            const decs = (decisoes || []).filter((d) => d.setor_id === s.id);

            return (
              <Card key={s.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-border"
                      style={{ backgroundColor: s.cor_hex ? `#${s.cor_hex.replace("#", "")}` : undefined }}
                    />
                    <span className="flex-1">{s.nome}</span>
                    {s.status === "a_validar" && (
                      <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">a validar</Badge>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {s.descricao && <p className="text-muted-foreground text-xs whitespace-pre-line">{s.descricao}</p>}
                  {listaSistemas(s.sistemas) && (
                    <p className="text-xs"><span className="text-muted-foreground">Sistemas:</span> {listaSistemas(s.sistemas)}</p>
                  )}

                  {entradas.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Recebe de</p>
                      {entradas.map((p) => (
                        <div key={p.id} className="flex items-center gap-1.5 text-xs">
                          <span className="font-medium">{nomeSetor(p.de_setor)}</span>
                          <ArrowRight size={12} className="text-muted-foreground" />
                          <span className="text-muted-foreground">{p.entrega}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {saidas.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Entrega para</p>
                      {saidas.map((p) => (
                        <div key={p.id} className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground">{p.entrega}</span>
                          <ArrowRight size={12} className="text-muted-foreground" />
                          <span className="font-medium">{nomeSetor(p.para_setor)}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {decs.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Decisões</p>
                      {decs.map((d) => (
                        <p key={d.id} className="text-xs text-muted-foreground">• {d.pergunta}</p>
                      ))}
                    </div>
                  )}

                  {s.pendencias && (
                    <p className="text-xs text-amber-600 flex items-start gap-1.5">
                      <AlertTriangle size={12} className="shrink-0 mt-0.5" /> {s.pendencias}
                    </p>
                  )}

                  {primeiraAula && (
                    <Link
                      to={`/onboarding/aula/${primeiraAula.slug}`}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      Ver aula deste setor <ArrowRight size={12} />
                    </Link>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </ModulePage>
  );
}
