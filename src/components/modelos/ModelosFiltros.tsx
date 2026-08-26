import { useEffect, useState } from "react";
import { LayoutGrid, List, Search, Star, Trash2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useDocAreas, useDocTipos, type ModoVisualizacao, type TemplateFiltros } from "@/hooks/useTemplates";

interface Props {
  filtros: TemplateFiltros;
  onChange: (parcial: Partial<TemplateFiltros>) => void;
  mostrarLixeira?: boolean;
  modo: ModoVisualizacao;
  onModo: (modo: ModoVisualizacao) => void;
  total?: number;
}

function Chip({
  ativo,
  onClick,
  children,
  className,
  "aria-label": ariaLabel,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      aria-label={ariaLabel}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ativo
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
        className
      )}
    >
      {children}
    </button>
  );
}

export default function ModelosFiltros({
  filtros,
  onChange,
  mostrarLixeira = true,
  modo,
  onModo,
  total,
}: Props) {
  const { data: tipos } = useDocTipos();
  const { data: areas } = useDocAreas();
  const [buscaLocal, setBuscaLocal] = useState(filtros.busca);

  // Debounce curto: a busca acompanha a digitação sem recarregar a URL a cada tecla.
  useEffect(() => {
    if (buscaLocal === filtros.busca) return;
    const t = setTimeout(() => onChange({ busca: buscaLocal }), 180);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaLocal]);

  useEffect(() => {
    setBuscaLocal(filtros.busca);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.busca]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={buscaLocal}
            onChange={(e) => setBuscaLocal(e.target.value)}
            placeholder="Buscar por nome, categoria, área ou conteúdo do modelo"
            aria-label="Buscar modelo"
            className="h-11 rounded-full border-border bg-card pl-10 pr-10 text-sm shadow-sm"
          />
          {buscaLocal && (
            <button
              type="button"
              onClick={() => setBuscaLocal("")}
              aria-label="Limpar busca"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <Select value={filtros.areaId} onValueChange={(v) => onChange({ areaId: v })}>
          <SelectTrigger className="h-11 rounded-full border-border bg-card px-4 text-sm shadow-sm sm:w-48" aria-label="Área">
            <SelectValue placeholder="Área" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">Todas as áreas</SelectItem>
            {areas?.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-border bg-card p-1 shadow-sm">
          <button
            type="button"
            onClick={() => onModo("grade")}
            aria-label="Ver em grade"
            aria-pressed={modo === "grade"}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
              modo === "grade" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid size={16} />
          </button>
          <button
            type="button"
            onClick={() => onModo("lista")}
            aria-label="Ver em lista"
            aria-pressed={modo === "lista"}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-full transition-colors",
              modo === "lista" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List size={16} />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Chip ativo={filtros.tipoId === "__all__"} onClick={() => onChange({ tipoId: "__all__" })}>
          Todos
        </Chip>
        {tipos?.map((t) => (
          <Chip key={t.id} ativo={filtros.tipoId === t.id} onClick={() => onChange({ tipoId: t.id })}>
            {t.nome}
          </Chip>
        ))}

        <span className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <Chip
          ativo={filtros.favoritos}
          onClick={() => onChange({ favoritos: !filtros.favoritos })}
          aria-label="Somente favoritos"
        >
          <Star size={13} className={cn(filtros.favoritos && "fill-amber-400 text-amber-500")} />
          Favoritos
        </Chip>

        {mostrarLixeira && (
          <Chip ativo={filtros.lixeira} onClick={() => onChange({ lixeira: !filtros.lixeira })} aria-label="Lixeira">
            <Trash2 size={13} />
            Lixeira
          </Chip>
        )}

        {typeof total === "number" && (
          <span className="ml-auto text-xs text-muted-foreground">
            {total} {total === 1 ? "modelo" : "modelos"}
          </span>
        )}
      </div>
    </div>
  );
}
