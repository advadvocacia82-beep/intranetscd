import { useRef, useState } from "react";
import { Braces } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import {
  VARIAVEIS_DISPONIVEIS,
  inserirVariavel,
  previewComExemplos,
  variaveisInvalidas,
} from "@/lib/automacao/variaveis";

interface Props {
  valor: string;
  onChange: (valor: string) => void;
}

export function DescricaoComVariaveis({ valor, onChange }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [aberto, setAberto] = useState(false);
  const invalidas = variaveisInvalidas(valor);

  const inserir = (chave: string) => {
    const pos = ref.current?.selectionStart ?? valor.length;
    onChange(inserirVariavel(valor, chave, pos));
    setAberto(false);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs">Descrição da tarefa</Label>
        <Popover open={aberto} onOpenChange={setAberto}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" className="h-7 gap-1 text-xs">
              <Braces className="h-3 w-3" />
              Inserir dado do processo
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-2">
            <p className="px-1 pb-2 text-xs text-muted-foreground">
              O sistema troca automaticamente pelo dado real de cada processo.
            </p>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {VARIAVEIS_DISPONIVEIS.map((v) => (
                <button
                  key={v.chave}
                  type="button"
                  onClick={() => inserir(v.chave)}
                  className="w-full rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <span className="block text-sm font-medium">{v.rotulo}</span>
                  <span className="block text-xs text-muted-foreground">Ex.: {v.exemplo}</span>
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <Textarea
        ref={ref}
        rows={4}
        value={valor}
        placeholder="Ex.: Elaborar petição inicial de BPC para {{cliente.nome}} no processo {{processo.numero}}."
        onChange={(e) => onChange(e.target.value)}
      />

      {valor.trim() && (
        <div className="rounded-md border bg-muted/40 p-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Como vai aparecer no ADVBOX
          </p>
          <p className="whitespace-pre-wrap text-xs">{previewComExemplos(valor)}</p>
        </div>
      )}

      {invalidas.length > 0 && (
        <p className="text-xs text-destructive">
          {invalidas.length === 1
            ? `O dado {{${invalidas[0]}}} não existe. Use o botão acima para escolher um dado válido.`
            : `Estes dados não existem: ${invalidas.map((v) => `{{${v}}}`).join(", ")}.`}
        </p>
      )}
    </div>
  );
}
