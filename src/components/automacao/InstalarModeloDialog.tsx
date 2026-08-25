/**
 * Instalação de um modelo pronto.
 *
 * A tela pede duas coisas, em linguagem de escritório:
 * 1. Quem faz cada parte do trabalho (papel → colaborador real do ADVBOX).
 * 2. Em quais processos o fluxo deve entrar (grupo de ação, conferido no ADVBOX).
 *
 * O fluxo nasce como RASCUNHO: nada roda até alguém publicar.
 */

import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Info, Loader2, Users } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdvboxApoio } from "@/hooks/useAdvboxApoio";
import {
  papeisDoModelo,
  resumoDoModelo,
  rotuloPapel,
  useInstalarModelo,
} from "@/hooks/useFlowTemplates";
import type { FlowTemplate, MapeamentoPapeis } from "@/types/automacao";

const SEM_VINCULO = "__sem_vinculo__";

interface Props {
  modelo: FlowTemplate | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function InstalarModeloDialog({ modelo, open, onOpenChange }: Props) {
  const navigate = useNavigate();
  const { apoio, isLoading, erro } = useAdvboxApoio();
  const instalar = useInstalarModelo();

  const [papeis, setPapeis] = useState<MapeamentoPapeis>({});
  const [grupo, setGrupo] = useState<string>(SEM_VINCULO);

  const papeisNecessarios = useMemo(() => (modelo ? papeisDoModelo(modelo) : []), [modelo]);
  const resumo = useMemo(() => (modelo ? resumoDoModelo(modelo) : null), [modelo]);

  // sugestão de vínculo só entra se existir de verdade no ADVBOX
  const sugestaoConfere = useMemo(() => {
    const sug = modelo?.vinculo_sugerido?.grupo_acao?.trim();
    if (!sug) return null;
    return apoio.gruposAcao.find((g) => g.nome.toLowerCase() === sug.toLowerCase())?.nome ?? null;
  }, [modelo, apoio.gruposAcao]);

  useEffect(() => {
    if (!open) return;
    setPapeis({});
    setGrupo(sugestaoConfere ?? SEM_VINCULO);
  }, [open, modelo?.id, sugestaoConfere]);

  if (!modelo) return null;

  const faltam = papeisNecessarios.filter((p) => !papeis[p]?.id);

  const confirmar = async () => {
    const id = await instalar.mutateAsync({
      template: modelo,
      papeis,
      grupoAcao: grupo === SEM_VINCULO ? null : grupo,
    });
    onOpenChange(false);
    navigate(`/automacao/fluxos/${id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Instalar “{modelo.nome}”</DialogTitle>
          <DialogDescription>
            {resumo?.tarefas} tarefas · {resumo?.decisoes} pontos de decisão. O fluxo é criado como
            rascunho: você revisa tudo no desenho antes de publicar.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[55vh] pr-3">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Users className="h-4 w-4" />
                Quem faz cada parte do trabalho
              </div>
              <p className="text-xs text-muted-foreground">
                O modelo não vem com nomes. Escolha o colaborador do ADVBOX que assume cada função —
                depois é possível trocar em qualquer tarefa.
              </p>
              {erro && (
                <Alert variant="destructive">
                  <AlertDescription className="text-xs">
                    Não foi possível carregar os colaboradores do ADVBOX agora: {erro}
                  </AlertDescription>
                </Alert>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {papeisNecessarios.map((papel) => (
                  <div key={papel} className="space-y-1">
                    <Label className="text-xs">{rotuloPapel(papel)}</Label>
                    <Select
                      value={papeis[papel]?.id ? String(papeis[papel]!.id) : undefined}
                      onValueChange={(v) => {
                        const c = apoio.colaboradores.find((x) => String(x.id) === v);
                        setPapeis((m) => ({
                          ...m,
                          [papel]: c ? { id: c.id, nome: c.name } : null,
                        }));
                      }}
                      disabled={isLoading || !apoio.colaboradores.length}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={isLoading ? "Carregando…" : "Escolher colaborador"}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {apoio.colaboradores.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Entrar em quais processos?</Label>
              <Select value={grupo} onValueChange={setGrupo}>
                <SelectTrigger>
                  <SelectValue placeholder="Escolher grupo de ação" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_VINCULO}>Decidir depois (sem vínculo)</SelectItem>
                  {apoio.gruposAcao.map((g) => (
                    <SelectItem key={g.nome} value={g.nome}>
                      {g.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {sugestaoConfere ? (
                  <>
                    Sugestão do modelo conferida no ADVBOX: <strong>{sugestaoConfere}</strong>.
                  </>
                ) : modelo.vinculo_sugerido?.grupo_acao ? (
                  <>
                    O modelo sugere “{modelo.vinculo_sugerido.grupo_acao}”, mas esse grupo de ação
                    não existe no seu ADVBOX. Escolha um da lista ou deixe para depois.
                  </>
                ) : (
                  "Sem sugestão: escolha o grupo de ação ou deixe para depois."
                )}
              </p>
            </div>

            <div className="rounded-lg border bg-muted/40 p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-medium">
                <Info className="h-3.5 w-3.5" />
                O que este fluxo faz, na ordem
              </div>
              <ol className="space-y-1 text-xs text-muted-foreground">
                {resumo?.passos.map((p, i) => (
                  <li key={`${p}-${i}`} className="flex gap-2">
                    <span className="text-foreground/60">{i + 1}.</span>
                    {p}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="items-center gap-2 sm:justify-between">
          <div className="text-xs text-muted-foreground">
            {faltam.length ? (
              <Badge variant="secondary">
                Faltam {faltam.length} responsável(is): {faltam.map(rotuloPapel).join(", ")}
              </Badge>
            ) : (
              <span className="flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Tudo escolhido
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => void confirmar()}
              disabled={!!faltam.length || instalar.isPending}
              className="gap-1"
            >
              {instalar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Instalar como rascunho
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
