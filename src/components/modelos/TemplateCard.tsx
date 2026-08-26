import { Link } from "react-router-dom";
import {
  MoreVertical,
  Star,
  FilePlus2,
  Pencil,
  Copy,
  Type,
  History,
  Trash2,
  RotateCcw,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import TemplateMiniatura from "./TemplateMiniatura";
import { dataCurtaPtBr } from "@/lib/modelos/texto";
import type { TemplateItem } from "@/hooks/useTemplates";

interface Props {
  template: TemplateItem;
  naLixeira: boolean;
  somenteLeitura?: boolean;
  onFavoritar: (t: TemplateItem) => void;
  onDuplicar: (t: TemplateItem) => void;
  onRenomear: (t: TemplateItem) => void;
  onVersoes: (t: TemplateItem) => void;
  onExcluir: (t: TemplateItem) => void;
  onRestaurar: (t: TemplateItem) => void;
  onExcluirDefinitivo: (t: TemplateItem) => void;
}

export default function TemplateCard({
  template,
  naLixeira,
  somenteLeitura = false,
  onFavoritar,
  onDuplicar,
  onRenomear,
  onVersoes,
  onExcluir,
  onRestaurar,
  onExcluirDefinitivo,
}: Props) {
  const destino = naLixeira ? "#" : `/modelos/gerar/${template.id}`;

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-lg focus-within:ring-2 focus-within:ring-ring">
      <Link
        to={destino}
        aria-label={`Gerar documento com o modelo ${template.nome}`}
        className={cn("block", naLixeira && "pointer-events-none opacity-70")}
        tabIndex={naLixeira ? -1 : 0}
      >
        <TemplateMiniatura conteudo={template.conteudo} />
      </Link>

      <button
        type="button"
        onClick={() => onFavoritar(template)}
        aria-label={template.favorito ? "Remover dos favoritos" : "Adicionar aos favoritos"}
        aria-pressed={template.favorito}
        className="absolute right-2 top-2 rounded-full bg-background/90 p-1.5 text-muted-foreground shadow-sm backdrop-blur transition-colors hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Star size={16} className={cn(template.favorito && "fill-amber-400 text-amber-500")} />
      </button>

      <div className="flex flex-1 flex-col gap-2 border-t border-border p-3">
        <div className="flex items-start justify-between gap-1">
          <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-tight text-foreground">
            {template.nome}
          </h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                aria-label={`Ações do modelo ${template.nome}`}
              >
                <MoreVertical size={16} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {naLixeira ? (
                <>
                  <DropdownMenuItem onClick={() => onRestaurar(template)}>
                    <RotateCcw size={14} className="mr-2" />
                    Restaurar
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={() => onExcluirDefinitivo(template)}
                  >
                    <Trash2 size={14} className="mr-2" />
                    Excluir definitivamente
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem asChild>
                    <Link to={`/modelos/gerar/${template.id}`}>
                      <FilePlus2 size={14} className="mr-2" />
                      Gerar documento
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to={`/modelos/editor/${template.id}`}>
                      <Pencil size={14} className="mr-2" />
                      Editar modelo
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onDuplicar(template)}>
                    <Copy size={14} className="mr-2" />
                    Duplicar
                  </DropdownMenuItem>
                  {!somenteLeitura && (
                    <DropdownMenuItem onClick={() => onRenomear(template)}>
                      <Type size={14} className="mr-2" />
                      Renomear
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onVersoes(template)}>
                    <History size={14} className="mr-2" />
                    Histórico de versões
                  </DropdownMenuItem>
                  {!somenteLeitura && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => onExcluir(template)}
                      >
                        <Trash2 size={14} className="mr-2" />
                        Excluir
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {template.tipo_nome && (
            <Badge variant="secondary" className="text-[11px] font-normal">
              {template.tipo_nome}
            </Badge>
          )}
          {template.area_nome && (
            <Badge variant="outline" className="text-[11px] font-normal">
              {template.area_nome}
            </Badge>
          )}
        </div>

        <p className="mt-auto text-[11px] text-muted-foreground">
          Atualizado {dataCurtaPtBr(template.updated_at)}
        </p>
      </div>
    </div>
  );
}
