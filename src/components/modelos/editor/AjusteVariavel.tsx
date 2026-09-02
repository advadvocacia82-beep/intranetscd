import { useEffect, useState } from "react";
import { type Editor } from "@tiptap/react";
import { Bold, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { PapelDocumento, Variavel } from "@/lib/modelos/types";

const SEM_PAPEL = "__nenhum__";

const PAPEIS: PapelDocumento[] = [
  "outorgante",
  "outorgado",
  "contratante",
  "contratado",
  "requerente",
  "requerido",
  "autor",
  "reu",
  "exequente",
  "executado",
  "inventariante",
  "representante",
  "representado",
  "advogado",
  "sociedade",
];

/**
 * Ajuste da OCORRÊNCIA selecionada: só esta pílula deste modelo. Serve para o
 * caso em que o padrão do catálogo não vale naquele parágrafo específico.
 * O valor fica gravado no HTML do modelo (data-negrito / data-papel).
 */
export default function AjusteVariavel({
  editor,
  variaveis,
}: {
  editor: Editor;
  variaveis: Variavel[];
}) {
  const [, forcar] = useState(0);

  useEffect(() => {
    const atualizar = () => forcar((n) => n + 1);
    editor.on("selectionUpdate", atualizar);
    editor.on("transaction", atualizar);
    return () => {
      editor.off("selectionUpdate", atualizar);
      editor.off("transaction", atualizar);
    };
  }, [editor]);

  if (!editor.isActive("variavel")) return null;

  const attrs = editor.getAttributes("variavel") as {
    rotulo?: string;
    negrito?: string;
    papel?: string;
  };
  const rotulo = String(attrs.rotulo ?? "");
  const negrito = String(attrs.negrito ?? "auto");
  const papel = String(attrs.papel ?? "");
  const doCatalogo = variaveis.find((v) => v.rotulo_norm === normalizarRotulo(rotulo));
  const padrao = doCatalogo?.negrito ? "sempre negrito" : "sem negrito";

  const definir = (campos: Record<string, string>) =>
    editor.chain().focus().updateAttributes("variavel", campos).run();

  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-3 py-2">
      <span className="flex items-center gap-1.5 text-xs font-medium">
        <SlidersHorizontal size={13} />
        {rotulo || "variável"}
      </span>
      <Badge variant="outline" className="text-[10px] font-normal">
        catálogo: {padrao}
      </Badge>

      <div className="flex items-center gap-1.5">
        <Label className="flex items-center gap-1 text-xs text-muted-foreground">
          <Bold size={12} /> nesta ocorrência
        </Label>
        <Select value={negrito} onValueChange={(v) => definir({ negrito: v })}>
          <SelectTrigger className="h-8 w-[190px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">automático (catálogo)</SelectItem>
            <SelectItem value="sim">sempre em negrito</SelectItem>
            <SelectItem value="nao">nunca em negrito</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-1.5">
        <Label className="text-xs text-muted-foreground">papel</Label>
        <Select
          value={papel || SEM_PAPEL}
          onValueChange={(v) => definir({ papel: v === SEM_PAPEL ? "" : v })}
        >
          <SelectTrigger className="h-8 w-[170px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_PAPEL}>— nenhum —</SelectItem>
            {PAPEIS.map((p) => (
              <SelectItem key={p} value={p}>
                {p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
