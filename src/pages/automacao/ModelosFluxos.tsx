/**
 * Biblioteca de fluxos padrão — /automacao/modelos
 *
 * 16 modelos prontos, escritos do jeito que o escritório trabalha.
 * Cada um vira um RASCUNHO de fluxo: nada roda antes de ser revisado e publicado.
 */

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  GitBranch,
  ListChecks,
  Search,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { InstalarModeloDialog } from "@/components/automacao/InstalarModeloDialog";
import { FLOW_TEMPLATES } from "@/data/flow-templates";
import { useAutomacaoPerfil } from "@/hooks/useAutomacaoPerfil";
import {
  papeisDoModelo,
  resumoDoModelo,
  rotuloPapel,
  useFluxosDeModelos,
} from "@/hooks/useFlowTemplates";
import type { FlowTemplate } from "@/types/automacao";

const TODAS = "__todas__";

const AREAS = Array.from(new Set(FLOW_TEMPLATES.map((t) => t.area)));

export default function ModelosFluxos() {
  const { podeConfigurar } = useAutomacaoPerfil();
  const { data: instalados } = useFluxosDeModelos();
  const [area, setArea] = useState(TODAS);
  const [busca, setBusca] = useState("");
  const [detalhe, setDetalhe] = useState<FlowTemplate | null>(null);
  const [instalar, setInstalar] = useState<FlowTemplate | null>(null);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return FLOW_TEMPLATES.filter((t) => area === TODAS || t.area === area).filter(
      (t) =>
        !q ||
        t.nome.toLowerCase().includes(q) ||
        t.descricao.toLowerCase().includes(q) ||
        t.quando_usar.toLowerCase().includes(q),
    );
  }, [area, busca]);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <BookOpen className="h-5 w-5" />
            Modelos de fluxo prontos
          </h1>
          <p className="text-sm text-muted-foreground">
            {FLOW_TEMPLATES.length} fluxos padrão do escritório. Instalar cria um rascunho para você
            revisar — nada entra em funcionamento sozinho.
          </p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="w-64 pl-8"
            placeholder="Buscar modelo…"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
      </div>

      {!podeConfigurar && (
        <Alert>
          <AlertDescription className="text-xs">
            Você pode consultar os modelos. A instalação é feita pela administração do escritório.
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={area} onValueChange={setArea}>
        <TabsList className="flex-wrap">
          <TabsTrigger value={TODAS}>Todas</TabsTrigger>
          {AREAS.map((a) => (
            <TabsTrigger key={a} value={a}>
              {a}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((t) => {
          const r = resumoDoModelo(t);
          const jaInstalado = instalados?.get(t.id);
          return (
            <Card key={t.id} className="flex flex-col rounded-2xl">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base leading-snug">{t.nome}</CardTitle>
                  <Badge variant="outline" className="shrink-0">
                    {t.area}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3">
                <p className="text-xs text-muted-foreground">{t.descricao}</p>
                <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <ListChecks className="h-3.5 w-3.5" /> {r.tarefas} tarefas
                  </span>
                  <span className="flex items-center gap-1">
                    <GitBranch className="h-3.5 w-3.5" /> {r.decisoes} decisões
                  </span>
                  <span>{papeisDoModelo(t).length} papéis</span>
                </div>
                {jaInstalado && (
                  <div className="flex items-center gap-1 text-[11px] text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Já instalado como “{jaInstalado.nome}”
                  </div>
                )}
                <div className="mt-auto flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1"
                    onClick={() => setDetalhe(t)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Ver etapas
                  </Button>
                  {jaInstalado ? (
                    <Button size="sm" variant="secondary" className="flex-1" asChild>
                      <Link to={`/automacao/fluxos/${jaInstalado.id}`}>Abrir fluxo</Link>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="flex-1 gap-1"
                      disabled={!podeConfigurar}
                      onClick={() => setInstalar(t)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Instalar
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {lista.length === 0 && (
        <Card className="rounded-2xl">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Nenhum modelo encontrado para esta busca.
          </CardContent>
        </Card>
      )}

      {/* Detalhe: as etapas em linguagem simples */}
      <Dialog open={!!detalhe} onOpenChange={(v) => !v && setDetalhe(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detalhe?.nome}</DialogTitle>
            <DialogDescription>{detalhe?.quando_usar}</DialogDescription>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] pr-3">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1">
                {detalhe &&
                  papeisDoModelo(detalhe).map((p) => (
                    <Badge key={p} variant="secondary" className="text-[11px]">
                      {rotuloPapel(p)}
                    </Badge>
                  ))}
              </div>
              <div className="space-y-3">
                {detalhe?.graph.nodes
                  .filter((n) => n.tipo === "criar_tarefa")
                  .map((n, i) => (
                    <div key={n.step_key} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">
                          {i + 1}. {n.titulo}
                        </p>
                        <Badge variant="outline" className="shrink-0 text-[10px]">
                          {rotuloPapel(n.config.papel_template ?? "—")}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{n.config.descricao}</p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {n.outcomes.map((o) => (
                          <Badge key={o.outcome_key} variant="secondary" className="text-[10px]">
                            {o.rotulo}
                          </Badge>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Prazo interno {n.config.prazo_interno_dias} dia(s) · prazo final{" "}
                        {n.config.prazo_final_dias} dia(s)
                        {n.config.limite_ciclos
                          ? ` · repete no máximo ${n.config.limite_ciclos}x`
                          : ""}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <InstalarModeloDialog
        modelo={instalar}
        open={!!instalar}
        onOpenChange={(v) => !v && setInstalar(null)}
      />
    </div>
  );
}
