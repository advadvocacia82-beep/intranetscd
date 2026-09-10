import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ArrowLeft, ArrowRight } from "lucide-react";
import CamposRender from "./CamposRender";
import { etapasVisiveis, type CampoFormulario } from "@/lib/formularios/tipos";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  nome: string;
  descricao?: string | null;
  campos: CampoFormulario[];
}

/** Pré-visualização interna: mostra como o formulário aparece no celular. */
export default function PreviewCelular({ open, onOpenChange, nome, descricao, campos }: Props) {
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});
  const [passo, setPasso] = useState(0);

  const etapas = useMemo(() => etapasVisiveis(campos, respostas), [campos, respostas]);
  const atual = etapas[Math.min(passo, Math.max(etapas.length - 1, 0))];
  const progresso = etapas.length ? ((Math.min(passo, etapas.length - 1) + 1) / etapas.length) * 100 : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-4 py-3">
          <DialogTitle className="text-base">Como fica no celular</DialogTitle>
        </DialogHeader>

        <div className="max-h-[75vh] overflow-y-auto bg-muted/30 px-4 py-5">
          <div className="mx-auto w-full max-w-sm space-y-4 rounded-2xl bg-card p-4 shadow-sm">
            <div>
              <h2 className="font-display text-lg font-semibold">{nome}</h2>
              {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
            </div>

            {etapas.length > 1 && (
              <div className="space-y-1.5">
                <Progress value={progresso} className="h-2" />
                <p className="text-xs text-muted-foreground">
                  {atual?.titulo} · etapa {Math.min(passo, etapas.length - 1) + 1} de {etapas.length}
                </p>
              </div>
            )}

            {atual ? (
              <CamposRender
                campos={campos}
                apenas={atual.campos}
                respostas={respostas}
                grande
                onChange={(chave, valor) => setRespostas((r) => ({ ...r, [chave]: valor }))}
              />
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhuma pergunta ativa para mostrar.
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                className="h-12 flex-1"
                disabled={passo === 0}
                onClick={() => setPasso((p) => Math.max(0, p - 1))}
              >
                <ArrowLeft size={16} className="mr-1.5" /> Voltar
              </Button>
              <Button
                className="h-12 flex-1"
                disabled={passo >= etapas.length - 1}
                onClick={() => setPasso((p) => Math.min(etapas.length - 1, p + 1))}
              >
                Continuar <ArrowRight size={16} className="ml-1.5" />
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
