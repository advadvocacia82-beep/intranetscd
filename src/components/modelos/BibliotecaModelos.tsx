import { useCallback, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FilePlus2, FileText, LayoutTemplate, Sparkles } from "lucide-react";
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
import TemplateCard from "./TemplateCard";
import RenomearModeloDialog from "./RenomearModeloDialog";
import VersoesSheet from "./VersoesSheet";
import { useTemplates, type TemplateFiltros, type TemplateItem } from "@/hooks/useTemplates";
import { useTemplateMutations } from "@/hooks/useTemplateMutations";

interface Props {
  titulo: string;
  subtitulo: string;
  somentePublicos?: boolean;
  mostrarAcoesCriar?: boolean;
}

type Confirmacao = { tipo: "excluir" | "definitivo"; template: TemplateItem } | null;

export default function BibliotecaModelos({
  titulo,
  subtitulo,
  somentePublicos = false,
  mostrarAcoesCriar = false,
}: Props) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const mutations = useTemplateMutations();

  const [renomeando, setRenomeando] = useState<TemplateItem | null>(null);
  const [versoesDe, setVersoesDe] = useState<TemplateItem | null>(null);
  const [confirmacao, setConfirmacao] = useState<Confirmacao>(null);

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

  const criarModelo = () => navigate("/modelos/editor/novo");

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-display font-bold text-foreground">{titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{subtitulo}</p>
      </header>

      {mostrarAcoesCriar && (
        <div className="flex flex-wrap gap-4">
          <button
            type="button"
            onClick={() => navigate("/modelos/gerar/novo")}
            className="flex h-[230px] w-[180px] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-card text-muted-foreground transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:text-primary hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <FileText size={32} />
            <span className="text-sm font-medium text-foreground">Em branco</span>
            <span className="px-4 text-center text-xs">Documento vazio</span>
          </button>

          <button
            type="button"
            onClick={criarModelo}
            className="flex h-[230px] w-[180px] flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-card text-muted-foreground transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:text-primary hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LayoutTemplate size={32} />
            <span className="text-sm font-medium text-foreground">Criar novo modelo</span>
            <span className="px-4 text-center text-xs">Com variáveis automáticas</span>
          </button>
        </div>
      )}

      <ModelosFiltros
        filtros={filtros}
        onChange={atualizarFiltros}
        mostrarLixeira={!somentePublicos}
      />

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6">
          <p className="text-sm text-destructive">
            Erro ao carregar os modelos: {(error as Error).message}
          </p>
        </div>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-border">
              <Skeleton className="h-[190px] w-full rounded-none" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && !error && (templates?.length ?? 0) === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
          <div className="mb-4 rounded-2xl bg-muted p-4">
            <Sparkles className="text-muted-foreground" size={28} />
          </div>
          {temFiltroAtivo || filtros.lixeira ? (
            <>
              <h2 className="font-display text-lg font-semibold">Nenhum modelo encontrado</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {filtros.lixeira
                  ? "A lixeira está vazia com os filtros atuais."
                  : "Ajuste a busca ou os filtros para encontrar o modelo."}
              </p>
              <Button
                variant="outline"
                className="mt-4"
                onClick={() => setParams(new URLSearchParams(), { replace: false })}
              >
                Limpar filtros
              </Button>
            </>
          ) : (
            <>
              <h2 className="font-display text-lg font-semibold">
                {somentePublicos ? "Nenhum modelo compartilhado" : "Crie o primeiro modelo do escritório"}
              </h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {somentePublicos
                  ? "Modelos marcados como disponíveis na biblioteca pública aparecem aqui para toda a equipe."
                  : "Monte um modelo com variáveis automáticas e gere documentos preenchidos em segundos."}
              </p>
              {!somentePublicos && (
                <Button className="mt-4" onClick={criarModelo}>
                  <FilePlus2 size={16} className="mr-2" />
                  Criar novo modelo
                </Button>
              )}
            </>
          )}
        </div>
      )}

      {!isLoading && (templates?.length ?? 0) > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {templates!.map((t) => (
            <TemplateCard
              key={t.id}
              template={t}
              naLixeira={filtros.lixeira}
              somenteLeitura={somentePublicos}
              onFavoritar={(item) =>
                mutations.alternarFavorito.mutate({ id: item.id, favorito: item.favorito })
              }
              onDuplicar={duplicar}
              onRenomear={setRenomeando}
              onVersoes={setVersoesDe}
              onExcluir={(item) => setConfirmacao({ tipo: "excluir", template: item })}
              onRestaurar={(item) => mutations.restaurar.mutate(item.id)}
              onExcluirDefinitivo={(item) => setConfirmacao({ tipo: "definitivo", template: item })}
            />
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
                if (tipo === "definitivo") await mutations.excluirDefinitivo.mutateAsync(template.id).catch(() => null);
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
