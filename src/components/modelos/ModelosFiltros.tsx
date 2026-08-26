import { useEffect, useState } from "react";
import { Search, Star, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { useDocAreas, useDocTipos, type TemplateFiltros } from "@/hooks/useTemplates";

interface Props {
  filtros: TemplateFiltros;
  onChange: (parcial: Partial<TemplateFiltros>) => void;
  mostrarLixeira?: boolean;
}

export default function ModelosFiltros({ filtros, onChange, mostrarLixeira = true }: Props) {
  const { data: tipos } = useDocTipos();
  const { data: areas } = useDocAreas();
  const [buscaLocal, setBuscaLocal] = useState(filtros.busca);

  // Debounce de 300ms antes de refletir na URL.
  useEffect(() => {
    if (buscaLocal === filtros.busca) return;
    const t = setTimeout(() => onChange({ busca: buscaLocal }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaLocal]);

  useEffect(() => {
    setBuscaLocal(filtros.busca);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.busca]);

  return (
    <div className="sticky top-0 z-20 -mx-1 flex flex-col gap-3 border-b border-border bg-background/95 px-1 py-3 backdrop-blur md:flex-row md:items-center">
      <div className="relative flex-1 md:max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={buscaLocal}
          onChange={(e) => setBuscaLocal(e.target.value)}
          placeholder="Buscar modelo"
          aria-label="Buscar modelo"
          className="pl-9"
        />
      </div>

      <Select value={filtros.tipoId} onValueChange={(v) => onChange({ tipoId: v })}>
        <SelectTrigger className="md:w-48" aria-label="Tipo do documento">
          <SelectValue placeholder="Tipo do documento" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__all__">Todos os tipos</SelectItem>
          {tipos?.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filtros.areaId} onValueChange={(v) => onChange({ areaId: v })}>
        <SelectTrigger className="md:w-48" aria-label="Área">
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

      <div className="flex items-center gap-2">
        <Toggle
          pressed={filtros.favoritos}
          onPressedChange={(v) => onChange({ favoritos: v })}
          aria-label="Somente favoritos"
          variant="outline"
          className="gap-1.5"
        >
          <Star size={14} className={filtros.favoritos ? "fill-amber-400 text-amber-500" : ""} />
          Favoritos
        </Toggle>

        {mostrarLixeira && (
          <Toggle
            pressed={filtros.lixeira}
            onPressedChange={(v) => onChange({ lixeira: v })}
            aria-label="Lixeira"
            variant="outline"
            className="gap-1.5"
          >
            <Trash2 size={14} />
            Lixeira
          </Toggle>
        )}
      </div>
    </div>
  );
}
