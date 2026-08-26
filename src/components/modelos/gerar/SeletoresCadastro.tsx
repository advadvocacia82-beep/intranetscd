import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { formatarDocumento } from "@/lib/modelos/formatar";
import {
  useBuscaClientes,
  useBuscaProcessos,
  type ClienteResumo,
  type ProcessoResumo,
} from "@/hooks/useContextoPreenchimento";
import { cn } from "@/lib/utils";

function useTermoAtrasado(valor: string, ms = 300) {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = window.setTimeout(() => setAtrasado(valor), ms);
    return () => window.clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}

/* ------------------------------------------------------------- Cliente */

export function ClienteCombobox({
  selecionado,
  onSelecionar,
}: {
  selecionado: ClienteResumo | null;
  onSelecionar: (cliente: ClienteResumo | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const busca = useTermoAtrasado(termo);
  const { data: clientes = [], isFetching } = useBuscaClientes(busca);

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          className="h-auto w-full justify-between py-2 text-left font-normal"
        >
          <span className="min-w-0 flex-1 truncate">
            {selecionado ? (
              <span className="flex flex-col">
                <span className="truncate text-sm">{selecionado.name}</span>
                <span className="text-xs text-muted-foreground">
                  {selecionado.cpf || selecionado.cnpj
                    ? formatarDocumento(selecionado.cpf || selecionado.cnpj || "")
                    : "sem CPF/CNPJ no cadastro"}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">Buscar por nome, CPF ou CNPJ…</span>
            )}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Nome, CPF ou CNPJ…" value={termo} onValueChange={setTermo} />
          <CommandList>
            {isFetching && (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Buscando no ADVBOX…
              </div>
            )}
            {!isFetching && clientes.length === 0 && (
              <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
            )}
            {clientes.length > 0 && (
              <CommandGroup heading="Clientes">
                {selecionado && (
                  <CommandItem
                    value="__limpar__"
                    onSelect={() => {
                      onSelecionar(null);
                      setAberto(false);
                    }}
                    className="text-xs text-muted-foreground"
                  >
                    Limpar seleção
                  </CommandItem>
                )}
                {clientes.map((c) => (
                  <CommandItem
                    key={c.advbox_id}
                    value={String(c.advbox_id)}
                    onSelect={() => {
                      onSelecionar(c);
                      setAberto(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "mr-2 size-4",
                        selecionado?.advbox_id === c.advbox_id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{c.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {c.cpf || c.cnpj ? formatarDocumento(c.cpf || c.cnpj || "") : "sem CPF/CNPJ"}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------ Processo */

export function ProcessoCombobox({
  clienteId,
  selecionado,
  onSelecionar,
}: {
  clienteId: number | null;
  selecionado: ProcessoResumo | null;
  onSelecionar: (processo: ProcessoResumo | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const busca = useTermoAtrasado(termo);
  const { data, isFetching } = useBuscaProcessos(busca, clienteId);
  const doCliente = data?.doCliente ?? [];
  const outros = data?.outros ?? [];

  const item = (p: ProcessoResumo) => (
    <CommandItem
      key={p.advbox_id}
      value={String(p.advbox_id)}
      onSelect={() => {
        onSelecionar(p);
        setAberto(false);
      }}
    >
      <Check
        className={cn(
          "mr-2 size-4",
          selecionado?.advbox_id === p.advbox_id ? "opacity-100" : "opacity-0"
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{p.number || p.name || `#${p.advbox_id}`}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {p.customer_name || p.name || "sem parte informada"}
        </span>
      </span>
    </CommandItem>
  );

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          className="h-auto w-full justify-between py-2 text-left font-normal"
        >
          <span className="min-w-0 flex-1 truncate">
            {selecionado ? (
              <span className="flex flex-col">
                <span className="truncate text-sm">
                  {selecionado.number || selecionado.name || `#${selecionado.advbox_id}`}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {selecionado.customer_name || "—"}
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">Buscar por número ou parte…</span>
            )}
          </span>
          <Search className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Número do processo ou parte…" value={termo} onValueChange={setTermo} />
          <CommandList>
            {isFetching && (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" /> Buscando no ADVBOX…
              </div>
            )}
            {!isFetching && doCliente.length === 0 && outros.length === 0 && (
              <CommandEmpty>Nenhum processo encontrado.</CommandEmpty>
            )}
            {selecionado && (
              <CommandGroup>
                <CommandItem
                  value="__limpar__"
                  onSelect={() => {
                    onSelecionar(null);
                    setAberto(false);
                  }}
                  className="text-xs text-muted-foreground"
                >
                  Limpar seleção
                </CommandItem>
              </CommandGroup>
            )}
            {doCliente.length > 0 && (
              <CommandGroup
                heading={
                  <span className="flex items-center gap-2">
                    Do cliente selecionado
                    <Badge variant="secondary" className="h-4 px-1 text-[10px]">
                      {doCliente.length}
                    </Badge>
                  </span>
                }
              >
                {doCliente.map(item)}
              </CommandGroup>
            )}
            {outros.length > 0 && (
              <CommandGroup heading={clienteId ? "Outros processos" : "Processos"}>
                {outros.map(item)}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
