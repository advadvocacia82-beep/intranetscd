import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DndContext, type DragEndEvent, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BlocosPalette } from "@/components/automacao/BlocosPalette";
import { ConfigPanel } from "@/components/automacao/ConfigPanel";
import { EditorToolbar } from "@/components/automacao/EditorToolbar";
import { FlowCanvas } from "@/components/automacao/FlowCanvas";
import { SimularFluxoDialog } from "@/components/automacao/SimularFluxoDialog";
import { ValidacaoDialog } from "@/components/automacao/ValidacaoDialog";
import { VersoesDialog } from "@/components/automacao/VersoesDialog";
import { useAdvboxApoio } from "@/hooks/useAdvboxApoio";
import { useAutomacaoPerfil } from "@/hooks/useAutomacaoPerfil";
import {
  useDuplicarFluxo,
  useFluxo,
  usePublicarFluxo,
  useSalvarRascunho,
  useSalvarVinculo,
} from "@/hooks/useAutomacaoFluxos";
import {
  adicionarNode,
  atualizarConfig,
  atualizarNode,
  removerNode,
  type BlocoMeta,
} from "@/lib/automacao/graph";
import { simularCaminho } from "@/lib/automacao/simular";
import { podePublicar, validarFluxo } from "@/lib/automacao/validacao";
import type { FlowGraph, FlowNodeConfig, FlowOutcome } from "@/types/automacao";

