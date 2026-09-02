import { useRef } from "react";
import { type Editor } from "@tiptap/react";
// Imports de tipo: carregam as augmentações de comandos das extensões usadas.
import type {} from "@tiptap/starter-kit";
import type {} from "@tiptap/extension-text-align";
import type {} from "@tiptap/extension-table";
import type {} from "@tiptap/extension-image";
import type {} from "@tiptap/extension-text-style";
import type {} from "@tiptap/extension-highlight";
import type {} from "@tiptap/extension-link";
import type {} from "@tiptap/extension-list";
import type {} from "@tiptap/extensions";
import type {} from "@/lib/modelos/recuoExtension";
import type {} from "@/lib/modelos/quebraPagina";
import type {} from "@/lib/modelos/paragrafoExtensions";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Table as TableIcon,
  Image as ImageIcon,
  Link as LinkIcon,
  Undo2,
  Redo2,
  RemoveFormatting,
  Baseline,
  Highlighter,
  Type,
  SeparatorHorizontal,
  ImagePlus,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACCEPT_IMAGEM,
  larguraInicialNaFolha,
  prepararImagem,
} from "@/lib/modelos/imagem";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { FONTES_DOCUMENTO, TAMANHOS_PT, fontesIndisponiveis } from "@/lib/modelos/fontes";
import {
  ENTRELINHAS,
  ESPACAMENTOS_PT,
  RECUOS_PRIMEIRA_LINHA_CM,
  atributosParagrafo,
} from "@/lib/modelos/paragrafoExtensions";
import { cn } from "@/lib/utils";

interface Props {
  editor: Editor;
}

/** Catálogo único de fontes/tamanhos (src/lib/modelos/fontes.ts). */
const FONTES = FONTES_DOCUMENTO.map((f) => ({ valor: f.valor, nome: f.nome }));
const TAMANHOS = TAMANHOS_PT.map((t) => `${t}pt`);
const CORES = [
  "#111827",
  "#374151",
  "#1d4ed8",
  "#0f766e",
  "#b91c1c",
  "#b45309",
  "#7c3aed",
  "#0891b2",
];
const REALCES = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fecaca", "#e9d5ff", "#fed7aa"];

function Acao({
  titulo,
  atalho,
  ativo,
  onClick,
  children,
  desabilitado,
}: {
  titulo: string;
  atalho?: string;
  ativo?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  desabilitado?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={titulo}
          aria-pressed={ativo}
          disabled={desabilitado}
          onClick={onClick}
          className={cn("h-8 w-8", ativo && "bg-primary/10 text-primary")}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {titulo}
        {atalho ? <span className="ml-2 text-muted-foreground">{atalho}</span> : null}
      </TooltipContent>
    </Tooltip>
  );
}

