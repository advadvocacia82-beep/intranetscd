import { useCallback, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FilePlus2, FileText, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ModelosFiltros from "./ModelosFiltros";
import TemplateCard, { TemplateLinha, type AcoesModelo } from "./TemplateCard";
import RenomearModeloDialog from "./RenomearModeloDialog";
import VersoesSheet from "./VersoesSheet";
import {
  useTemplates,
  type ModoVisualizacao,
  type TemplateFiltros,
  type TemplateItem,
} from "@/hooks/useTemplates";
import { useTemplateMutations } from "@/hooks/useTemplateMutations";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { limparParaExport } from "@/lib/modelos/limpar";
import { baixarDocx, type MargensCm } from "@/lib/modelos/exportarDocumento";

interface Props {
  titulo: string;
  subtitulo: string;
  somentePublicos?: boolean;
  mostrarAcoesCriar?: boolean;
}

type Confirmacao = { tipo: "excluir" | "definitivo"; template: TemplateItem } | null;

const MARGENS_PADRAO: MargensCm = { top: 2.5, right: 2, bottom: 2.5, left: 3 };

export default function BibliotecaModelos({
  titulo,
  subtitulo,
  somentePublicos = false,
  mostrarAcoesCriar = false,
}: Props) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const mutations = useTemplateMutations();
  const { identidade } = useIdentidadeVisual();

  const [renomeando, setRenomeando] = useState<TemplateItem | null>(null);
  const [versoesDe, setVersoesDe] = useState<TemplateItem | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);
  const [modo, setModo] = useState<ModoVisualizacao>(
    () => ((localStorage.getItem("modelos:modo") as ModoVisualizacao) ?? "grade")
  );

  const trocarModo = (proximo: ModoVisualizacao) => {
    setModo(proximo);
    localStorage.setItem("modelos:modo", proximo);
  };

  const filtros: TemplateFiltros = useMemo(
    () => ({
      busca: params.get("q") ?? "",
      tipoId: params.get("tipo") ?? "__all__",
      areaId: params.get("area") ?? "__all__",
      favoritos: params.get("fav") === "1",
      lixeira: params.get("lixeira") === "1",
      somentePublicos,
    }),
    [params, somentePublicos]
  );

  const atualizarFiltros = useCallback(
    (parcial: Partial<TemplateFiltros>) => {
      const proximos = new URLSearchParams(params);
      const mapa: Record<string, string> = {
        busca: "q",
        tipoId: "tipo",
        areaId: "area",
        favoritos: "fav",
        lixeira: "lixeira",
      };
      Object.entries(parcial).forEach(([chave, valor]) => {
        const nome = mapa[chave];
        if (!nome) return;
        const vazio =
          valor === "" || valor === false || valor === "__all__" || valor === undefined || valor === null;
        if (vazio) proximos.delete(nome);
        else proximos.set(nome, valor === true ? "1" : String(valor));
      });
      setParams(proximos, { replace: false });
    },
    [params, setParams]
  );

  const temFiltroAtivo =
    !!filtros.busca || filtros.tipoId !== "__all__" || filtros.areaId !== "__all__" || filtros.favoritos;

  const { data: templates, isLoading, error } = useTemplates(filtros);

  const duplicar = async (t: TemplateItem) => {
    const novoId = await mutations.duplicar.mutateAsync(t.id).catch(() => null);
    if (novoId) navigate(`/modelos/editor/${novoId}`);
  };

  const baixar = async (t: TemplateItem) => {
    try {
      await baixarDocx({
        html: limparParaExport(t.conteudo || "<p></p>"),
        titulo: t.nome,
        margens: MARGENS_PADRAO,
        orientacao: "retrato",
        identidade,
        usarTimbrado: t.papel_timbrado,
      });
    } catch {
      toast.error("Não foi possível baixar o modelo.");
    }
  };

  const criarModelo = () => navigate("/modelos/editor/novo");

  const acoes: AcoesModelo = {
    naLixeira: filtros.lixeira,
    somenteLeitura: somentePublicos,
    onFavoritar: (item) => mutations.alternarFavorito.mutate({ id: item.id, favorito: item.favorito }),
    onDuplicar: duplicar,
    onRenomear: setRenomeando,
    onVersoes: setVersoesDe,
    onExcluir: (item) => setConfirmacao({ tipo: "excluir", template: item }),
    onRestaurar: (item) => mutations.restaurar.mutate(item.id),
    onExcluirDefinitivo: (item) => setConfirmacao({ tipo: "definitivo", template: item }),
    onBaixar: baixar,
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">{titulo}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">{subtitulo}</p>
        </div>

        {mostrarAcoesCriar && (
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => navigate("/modelos/gerar/novo")}>
              <FileText size={15} className="mr-2" />
              Documento em branco
            </Button>
            <Button className="rounded-full" onClick={criarModelo}>
              <FilePlus2 size={15} className="mr-2" />
              Novo modelo
            </Button>
          </div>
        )}
      </header>

      <ModelosFiltros
        filtros={filtros}
        onChange={atualizarFiltros}
        mostrarLixeira={!somentePublicos}
        modo={modo}
        onModo={trocarModo}
        total={templates?.length}
      />

      {error && (
        <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6">
          <p className="text-sm text-destructive">Erro ao carregar os modelos: {(error as Error).message}</p>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-border p-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <Skeleton className="h-4 flex-1" />
              </div>
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && !error && (templates?.length ?? 0) === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <div className="mb-4 rounded-2xl bg-muted p-4">
            <Sparkles className="text-muted-foreground" size={26} />
          </div>
          {temFiltroAtivo || filtros.lixeira ? (
            <>
              <h2 className="font-display text-base font-semibold">Nenhum modelo encontrado</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {filtros.lixeira
                  ? "A lixeira está vazia com os filtros atuais."
                  : "Ajuste a busca ou os filtros para encontrar o modelo."}
              </p>
              <Button
                variant="outline"
                className="mt-4 rounded-full"
                onClick={() => setParams(new URLSearchParams(), { replace: false })}
              >
                Limpar filtros
              </Button>
            </>
          ) : (
            <>
              <h2 className="font-display text-base font-semibold">
                {somentePublicos ? "Nenhum modelo compartilhado" : "Crie o primeiro modelo do escritório"}
              </h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {somentePublicos
                  ? "Modelos marcados como disponíveis na biblioteca pública aparecem aqui para toda a equipe."
                  : "Monte um modelo com variáveis automáticas e gere documentos preenchidos em segundos."}
              </p>
              {!somentePublicos && (
                <Button className="mt-4 rounded-full" onClick={criarModelo}>
                  <FilePlus2 size={15} className="mr-2" />
                  Novo modelo
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {!isLoading && (templates?.length ?? 0) > 0 && modo === "grade" && (
        <div className="grid auto-rows-fr grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {templates!.map((t) => (
            <TemplateCard key={t.id} template={t} {...acoes} />
          ))}
        </div>
      )}

      {!isLoading && (templates?.length ?? 0) > 0 && modo === "lista" && (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden items-center gap-3 border-b border-border bg-muted/40 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:flex">
            <span className="h-8 w-8 shrink-0" />
            <span className="min-w-0 flex-1">Modelo</span>
            <span className="w-28 shrink-0">Categoria</span>
            <span className="hidden w-32 shrink-0 md:block">Área</span>
            <span className="hidden w-40 shrink-0 lg:block">Responsável</span>
            <span className="w-24 shrink-0 text-right">Atualizado</span>
            <span className="w-16 shrink-0" />
          </div>
          {templates!.map((t) => (
            <TemplateLinha key={t.id} template={t} {...acoes} />
          ))}
        </div>
      )}

      <RenomearModeloDialog
        open={!!renomeando}
        onOpenChange={(open) => !open && setRenomeando(null)}
        nomeAtual={renomeando?.nome ?? ""}
        salvando={mutations.renomear.isPending}
        onConfirmar={async (nome) => {
          if (!renomeando) return;
          await mutations.renomear.mutateAsync({ id: renomeando.id, nome }).catch(() => null);
          setRenomeando(null);
        }}
      />

      <VersoesSheet
        templateId={versoesDe?.id ?? null}
        nomeModelo={versoesDe?.nome ?? ""}
        onOpenChange={(open) => !open && setVersoesDe(null)}
        restaurando={mutations.restaurarVersao.isPending}
        onRestaurar={async (versaoId) => {
          if (!versoesDe) return;
          await mutations.restaurarVersao
            .mutateAsync({ templateId: versoesDe.id, versaoId })
            .catch(() => null);
        }}
      />

      <AlertDialog open={!!confirmacao} onOpenChange={(open) => !open && setConfirmacao(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmacao?.tipo === "definitivo" ? "Excluir definitivamente?" : "Excluir modelo?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacao?.tipo === "definitivo"
                ? `"${confirmacao?.template.nome}" será apagado do banco e não poderá ser recuperado.`
                : `"${confirmacao?.template.nome}" vai para a lixeira e pode ser restaurado depois.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                if (!confirmacao) return;
                const { tipo, template } = confirmacao;
                setConfirmacao(null);
                if (tipo === "definitivo")
                  await mutations.excluirDefinitivo.mutateAsync(template.id).catch(() => null);
                else await mutations.excluir.mutateAsync(template.id).catch(() => null);
              }}
            >
              {confirmacao?.tipo === "definitivo" ? "Excluir definitivamente" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
