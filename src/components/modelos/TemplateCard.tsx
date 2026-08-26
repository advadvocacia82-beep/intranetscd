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
  Download,
  FileText,
  Users,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { dataCurtaPtBr } from "@/lib/modelos/texto";
import type { TemplateItem } from "@/hooks/useTemplates";

export interface AcoesModelo {
  naLixeira: boolean;
  somenteLeitura?: boolean;
  onFavoritar: (t: TemplateItem) => void;
  onDuplicar: (t: TemplateItem) => void;
  onRenomear: (t: TemplateItem) => void;
  onVersoes: (t: TemplateItem) => void;
  onExcluir: (t: TemplateItem) => void;
  onRestaurar: (t: TemplateItem) => void;
  onExcluirDefinitivo: (t: TemplateItem) => void;
  onBaixar: (t: TemplateItem) => void;
}

interface Props extends AcoesModelo {
  template: TemplateItem;
}

/** Menu ⋮ compartilhado pelo card e pela linha da lista. */
export function MenuModelo({ template, ...a }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Ações do modelo ${template.nome}`}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MoreVertical size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {a.naLixeira ? (
          <>
            <DropdownMenuItem onClick={() => a.onRestaurar(template)}>
              <RotateCcw size={14} className="mr-2" />
              Restaurar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => a.onExcluirDefinitivo(template)}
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
            <DropdownMenuItem onClick={() => a.onBaixar(template)}>
              <Download size={14} className="mr-2" />
              Baixar .docx
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => a.onDuplicar(template)}>
              <Copy size={14} className="mr-2" />
              Duplicar
            </DropdownMenuItem>
            {!a.somenteLeitura && (
              <DropdownMenuItem onClick={() => a.onRenomear(template)}>
                <Type size={14} className="mr-2" />
                Renomear
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => a.onVersoes(template)}>
              <History size={14} className="mr-2" />
              Histórico de versões
            </DropdownMenuItem>
            {!a.somenteLeitura && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => a.onExcluir(template)}
                >
                  <Trash2 size={14} className="mr-2" />
                  Mover para a lixeira
                </DropdownMenuItem>
              </>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function BotaoFavorito({ template, onFavoritar }: { template: TemplateItem; onFavoritar: (t: TemplateItem) => void }) {
  return (
    <button
      type="button"
      onClick={() => onFavoritar(template)}
      aria-label={template.favorito ? "Remover dos favoritos" : "Adicionar aos favoritos"}
      aria-pressed={template.favorito}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Star size={16} className={cn(template.favorito && "fill-amber-400 text-amber-500")} />
    </button>
  );
}

/* ------------------------------------------------------------------ card */

export default function TemplateCard({ template, ...a }: Props) {
  const destino = a.naLixeira ? "#" : `/modelos/gerar/${template.id}`;

  return (
    <div className="group relative flex h-full flex-col rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-within:ring-2 focus-within:ring-ring">
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileText size={17} />
        </span>

        <div className="flex shrink-0 items-center">
          {!a.naLixeira && <BotaoFavorito template={template} onFavoritar={a.onFavoritar} />}
          <MenuModelo template={template} {...a} />
        </div>
      </div>

      <Link
        to={destino}
        aria-label={`Gerar documento com o modelo ${template.nome}`}
        className={cn("mt-3 block", a.naLixeira && "pointer-events-none opacity-70")}
        tabIndex={a.naLixeira ? -1 : 0}
      >
        <h3
          title={template.nome}
          className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-foreground group-hover:text-primary"
        >
          {template.nome}
        </h3>
      </Link>

      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        {template.tipo_nome && (
          <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium text-foreground/70">{template.tipo_nome}</span>
        )}
        {template.area_nome && <span>{template.area_nome}</span>}
        {template.publico && (
          <span className="inline-flex items-center gap-1 text-primary">
            <Users size={11} /> Equipe
          </span>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[11px] text-muted-foreground">
        <span className="truncate">{template.autor_nome ?? ""}</span>
        <span className="shrink-0">Atualizado {dataCurtaPtBr(template.updated_at)}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ linha */

export function TemplateLinha({ template, ...a }: Props) {
  const destino = a.naLixeira ? "#" : `/modelos/gerar/${template.id}`;

  return (
    <div className="group flex items-center gap-3 border-b border-border px-3 py-2.5 transition-colors last:border-0 hover:bg-muted/40">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FileText size={15} />
      </span>

      <Link
        to={destino}
        className={cn("min-w-0 flex-1", a.naLixeira && "pointer-events-none opacity-70")}
        tabIndex={a.naLixeira ? -1 : 0}
      >
        <p className="truncate text-sm font-medium text-foreground group-hover:text-primary">{template.nome}</p>
        <p className="truncate text-[11px] text-muted-foreground sm:hidden">
          {[template.tipo_nome, template.area_nome].filter(Boolean).join(" · ")}
        </p>
      </Link>

      <span className="hidden w-28 shrink-0 truncate text-xs text-muted-foreground sm:block">
        {template.tipo_nome ?? "—"}
      </span>
      <span className="hidden w-32 shrink-0 truncate text-xs text-muted-foreground md:block">
        {template.area_nome ?? "—"}
      </span>
      <span className="hidden w-40 shrink-0 truncate text-xs text-muted-foreground lg:block">
        {template.autor_nome ?? "—"}
      </span>
      <span className="hidden w-24 shrink-0 text-right text-xs text-muted-foreground sm:block">
        {dataCurtaPtBr(template.updated_at)}
      </span>

      <div className="flex shrink-0 items-center">
        {!a.naLixeira && <BotaoFavorito template={template} onFavoritar={a.onFavoritar} />}
        <MenuModelo template={template} {...a} />
      </div>
    </div>
  );
}