export default function EditorToolbar({ editor }: Props) {
  const estiloAtual = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  const fonteAtual =
    FONTES.find((f) => editor.getAttributes("textStyle").fontFamily === f.valor)?.valor ?? "";
  const tamanhoAtual = (editor.getAttributes("textStyle").fontSize as string) ?? "";
  const paragrafo = atributosParagrafo(editor.state);
  /** Fonte pedida no conteúdo que o navegador não tem: tela e PDF divergiriam. */
  const faltando = fontesIndisponiveis(editor.getHTML());

  const entradaArquivo = useRef<HTMLInputElement | null>(null);

  const enviarImagem = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    try {
      const preparada = await prepararImagem(arquivo);
      editor
        .chain()
        .focus()
        .setImage({ src: preparada.src, alt: arquivo.name } as { src: string; alt: string })
        .updateAttributes("image", {
          largura: larguraInicialNaFolha(preparada.largura),
          alinhamento: "center",
        })
        .run();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível inserir a imagem.");
    }
  };

  const imagemSelecionada = editor.isActive("image");

  const alinharImagem = (alinhamento: "left" | "center" | "right") =>
    editor.chain().focus().updateAttributes("image", { alinhamento }).run();

  const inserirLink = () => {
    const anterior = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Endereço do link", anterior ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div className="flex flex-wrap items-center gap-1 border-b bg-card/60 px-3 py-2">
      <Select
        value={estiloAtual}
        onValueChange={(v) => {
          if (v === "p") editor.chain().focus().setParagraph().run();
          else
            editor
              .chain()
              .focus()
              .setHeading({ level: Number(v.replace("h", "")) as 1 | 2 | 3 })
              .run();
        }}
      >
        <SelectTrigger className="h-8 w-[124px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="p">Normal</SelectItem>
          <SelectItem value="h1">Título 1</SelectItem>
          <SelectItem value="h2">Título 2</SelectItem>
          <SelectItem value="h3">Título 3</SelectItem>
        </SelectContent>
      </Select>

      <Select
        value={fonteAtual}
        onValueChange={(v) => editor.chain().focus().setFontFamily(v).run()}
      >
        <SelectTrigger className="h-8 w-[148px] text-xs" aria-label="Família da fonte">
          <SelectValue placeholder="Fonte" />
        </SelectTrigger>
        <SelectContent>
          {FONTES.map((f) => (
            <SelectItem key={f.valor} value={f.valor}>
              {f.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={tamanhoAtual}
        onValueChange={(v) => editor.chain().focus().setFontSize(v).run()}
      >
        <SelectTrigger className="h-8 w-[76px] text-xs" aria-label="Tamanho da fonte">
          <SelectValue placeholder="12pt" />
        </SelectTrigger>
        <SelectContent>
          {TAMANHOS.map((t) => (
            <SelectItem key={t} value={t}>
              {t}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Tooltip>
        <TooltipTrigger asChild>
          <Input
            aria-label="Tamanho livre em pt"
            className="h-8 w-[64px] text-xs"
            placeholder="pt"
            defaultValue=""
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              const pt = Number.parseFloat(e.currentTarget.value.replace(",", "."));
              if (Number.isFinite(pt) && pt > 0 && pt <= 200) {
                editor.chain().focus().setFontSize(`${pt}pt`).run();
              }
            }}
          />
        </TooltipTrigger>
        <TooltipContent side="bottom">Tamanho livre (digite e pressione Enter)</TooltipContent>
      </Tooltip>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Acao
        titulo="Negrito"
        atalho="Ctrl+B"
        ativo={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold size={15} />
      </Acao>
      <Acao
        titulo="Itálico"
        atalho="Ctrl+I"
        ativo={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic size={15} />
      </Acao>
      <Acao
        titulo="Sublinhado"
        atalho="Ctrl+U"
        ativo={editor.isActive("underline")}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <UnderlineIcon size={15} />
      </Acao>
      <Acao
        titulo="Tachado"
        atalho="Ctrl+Shift+S"
        ativo={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough size={15} />
      </Acao>

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                aria-label="Cor do texto"
              >
                <Baseline size={15} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">Cor do texto</TooltipContent>
        </Tooltip>
        <DropdownMenuContent className="w-40">
          <div className="grid grid-cols-4 gap-1.5 p-2">
            {CORES.map((cor) => (
              <button
                key={cor}
                type="button"
                aria-label={`Cor ${cor}`}
                className="h-6 w-6 rounded-md border"
                style={{ background: cor }}
                onClick={() => editor.chain().focus().setColor(cor).run()}
              />
            ))}
          </div>
          <DropdownMenuItem onClick={() => editor.chain().focus().unsetColor().run()}>
            Remover cor
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className={cn("h-8 w-8", editor.isActive("highlight") && "bg-primary/10 text-primary")}
                aria-label="Realce"
              >
                <Highlighter size={15} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">Realce</TooltipContent>
        </Tooltip>
        <DropdownMenuContent className="w-40">
          <div className="grid grid-cols-3 gap-1.5 p-2">
            {REALCES.map((cor) => (
              <button
                key={cor}
                type="button"
                aria-label={`Realce ${cor}`}
                className="h-6 w-6 rounded-md border"
                style={{ background: cor }}
                onClick={() => editor.chain().focus().toggleHighlight({ color: cor }).run()}
              />
            ))}
          </div>
          <DropdownMenuItem onClick={() => editor.chain().focus().unsetHighlight().run()}>
            Remover realce
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Acao
        titulo="Alinhar à esquerda"
        atalho="Ctrl+Shift+L"
        ativo={editor.isActive({ textAlign: "left" })}
        onClick={() => editor.chain().focus().setTextAlign("left").run()}
      >
        <AlignLeft size={15} />
      </Acao>
      <Acao
        titulo="Centralizar"
        atalho="Ctrl+Shift+E"
        ativo={editor.isActive({ textAlign: "center" })}
        onClick={() => editor.chain().focus().setTextAlign("center").run()}
      >
        <AlignCenter size={15} />
      </Acao>
      <Acao
        titulo="Alinhar à direita"
        atalho="Ctrl+Shift+R"
        ativo={editor.isActive({ textAlign: "right" })}
        onClick={() => editor.chain().focus().setTextAlign("right").run()}
      >
        <AlignRight size={15} />
      </Acao>
      <Acao
        titulo="Justificar"
        atalho="Ctrl+Shift+J"
        ativo={editor.isActive({ textAlign: "justify" })}
        onClick={() => editor.chain().focus().setTextAlign("justify").run()}
      >
        <AlignJustify size={15} />
      </Acao>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Acao
        titulo="Lista numerada"
        atalho="Ctrl+Shift+7"
        ativo={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered size={15} />
      </Acao>
      <Acao
        titulo="Lista com marcadores"
        atalho="Ctrl+Shift+8"
        ativo={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={15} />
      </Acao>
      <Acao
        titulo="Aumentar recuo"
        atalho="Tab"
        onClick={() => {
          if (editor.isActive("listItem")) editor.chain().focus().sinkListItem("listItem").run();
          else editor.chain().focus().aumentarRecuo().run();
        }}
      >
        <IndentIncrease size={15} />
      </Acao>
      <Acao
        titulo="Diminuir recuo"
        atalho="Shift+Tab"
        onClick={() => {
          if (editor.isActive("listItem")) editor.chain().focus().liftListItem("listItem").run();
          else editor.chain().focus().diminuirRecuo().run();
        }}
      >
        <IndentDecrease size={15} />
      </Acao>

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-8 gap-1 px-2 text-xs"
                aria-label="Parágrafo: entrelinha, espaços e recuo da primeira linha"
              >
                <Type size={15} /> Parágrafo
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            Entrelinha, espaço antes/depois e recuo da primeira linha
          </TooltipContent>
        </Tooltip>
        <DropdownMenuContent className="w-64">
          <DropdownMenuLabel className="text-xs">Entrelinha</DropdownMenuLabel>
          {ENTRELINHAS.map((e) => (
            <DropdownMenuItem
              key={e}
              className={cn("text-xs", paragrafo.lineHeight === e && "font-semibold text-primary")}
              onClick={() => editor.chain().focus().setLineHeight(e).run()}
            >
              {e.replace(".", ",")}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            className="text-xs"
            onClick={() => editor.chain().focus().unsetLineHeight().run()}
          >
            Padrão do escritório
          </DropdownMenuItem>

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs">Recuo da 1ª linha</DropdownMenuLabel>
          {RECUOS_PRIMEIRA_LINHA_CM.map((cm) => (
            <DropdownMenuItem
              key={cm}
              className={cn(
                "text-xs",
                paragrafo.recuoPrimeiraLinha === cm && "font-semibold text-primary"
              )}
              onClick={() => editor.chain().focus().setRecuoPrimeiraLinha(cm).run()}
            >
              {cm === 0 ? "Sem recuo" : `${String(cm).replace(".", ",")} cm`}
            </DropdownMenuItem>
          ))}

          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs">Espaço antes (pt)</DropdownMenuLabel>
          <div className="flex flex-wrap gap-1 px-2 pb-1">
            {ESPACAMENTOS_PT.map((pt) => (
              <Button
                key={`antes-${pt}`}
                type="button"
                size="sm"
                variant={paragrafo.espacoAntes === pt ? "secondary" : "ghost"}
                className="h-6 px-2 text-xs"
                onClick={() => editor.chain().focus().setEspacoAntes(pt).run()}
              >
                {pt}
              </Button>
            ))}
          </div>
          <DropdownMenuLabel className="text-xs">Espaço depois (pt)</DropdownMenuLabel>
          <div className="flex flex-wrap gap-1 px-2 pb-2">
            {ESPACAMENTOS_PT.map((pt) => (
              <Button
                key={`depois-${pt}`}
                type="button"
                size="sm"
                variant={paragrafo.espacoDepois === pt ? "secondary" : "ghost"}
                className="h-6 px-2 text-xs"
                onClick={() => editor.chain().focus().setEspacoDepois(pt).run()}
              >
                {pt}
              </Button>
            ))}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                aria-label="Tabela"
              >
                <TableIcon size={15} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">Tabela</TooltipContent>
        </Tooltip>
        <DropdownMenuContent>
          <DropdownMenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                .run()
            }
          >
            Inserir tabela 3×3
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().addRowAfter().run()}>
            Adicionar linha
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().addColumnAfter().run()}>
            Adicionar coluna
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().deleteRow().run()}>
            Excluir linha
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().deleteColumn().run()}>
            Excluir coluna
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => editor.chain().focus().mergeCells().run()}>
            Mesclar células
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().splitCell().run()}>
            Dividir célula
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => editor.chain().focus().toggleHeaderRow().run()}>
            Alternar linha de cabeçalho
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => editor.chain().focus().deleteTable().run()}>
            Excluir tabela
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={entradaArquivo}
        type="file"
        accept={ACCEPT_IMAGEM}
        className="hidden"
        onChange={(e) => {
          void enviarImagem(e.target.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <Acao titulo="Inserir imagem do computador" onClick={() => entradaArquivo.current?.click()}>
        <ImagePlus size={15} />
      </Acao>
      {imagemSelecionada && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs">
              <ImageIcon size={14} /> Imagem
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuItem onClick={() => alinharImagem("left")}>
              Alinhar à esquerda
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => alinharImagem("center")}>Centralizar</DropdownMenuItem>
            <DropdownMenuItem onClick={() => alinharImagem("right")}>
              Alinhar à direita
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                editor.chain().focus().updateAttributes("image", { largura: 620 }).run()
              }
            >
              Largura máxima da folha
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => editor.chain().focus().deleteSelection().run()}
              className="text-destructive"
            >
              Remover imagem
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Acao
        titulo="Quebra de página"
        onClick={() => editor.chain().focus().inserirQuebraPagina().run()}
      >
        <SeparatorHorizontal size={15} />
      </Acao>
      <Acao
        titulo="Link"
        atalho="Ctrl+K"
        ativo={editor.isActive("link")}
        onClick={inserirLink}
      >
        <LinkIcon size={15} />
      </Acao>

      <Separator orientation="vertical" className="mx-1 h-6" />

      <Acao
        titulo="Desfazer"
        atalho="Ctrl+Z"
        desabilitado={!editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 size={15} />
      </Acao>
      <Acao
        titulo="Refazer"
        atalho="Ctrl+Shift+Z"
        desabilitado={!editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 size={15} />
      </Acao>
      <Acao
        titulo="Limpar formatação"
        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
      >
        <RemoveFormatting size={15} />
      </Acao>

      {faltando.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="ml-auto cursor-help rounded-md bg-amber-100 px-2 py-1 text-[11px] font-medium text-amber-900">
              Fonte sem equivalente: {faltando.join(", ")}
            </span>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            O navegador não tem essa fonte nem substituta metricamente compatível; o PDF pode sair
            com outro desenho. Prefira uma fonte da lista.
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
