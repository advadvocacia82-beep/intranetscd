import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import CamposRender from "./CamposRender";
import { useFormulario } from "@/hooks/useFormularios";

interface Props {
  formularioId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/** Pré-visualização interna: mostra o formulário como o cliente vê. */
export default function PreviewFormularioDialog({ formularioId, open, onOpenChange }: Props) {
  const { data, isLoading } = useFormulario(formularioId ?? undefined);
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{data?.formulario.nome ?? "Pré-visualização"}</DialogTitle>
        </DialogHeader>
        {isLoading || !data ? (
          <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="animate-spin" size={16} /> Carregando…
          </div>
        ) : (
          <div className="space-y-4">
            {data.formulario.descricao && (
              <p className="text-sm text-muted-foreground">{data.formulario.descricao}</p>
            )}
            <CamposRender
              campos={data.campos}
              respostas={respostas}
              onChange={(chave, valor) => setRespostas((r) => ({ ...r, [chave]: valor }))}
            />
            <p className="text-xs text-muted-foreground">
              Esta é apenas uma pré-visualização — nada é gravado aqui.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
