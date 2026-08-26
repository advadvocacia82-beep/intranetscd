import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { History, RotateCcw } from "lucide-react";
import { useTemplateVersoes } from "@/hooks/useTemplates";
import { dataHoraPtBr } from "@/lib/modelos/texto";

interface Props {
  templateId: string | null;
  nomeModelo: string;
  onOpenChange: (open: boolean) => void;
  onRestaurar: (versaoId: string) => void;
  restaurando: boolean;
}

export default function VersoesSheet({
  templateId,
  nomeModelo,
  onOpenChange,
  onRestaurar,
  restaurando,
}: Props) {
  const { data: versoes, isLoading, error } = useTemplateVersoes(templateId);

  return (
    <Sheet open={!!templateId} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Histórico de versões</SheetTitle>
          <SheetDescription className="line-clamp-2">{nomeModelo}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-3">
          {isLoading && (
            <>
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-lg" />
              ))}
            </>
          )}

          {error && (
            <p className="text-sm text-destructive">
              Erro ao carregar as versões: {(error as Error).message}
            </p>
          )}

          {!isLoading && !error && (versoes?.length ?? 0) === 0 && (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <History className="mx-auto mb-3 text-muted-foreground" size={24} />
              <p className="text-sm text-muted-foreground">
                Nenhuma versão anterior ainda. O histórico é gravado a cada alteração do modelo.
              </p>
            </div>
          )}

          {versoes?.map((v) => (
            <div key={v.id} className="rounded-lg border border-border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">Versão {v.versao}</p>
                  <p className="text-xs text-muted-foreground">{dataHoraPtBr(v.created_at)}</p>
                  {v.nome && <p className="mt-1 truncate text-xs text-muted-foreground">{v.nome}</p>}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={restaurando}
                  onClick={() => onRestaurar(v.id)}
                >
                  <RotateCcw size={14} className="mr-1.5" />
                  Restaurar
                </Button>
              </div>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
