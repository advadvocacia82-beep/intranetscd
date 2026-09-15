import { useEffect, useState } from "react";
import { Loader2, Sparkles, FolderPlus, Check, AlertTriangle, Wrench } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  useGarantirSubpastas, useSugerirSubpastas, useEstruturaPasta, useRepararPastaCliente,
  SUBPASTAS_PADRAO,
} from "@/hooks/useGoogleDrive";

/** Cria uma subpasta dentro da pasta aberta, sem duplicar nome já existente. */
export function CriarSubpastaDialog({
  open, onOpenChange, folderId, folderName,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  folderId: string;
  folderName: string;
}) {
  const [nome, setNome] = useState("");
  const garantir = useGarantirSubpastas();
  const estrutura = useEstruturaPasta(folderId, open);

  useEffect(() => { if (!open) setNome(""); }, [open]);

  const existentes = estrutura.data?.subpastas ?? [];
  const repetida = existentes.some(
    (s) => s.name.trim().toLowerCase() === nome.trim().toLowerCase(),
  );

  async function criar() {
    const limpo = nome.trim();
    if (!limpo) return;
    await garantir.mutateAsync({ folderId, nomes: [limpo] });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Criar subpasta</DialogTitle>
          <DialogDescription>
            A subpasta é criada dentro de <strong>{folderName}</strong>. Nada existente é movido ou apagado.
          </DialogDescription>
        </DialogHeader>

        <Input
          autoFocus
          placeholder="Ex.: Audiência, Perícia, Laudos"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !repetida) criar(); }}
        />
        {repetida && (
          <p className="flex items-center gap-2 text-xs text-amber-600">
            <AlertTriangle className="h-3.5 w-3.5" /> Já existe uma subpasta com esse nome.
          </p>
        )}

        {existentes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {existentes.map((s) => (
              <Badge key={s.id} variant="secondary" className="text-[10px]">{s.name}</Badge>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={criar} disabled={!nome.trim() || repetida || garantir.isPending}>
            {garantir.isPending
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              : <FolderPlus className="mr-2 h-4 w-4" />}
            Criar subpasta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Sugere subpastas com IA a partir dos processos do cliente e cria só as escolhidas. */
export function SubpastasIADialog({
  open, onOpenChange, folderId, folderName, clientId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  folderId: string;
  folderName: string;
  clientId?: number;
}) {
  const sugerir = useSugerirSubpastas();
  const garantir = useGarantirSubpastas();
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [dados, setDados] = useState<{ sugestoes: string[]; faltantesPadrao: string[]; existentes: string[] } | null>(null);

  useEffect(() => {
    if (!open) { setDados(null); setEscolhidas([]); return; }
    sugerir
      .mutateAsync({ folderId, clientId })
      .then((r) => {
        setDados(r);
        setEscolhidas([...r.faltantesPadrao]);
      })
      .catch(() => setDados(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, folderId, clientId]);

  function alternar(nome: string) {
    setEscolhidas((s) => (s.includes(nome) ? s.filter((n) => n !== nome) : [...s, nome]));
  }

  async function criar() {
    if (!escolhidas.length) { toast.info("Escolha ao menos uma subpasta"); return; }
    await garantir.mutateAsync({ folderId, nomes: escolhidas, clientId, source: "ia" });
    onOpenChange(false);
  }

  const grupos: Array<{ titulo: string; itens: string[] }> = dados
    ? [
      { titulo: "Estrutura padrão que está faltando", itens: dados.faltantesPadrao },
      { titulo: "Sugestões da IA para este cliente", itens: dados.sugestoes },
    ]
    : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Gerar subpastas com IA
          </DialogTitle>
          <DialogDescription>
            Sugestões para <strong>{folderName}</strong>. Escolha o que quer criar — as pastas que já
            existem não são recriadas e nada é movido.
          </DialogDescription>
        </DialogHeader>

        {sugerir.isPending ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Analisando os processos deste cliente…
          </p>
        ) : !dados ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Não foi possível gerar sugestões agora. Você pode criar as subpastas manualmente.
          </p>
        ) : (
          <ScrollArea className="max-h-[46vh] pr-3">
            <div className="space-y-4">
              {grupos.map((g) => (
                g.itens.length > 0 && (
                  <div key={g.titulo} className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{g.titulo}</p>
                    <div className="flex flex-wrap gap-2">
                      {g.itens.map((nome) => {
                        const ativa = escolhidas.includes(nome);
                        return (
                          <button
                            key={nome}
                            type="button"
                            onClick={() => alternar(nome)}
                            className={cn(
                              "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                              ativa
                                ? "border-primary bg-primary/10 text-primary"
                                : "hover:bg-muted",
                            )}
                          >
                            {ativa && <Check className="h-3 w-3" />} {nome}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
              ))}
              {dados.faltantesPadrao.length === 0 && dados.sugestoes.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  A estrutura desta pasta já está completa.
                </p>
              )}
              {dados.existentes.length > 0 && (
                <div className="space-y-2 border-t pt-3">
                  <p className="text-xs font-medium text-muted-foreground">Já existem</p>
                  <div className="flex flex-wrap gap-1.5">
                    {dados.existentes.map((n) => (
                      <Badge key={n} variant="secondary" className="text-[10px]">{n}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
          <Button onClick={criar} disabled={garantir.isPending || !escolhidas.length}>
            {garantir.isPending
              ? <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              : <FolderPlus className="mr-2 h-4 w-4" />}
            Criar {escolhidas.length || ""} subpasta{escolhidas.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Aviso e reparo individual da pasta aberta: completa as 8 subpastas padrão e,
 * quando o cliente já está vinculado, padroniza o nome como NOME - CPF.
 */
export function AvisoEstruturaPasta({
  folderId, folderName, parentId, onGerarIA,
}: {
  folderId: string;
  folderName: string;
  parentId?: string;
  onGerarIA: () => void;
}) {
  const estrutura = useEstruturaPasta(folderId, !!folderId);
  const garantir = useGarantirSubpastas();
  const reparar = useRepararPastaCliente();
  const d = estrutura.data;

  if (!d || !d.ehPastaCliente || !d.precisaReparo) return null;
  const clientId = d.vinculo?.client_id;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1">
        {d.faltantes.length > 0
          ? `Faltam ${d.faltantes.length} subpasta(s) padrão: ${d.faltantes.join(", ")}.`
          : "Esta pasta pode ser padronizada."}
        {d.duplicadaInterna.length > 0 && " Existe uma pasta repetida dentro dela — nada será apagado."}
        {!d.vinculo && " A pasta ainda não está vinculada a um cliente do cadastro."}
      </span>
      {d.faltantes.length > 0 && (
        <Button
          size="sm" variant="outline" className="h-7"
          disabled={garantir.isPending}
          onClick={() => garantir.mutate({ folderId, nomes: SUBPASTAS_PADRAO, clientId })}
        >
          {garantir.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="mr-1.5 h-3.5 w-3.5" />}
          Completar estrutura
        </Button>
      )}
      {clientId && (
        <Button
          size="sm" variant="outline" className="h-7"
          disabled={reparar.isPending}
          onClick={() => reparar.mutate({ folderId, folderName, clientId, parentId })}
        >
          {reparar.isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Wrench className="mr-1.5 h-3.5 w-3.5" />}
          Corrigir estrutura
        </Button>
      )}
      <Button size="sm" variant="ghost" className="h-7" onClick={onGerarIA}>
        <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Sugerir com IA
      </Button>
    </div>
  );
}
