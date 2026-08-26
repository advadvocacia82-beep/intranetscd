import { useState } from "react";
import { Briefcase, Check, ChevronsUpDown, Loader2, User, UserCog, X } from "lucide-react";

import {
  useAdvogadosEscritorio,
  useBuscaClientes,
  useBuscaProcessos,
  type ClienteResumo,
  type ProcessoResumo,
} from "@/hooks/useContextoPreenchimento";
import { formatarDocumento } from "@/lib/br-doc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const SEM_USUARIO = "__nenhum__";

export interface Props {
  cliente: ClienteResumo | null;
  onCliente: (c: ClienteResumo | null) => void;
  processo: ProcessoResumo | null;
  onProcesso: (p: ProcessoResumo | null) => void;
  usuarioId: string | null;
  onUsuario: (id: string | null) => void;
  carregando?: boolean;
}

function documentoDoCliente(c: ClienteResumo): string {
  const doc = c.cpf || c.cnpj || "";
  return doc ? formatarDocumento(doc) : "documento pendente";
}

/** Faixa compacta de contexto: cliente, processo e advogado responsável. */
export default function BarraContexto({
  cliente,
  onCliente,
  processo,
  onProcesso,
  usuarioId,
  onUsuario,
  carregando,
}: Props) {
  const [abertoCliente, setAbertoCliente] = useState(false);
  const [buscaCliente, setBuscaCliente] = useState("");
  const [abertoProcesso, setAbertoProcesso] = useState(false);
  const [buscaProcesso, setBuscaProcesso] = useState("");

  const { data: clientes = [], isFetching: buscandoClientes } = useBuscaClientes(buscaCliente);
  const { data: processos, isFetching: buscandoProcessos } = useBuscaProcessos(
    buscaProcesso,
    cliente?.advbox_id ?? null
  );
  const { data: advogados = [] } = useAdvogadosEscritorio();

  const listaProcessos = [...(processos?.doCliente ?? []), ...(processos?.outros ?? [])];

  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-3 py-2">
      <Popover open={abertoCliente} onOpenChange={setAbertoCliente}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-9 max-w-[320px] justify-between gap-2 bg-background text-xs"
          >
            <span className="flex min-w-0 items-center gap-2">
              <User size={14} className="shrink-0 text-primary" />
              <span className="truncate">{cliente ? cliente.name : "Selecionar cliente"}</span>
            </span>
            <ChevronsUpDown size={13} className="shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[420px] p-0">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Nome, CPF ou CNPJ…"
              value={buscaCliente}
              onValueChange={setBuscaCliente}
            />
            <CommandList>
              {buscandoClientes && (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                  <Loader2 size={13} className="animate-spin" /> Buscando…
                </div>
              )}
              <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
              <CommandGroup>
                {clientes.map((c) => (
                  <CommandItem
                    key={c.advbox_id}
                    value={String(c.advbox_id)}
                    onSelect={() => {
                      onCliente(c);
                      setAbertoCliente(false);
                    }}
                    className="flex items-center gap-2"
                  >
                    <Check
                      size={13}
                      className={cn(
                        "shrink-0",
                        cliente?.advbox_id === c.advbox_id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{c.name}</span>
                      <span
                        className={cn(
                          "block text-[11px]",
                          c.cpf || c.cnpj ? "text-muted-foreground" : "text-destructive"
                        )}
                      >
                        {documentoDoCliente(c)}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {cliente && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Limpar cliente"
          onClick={() => {
            onCliente(null);
            onProcesso(null);
          }}
        >
          <X size={13} />
        </Button>
      )}

      <Popover open={abertoProcesso} onOpenChange={setAbertoProcesso}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="h-9 max-w-[320px] justify-between gap-2 bg-background text-xs"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Briefcase size={14} className="shrink-0 text-primary" />
              <span className="truncate">
                {processo ? processo.number || processo.name || "Processo" : "Selecionar processo"}
              </span>
            </span>
            <ChevronsUpDown size={13} className="shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[460px] p-0">
          <Command shouldFilter={false}>
            <CommandInput
              placeholder="Número do processo, ação ou cliente…"
              value={buscaProcesso}
              onValueChange={setBuscaProcesso}
            />
            <CommandList>
              {buscandoProcessos && (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-muted-foreground">
                  <Loader2 size={13} className="animate-spin" /> Buscando…
                </div>
              )}
              <CommandEmpty>Nenhum processo encontrado.</CommandEmpty>
              <CommandGroup>
                {listaProcessos.map((p) => (
                  <CommandItem
                    key={p.advbox_id}
                    value={String(p.advbox_id)}
                    onSelect={() => {
                      onProcesso(p);
                      setAbertoProcesso(false);
                    }}
                  >
                    <Check
                      size={13}
                      className={cn(
                        "mr-2 shrink-0",
                        processo?.advbox_id === p.advbox_id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">
                        {p.number || "Sem número"}
                      </span>
                      <span className="block truncate text-[11px] text-muted-foreground">
                        {[p.name, p.customer_name].filter(Boolean).join(" · ") || "—"}
                      </span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {processo && (
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label="Limpar processo"
          onClick={() => onProcesso(null)}
        >
          <X size={13} />
        </Button>
      )}

      <Select
        value={usuarioId ?? SEM_USUARIO}
        onValueChange={(v) => onUsuario(v === SEM_USUARIO ? null : v)}
      >
        <SelectTrigger
          className="h-9 w-[220px] bg-background text-xs"
          aria-label="Advogado responsável"
        >
          <span className="flex min-w-0 items-center gap-2">
            <UserCog size={14} className="shrink-0 text-primary" />
            <SelectValue placeholder="Responsável" />
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_USUARIO}>Sem responsável</SelectItem>
          {advogados.map((a) => (
            <SelectItem key={a.user_id} value={a.user_id}>
              {a.full_name ?? "Sem nome"}
              {a.oab ? ` — OAB ${a.oab}` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {carregando ? (
        <Badge variant="outline" className="gap-1 text-[11px]">
          <Loader2 size={11} className="animate-spin" /> Carregando dados
        </Badge>
      ) : cliente ? (
        <Badge variant="outline" className="border-emerald-500/40 text-[11px] text-emerald-600">
          Pré-visualização preenchida
        </Badge>
      ) : (
        <span className="text-[11px] text-muted-foreground">
          Escolha um cliente para ver o modelo preenchido
        </span>
      )}
    </div>
  );
}
