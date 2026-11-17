import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export interface OpcaoResponsavel { id: number; nome: string }

/** Seletor de responsáveis com pesquisa, rolagem interna e seleção múltipla (ordem alfabética). */
export default function ResponsaveisMultiSelect({ opcoes, valor, onChange }: {
  opcoes: OpcaoResponsavel[]; valor: number[]; onChange: (ids: number[]) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const ordenadas = useMemo(() => [...opcoes].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [opcoes]);
  const sel = new Set(valor);
  const rotulo = valor.length === 0 ? "Todos os responsáveis"
    : valor.length === 1 ? (opcoes.find((o) => o.id === valor[0])?.nome ?? "1 selecionado")
    : `${valor.length} responsáveis`;
  const alternar = (id: number) => onChange(sel.has(id) ? valor.filter((v) => v !== id) : [...valor, id]);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={aberto} aria-label="Responsáveis"
          className="h-9 w-full justify-between text-sm font-normal">
          <span className="flex min-w-0 items-center gap-2">
            <Users className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{rotulo}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12}
        className="w-[min(320px,calc(100vw-24px))] p-0">
        <Command>
          <CommandInput placeholder="Pesquisar colaborador..." />
          <CommandList className="max-h-[min(280px,45vh)]">
            <CommandEmpty>Nenhum colaborador encontrado.</CommandEmpty>
            <CommandGroup>
              {ordenadas.map((o) => (
                <CommandItem key={o.id} value={o.nome} onSelect={() => alternar(o.id)} className="text-sm">
                  <span className={`mr-2 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary ${sel.has(o.id) ? "bg-primary text-primary-foreground" : "opacity-60"}`}>
                    {sel.has(o.id) && <Check className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{o.nome}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
          {valor.length > 0 && (
            <div className="border-t border-border p-1.5">
              <Button variant="ghost" size="sm" className="h-8 w-full text-xs" onClick={() => onChange([])}>
                <X className="mr-1 h-3.5 w-3.5" />Limpar seleção
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
