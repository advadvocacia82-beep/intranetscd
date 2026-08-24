import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ProblemaValidacao } from "@/lib/automacao/validacao";
import { podePublicar } from "@/lib/automacao/validacao";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  problemas: ProblemaValidacao[];
  onIrParaBloco: (step_key: string) => void;
  onConfirmarPublicacao: () => void;
  publicando: boolean;
}

export function ValidacaoDialog({
  open,
  onOpenChange,
  problemas,
  onIrParaBloco,
  onConfirmarPublicacao,
  publicando,
}: Props) {
  const liberado = podePublicar(problemas);
  const erros = problemas.filter((p) => p.nivel === "erro");
  const avisos = problemas.filter((p) => p.nivel === "aviso");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {liberado ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-success" />
                Fluxo pronto para publicar
              </>
            ) : (
              <>
                <AlertTriangle className="h-5 w-5 text-destructive" />
                Faltam ajustes para publicar
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {liberado
              ? "Ao publicar, este fluxo passa a valer para os processos novos. Os que já estão em andamento continuam na versão anterior."
              : "Corrija os pontos abaixo. Cada item mostra o que resolver."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {erros.map((p, i) => (
            <div key={`e-${i}`} className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
              <p className="text-sm font-medium">{p.mensagem}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{p.comoResolver}</p>
              {p.step_key && (
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs"
                  onClick={() => {
                    onIrParaBloco(p.step_key!);
                    onOpenChange(false);
                  }}
                >
                  Abrir esse bloco
                </Button>
              )}
            </div>
          ))}

          {avisos.map((p, i) => (
            <div key={`a-${i}`} className="rounded-lg border border-warning/40 bg-warning/5 p-3">
              <p className="flex items-start gap-2 text-sm font-medium">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                {p.mensagem}
              </p>
              <p className="mt-0.5 pl-6 text-xs text-muted-foreground">{p.comoResolver}</p>
            </div>
          ))}

          {problemas.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum problema encontrado no desenho do fluxo.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {liberado ? "Cancelar" : "Voltar e ajustar"}
          </Button>
          {liberado && (
            <Button onClick={onConfirmarPublicacao} disabled={publicando}>
              Publicar fluxo
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