export default function FlowEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data, isLoading, error } = useFluxo(id);
  const { apoio, erro: erroApoio } = useAdvboxApoio();

  const salvarRascunho = useSalvarRascunho();
  const publicar = usePublicarFluxo();
  const duplicar = useDuplicarFluxo();
  const salvarVinculo = useSalvarVinculo();

  const [graph, setGraph] = useState<FlowGraph | null>(null);
  const [nome, setNome] = useState("");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [sujo, setSujo] = useState(false);
  const [validacaoAberta, setValidacaoAberta] = useState(false);
  const [caminhoSimulado, setCaminhoSimulado] = useState<string[]>([]);
  const [simularAberto, setSimularAberto] = useState(false);
  const [versoesAberto, setVersoesAberto] = useState(false);
  const { podeConfigurar } = useAutomacaoPerfil();
  const autosave = useRef<ReturnType<typeof setTimeout>>();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  useEffect(() => {
    if (!data) return;
    setGraph(data.versao.graph);
    setNome(data.definicao.nome);
    setSujo(false);
  }, [data?.versao.id, data?.definicao.id]);

  const mutarGraph = useCallback((fn: (g: FlowGraph) => FlowGraph) => {
    setGraph((g) => (g ? fn(g) : g));
    setSujo(true);
    setCaminhoSimulado([]);
  }, []);

  const gravar = useCallback(
    async (silencioso = false) => {
      if (!data || !graph) return;
      try {
        await salvarRascunho.mutateAsync({
          flowId: data.definicao.id,
          versionId: data.versao.id,
          graph,
          nome: nome.trim() || data.definicao.nome,
        });
        setSujo(false);
        if (!silencioso) toast.success("Rascunho salvo.");
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : "Não foi possível salvar o rascunho agora.",
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, graph, nome],
  );

  // salvamento automático do rascunho
  useEffect(() => {
    if (!sujo) return;
    clearTimeout(autosave.current);
    autosave.current = setTimeout(() => void gravar(true), 2500);
    return () => clearTimeout(autosave.current);
  }, [sujo, graph, nome, gravar]);

  const problemas = useMemo(() => (graph ? validarFluxo(graph) : []), [graph]);
  const nodeSelecionado = graph?.nodes.find((n) => n.step_key === selecionado) ?? null;

  const adicionar = (bloco: BlocoMeta) => {
    mutarGraph((g) => {
      const { graph: novo, step_key } = adicionarNode(g, bloco);
      setSelecionado(step_key);
      return novo;
    });
  };

  const onDragEnd = (ev: DragEndEvent) => {
    const bloco = ev.active.data.current?.bloco as BlocoMeta | undefined;
    if (bloco && ev.over?.id === "flow-canvas") adicionar(bloco);
  };

  const testar = () => {
    if (!graph) return;
    const { passos, desfecho } = simularCaminho(graph);
    setCaminhoSimulado(passos.map((p) => p.step_key));
    if (!passos.length) return toast.error(desfecho);
    toast.success(`Caminho simulado: ${passos.map((p) => p.rotulo).join(" → ")}. ${desfecho}`, {
      duration: 8000,
    });
  };

  const publicarAgora = async () => {
    if (!data || !graph) return;
    await publicar.mutateAsync({
      flowId: data.definicao.id,
      versionId: data.versao.id,
      graph,
      nome: nome.trim() || data.definicao.nome,
    });
    setSujo(false);
    setValidacaoAberta(false);
  };

  if (isLoading || (!graph && !error)) {
    return (
      <div className="space-y-3 p-4 md:p-6">
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-3 lg:grid-cols-[240px_1fr_320px]">
          <Skeleton className="h-[60vh]" />
          <Skeleton className="h-[60vh]" />
          <Skeleton className="h-[60vh]" />
        </div>
      </div>
    );
  }

  if (error || !data || !graph) {
    return (
      <div className="p-4 md:p-6">
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Não foi possível abrir este fluxo. Ele pode ter sido removido.
          </AlertDescription>
        </Alert>
        <Button variant="outline" className="mt-3 gap-1" onClick={() => navigate("/automacao/fluxos")}>
          <ArrowLeft className="h-4 w-4" />
          Voltar para a lista
        </Button>
      </div>
    );
  }

  const jaTemGatilho = graph.nodes.some((n) => n.tipo === "gatilho");

  return (
    <TooltipProvider>
      <div className="flex h-[calc(100vh-3.5rem)] flex-col gap-3 p-3 md:p-4">
        <div className="flex items-center gap-2">
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            aria-label="Voltar"
            onClick={() => navigate("/automacao/fluxos")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <EditorToolbar
              nome={nome}
              onNome={(v) => {
                setNome(v);
                setSujo(true);
              }}
              area={data.definicao.area}
              status={data.definicao.status}
              versao={data.versao.numero_versao}
              triggers={data.triggers}
              gruposAcao={apoio.gruposAcao}
              onVincular={(grupo) =>
                salvarVinculo.mutate({
                  flowId: data.definicao.id,
                  kind: "grupo_acao",
                  valor_texto: grupo,
                  valor_id: null,
                })
              }
              alteracoesNaoSalvas={sujo}
              salvando={salvarRascunho.isPending}
              publicando={publicar.isPending}
              onSalvar={() => void gravar()}
              onTestar={testar}
              onTestarProcesso={() => setSimularAberto(true)}
              onVersoes={() => setVersoesAberto(true)}
              onPublicar={() => setValidacaoAberta(true)}
              onDuplicar={async () => {
                const novoId = await duplicar.mutateAsync({
                  ...data.definicao,
                  triggers: data.triggers,
                  numero_versao: data.versao.numero_versao,
                  execucoes_ativas: 0,
                });
                navigate(`/automacao/fluxos/${novoId}`);
              }}
            />
          </div>
        </div>

        {!podePublicar(problemas) && (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              Este fluxo ainda tem {problemas.filter((p) => p.nivel === "erro").length} ponto(s) a
              ajustar antes de publicar. Você pode salvar o rascunho quando quiser.
            </AlertDescription>
          </Alert>
        )}

        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[228px_1fr_336px]">
            <div className="min-h-0">
              <BlocosPalette onAdicionar={adicionar} jaTemGatilho={jaTemGatilho} />
            </div>
            <div className="min-h-0">
              <FlowCanvas
                graph={graph}
                selecionado={selecionado}
                onSelecionar={setSelecionado}
                onRemover={(key) => {
                  mutarGraph((g) => removerNode(g, key));
                  setSelecionado((s) => (s === key ? null : s));
                }}
                caminhoSimulado={caminhoSimulado}
              />
            </div>
            <div className="min-h-0">
              <ConfigPanel
                node={nodeSelecionado}
                graph={graph}
                apoio={apoio}
                erroApoio={erroApoio}
                onPatchConfig={(patch: Partial<FlowNodeConfig>) =>
                  selecionado && mutarGraph((g) => atualizarConfig(g, selecionado, patch))
                }
                onPatchNode={(patch) =>
                  selecionado && mutarGraph((g) => atualizarNode(g, selecionado, patch))
                }
                onOutcomes={(outcomes: FlowOutcome[]) =>
                  selecionado && mutarGraph((g) => atualizarNode(g, selecionado, { outcomes }))
                }
              />
            </div>
          </div>
        </DndContext>
      </div>

      <SimularFluxoDialog
        graph={graph}
        nomeFluxo={nome}
        open={simularAberto}
        onOpenChange={setSimularAberto}
      />

      <VersoesDialog
        flowId={data.definicao.id}
        nomeFluxo={nome}
        podeConfigurar={podeConfigurar}
        open={versoesAberto}
        onOpenChange={setVersoesAberto}
      />

      <ValidacaoDialog
        open={validacaoAberta}
        onOpenChange={setValidacaoAberta}
        problemas={problemas}
        onIrParaBloco={setSelecionado}
        onConfirmarPublicacao={() => void publicarAgora()}
        publicando={publicar.isPending}
      />
    </TooltipProvider>
  );
}
