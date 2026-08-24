/**
 * Histórico de versões de um fluxo: ver, comparar e restaurar.
 * Restaurar copia o desenho antigo para o rascunho — nenhuma versão é apagada e
 * nenhuma execução em andamento muda de caminho.
 */

import { useMemo, useState } from "react";
import { History, Loader2, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { compararVersoes } from "@/lib/automacao/diffVersoes";
import { useRestaurarVersao, useVersoesFluxo, type VersaoItem } from "@/hooks/useAutomacaoVersoes";

interface Props {
  flowId: string;
  nomeFluxo: string;
  podeConfigurar: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}

function quando(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR");
}

export function VersoesDialog({ flowId, nomeFluxo, podeConfigurar, open, onOpenChange }: Props) {
  const { data: versoes, isLoading } = useVersoesFluxo(open ? flowId : undefined);
  const restaurar = useRestaurarVersao(flowId);

  const [de, setDe] = useState<string>("");
  const [para, setPara] = useState<string>("");
  const [restaurando, setRestaurando] = useState<VersaoItem | null>(null);
  const [justificativa, setJustificativa] = useState("");

  const lista = versoes ?? [];
  const vDe = lista.find((v) => v.id === de) ?? lista[1];
  const vPara = lista.find((v) => v.id === para) ?? lista[0];

  const mudancas = useMemo(
    () => (vDe && vPara ? compararVersoes(vDe.graph, vPara.graph) : []),
    [vDe, vPara],
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-primary" />
              Histórico de versões — {nomeFluxo}
            </DialogTitle>
            <DialogDescription>
              Cada publicação gera uma versão. As execuções que já estavam andando continuam na
              versão em que começaram.
            </DialogDescription>
          </DialogHeader>

          {isLoading && (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          )}

          {!isLoading && lista.length === 0 && (
            <p className="text-sm text-muted-foreground">Este fluxo ainda não tem versões.</p>
          )}

          <div className="space-y-2">
            {lista.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
                <Badge variant={v.publicado_em ? "default" : "secondary"}>v{v.numero_versao}</Badge>
                <span className="text-sm">
                  {v.publicado_em ? `Publicada em ${quando(v.publicado_em)}` : "Rascunho em edição"}
                </span>
                {v.autor_nome && (
                  <span className="text-xs text-muted-foreground">por {v.autor_nome}</span>
                )}
                <span className="text-xs text-muted-foreground">
                  {v.graph?.nodes?.length ?? 0} etapa(s) · {v.execucoes} execução(ões) nesta versão
                </span>
                {podeConfigurar && v.publicado_em && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto gap-1"
                    onClick={() => setRestaurando(v)}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Restaurar este desenho
                  </Button>
                )}
              </div>
            ))}
          </div>

          {lista.length >= 2 && (
            <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
              <p className="text-sm font-medium">Comparar duas versões</p>
              <div className="flex flex-wrap gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Versão anterior</Label>
                  <Select value={vDe?.id ?? ""} onValueChange={setDe}>
                    <SelectTrigger className="h-8 w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {lista.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          v{v.numero_versao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Versão mais nova</Label>
                  <Select value={vPara?.id ?? ""} onValueChange={setPara}>
                    <SelectTrigger className="h-8 w-[150px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {lista.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          v{v.numero_versao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {mudancas.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Não há diferença de etapas entre essas duas versões.
                </p>
              ) : (
                <ul className="space-y-2">
                  {mudancas.map((m, i) => (
                    <li key={i} className="text-sm">
                      <span
                        className={
                          m.tipo === "adicionada"
                            ? "text-emerald-600"
                            : m.tipo === "removida"
                              ? "text-destructive"
                              : "text-amber-600"
                        }
                      >
                        ●
                      </span>{" "}
                      {m.descricao}
                      {m.detalhes.length > 0 && (
                        <ul className="ml-4 list-disc text-xs text-muted-foreground">
                          {m.detalhes.map((d, j) => (
                            <li key={j}>{d}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!restaurando} onOpenChange={(o) => !o && setRestaurando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurar a versão v{restaurando?.numero_versao}</DialogTitle>
            <DialogDescription>
              O desenho desta versão é copiado para o rascunho atual. Nada é apagado e nenhuma
              execução em andamento muda de caminho. Depois de conferir, você publica normalmente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">Motivo (fica na auditoria)</Label>
            <Textarea
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              placeholder="Ex.: a versão nova estava criando tarefa para o responsável errado"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRestaurando(null)}>
              Cancelar
            </Button>
            <Button
              disabled={justificativa.trim().length < 3 || restaurar.isPending}
              onClick={() =>
                restaurando &&
                restaurar.mutate(
                  { versao: restaurando, justificativa },
                  {
                    onSuccess: () => {
                      setRestaurando(null);
                      setJustificativa("");
                    },
                  },
                )
              }
            >
              {restaurar.isPending && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Restaurar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
