import { useMemo, useState } from "react";
import { type Editor } from "@tiptap/react";
import { ChevronDown, Search, PlusCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { normalizarRotulo } from "@/lib/modelos/normalizar";
import type { Variavel } from "@/lib/modelos/types";

interface Props {
  editor: Editor;
  variaveis: Variavel[];
}

const MENUS: { titulo: string; grupos: string[] }[] = [
  { titulo: "Cliente", grupos: ["cliente", "representante"] },
  { titulo: "Processo", grupos: ["processo"] },
  { titulo: "Escritório e local", grupos: ["escritorio", "usuario", "data"] },
];

function MenuGrupo({
  editor,
  titulo,
  grupos,
  variaveis,
}: Props & { titulo: string; grupos: string[] }) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);

  const itens = useMemo(() => {
    const termo = normalizarRotulo(busca);
    return variaveis
      .filter((v) => grupos.includes(v.grupo))
      .filter((v) => !termo || v.rotulo_norm.includes(termo));
  }, [variaveis, grupos, busca]);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-1.5">
          {titulo}
          <ChevronDown size={14} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="relative border-b p-2">
          <Search
            size={14}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            autoFocus
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar variável..."
            className="h-8 pl-7 text-xs"
          />
        </div>
        <ScrollArea className="h-72">
          {itens.length === 0 ? (
            <p className="p-4 text-xs text-muted-foreground">Nenhuma variável encontrada.</p>
          ) : (
            <ul className="p-1">
              {itens.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-muted"
                    onClick={() => {
                      editor.chain().focus().inserirVariavel(v.rotulo).run();
                      setAberto(false);
                      setBusca("");
                    }}
                  >
                    <span className="truncate">{v.rotulo}</span>
                    <Badge
                      variant="outline"
                      className={
                        v.automatica
                          ? "shrink-0 border-primary/30 text-[10px] text-primary"
                          : "shrink-0 border-amber-500/40 text-[10px] text-amber-600"
                      }
                    >
                      {v.automatica ? "auto" : "manual"}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

export default function MenusVariaveis({ editor, variaveis }: Props) {
  const [dialogAberto, setDialogAberto] = useState(false);
  const [nomeManual, setNomeManual] = useState("");

  const inserirManual = () => {
    const rotulo = nomeManual.trim();
    if (!rotulo) return;
    editor.chain().focus().inserirVariavel(rotulo).run();
    setNomeManual("");
    setDialogAberto(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 px-3 py-2">
      <span className="text-xs font-medium text-muted-foreground">Inserir variável:</span>
      {MENUS.map((m) => (
        <MenuGrupo
          key={m.titulo}
          editor={editor}
          variaveis={variaveis}
          titulo={m.titulo}
          grupos={m.grupos}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="gap-1.5"
        onClick={() => setDialogAberto(true)}
      >
        <PlusCircle size={14} />
        Campo manual...
      </Button>

      <Dialog open={dialogAberto} onOpenChange={setDialogAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Campo manual</DialogTitle>
            <DialogDescription>
              O nome digitado é inserido como [[Nome]] e será pedido no momento de gerar o
              documento.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={nomeManual}
            onChange={(e) => setNomeManual(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                inserirManual();
              }
            }}
            placeholder="Ex.: Número do contrato"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={inserirManual} disabled={!nomeManual.trim()}>
              Inserir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
