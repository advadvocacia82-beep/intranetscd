import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut, FileWarning, Maximize2,
} from "lucide-react";
import { abrirPreview, type DocumentoPreview } from "@/lib/rotadoc-ops";

export interface ContextoOverlay {
  /** índice 0-based da página exibida */
  indice: number;
  /** tamanho renderizado, em px, da página exibida */
  largura: number;
  altura: number;
}

interface Props {
  arquivo: File | Blob | null;
  senha?: string;
  /** esconde a coluna de miniaturas (usado em comparações lado a lado) */
  compacto?: boolean;
  /** altura da área do visualizador */
  altura?: string;
  /** muda para forçar releitura do arquivo (ex.: reprocessamento) */
  versao?: number | string;
  /** conteúdo posicionado sobre a página (marca d'água, assinatura, etc.) */
  overlay?: (ctx: ContextoOverlay) => React.ReactNode;
  /** clique na página devolve a posição relativa 0..1 do topo-esquerda */
  onClicarPagina?: (rel: { x: number; y: number }, indice: number) => void;
  /** ordem/seleção externa das miniaturas */
  paginaAtual?: number;
  onPaginaChange?: (indice: number) => void;
  /** renderiza um rótulo/ação extra em cada miniatura */
  rodapeMiniatura?: (indice: number) => React.ReactNode;
  titulo?: string;
  /** rotação apenas visual (graus) aplicada à página exibida — usada pelo "girar" */
  rotacaoVisual?: (indice: number) => number;
}

const ESCALAS = [0.5, 0.65, 0.8, 1, 1.25, 1.5, 2, 2.5];

/**
 * Visualizador de PDF/imagem reutilizado por todas as ferramentas:
 * miniaturas, página em tamanho grande, zoom, navegação e total de páginas.
 * Renderiza sob demanda (nunca duplica o documento inteiro na memória).
 */
export function PdfPreview({
  arquivo, senha, compacto, altura = "h-[520px]", versao, overlay,
  onClicarPagina, paginaAtual, onPaginaChange, rodapeMiniatura, titulo, rotacaoVisual,
}: Props) {
  const [doc, setDoc] = useState<DocumentoPreview | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [interna, setInterna] = useState(0);
  const [imagem, setImagem] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<(string | null)[]>([]);
  const [zoomIdx, setZoomIdx] = useState(3);
  const [dim, setDim] = useState({ largura: 0, altura: 0 });
  const paginaRef = useRef<HTMLDivElement>(null);

  const indice = paginaAtual ?? interna;
  const irPara = useCallback(
    (i: number) => { onPaginaChange ? onPaginaChange(i) : setInterna(i); },
    [onPaginaChange],
  );

  // Abre o documento
  useEffect(() => {
    let ativo = true;
    let atual: DocumentoPreview | null = null;
    setErro(null);
    setImagem(null);
    setThumbs([]);
    setDoc(null);
    if (!arquivo) return;
    setCarregando(true);
    abrirPreview(arquivo, senha)
      .then((d) => {
        if (!ativo) { void d.destroy(); return; }
        atual = d;
        setDoc(d);
        setThumbs(new Array(d.numPages).fill(null));
      })
      .catch((e) => { if (ativo) setErro((e as { message?: string })?.message || "Não foi possível abrir a prévia"); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; void atual?.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arquivo, senha, versao]);

  // Garante índice válido
  useEffect(() => {
    if (doc && indice > doc.numPages - 1) irPara(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, indice]);

  // Página grande
  useEffect(() => {
    if (!doc) return;
    let ativo = true;
    const escala = ESCALAS[zoomIdx];
    setCarregando(true);
    doc
      .renderPagina(indice, escala * 1.35)
      .then((url) => { if (ativo) setImagem(url); })
      .catch(() => { if (ativo) setErro("Não foi possível renderizar esta página"); })
      .finally(() => { if (ativo) setCarregando(false); });
    return () => { ativo = false; };
  }, [doc, indice, zoomIdx]);

  // Miniaturas (sequenciais, sem travar a aba)
  useEffect(() => {
    if (!doc || compacto) return;
    let ativo = true;
    (async () => {
      for (let i = 0; i < doc.numPages; i++) {
        if (!ativo) return;
        try {
          const url = await doc.renderPagina(i, 0.22);
          if (!ativo) return;
          setThumbs((prev) => { const n = [...prev]; n[i] = url; return n; });
        } catch { /* ignora miniatura com falha */ }
        await new Promise((r) => window.setTimeout(r, 0));
      }
    })();
    return () => { ativo = false; };
  }, [doc, compacto]);

  const medir = useCallback(() => {
    const img = paginaRef.current?.querySelector("img");
    if (img) setDim({ largura: img.clientWidth, altura: img.clientHeight });
  }, []);

  useEffect(() => { medir(); }, [imagem, medir]);
  useEffect(() => {
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir]);

  const conteudoOverlay = useMemo(
    () => (overlay && dim.largura > 0 ? overlay({ indice, ...dim }) : null),
    [overlay, dim, indice],
  );

  if (!arquivo) return null;

  if (erro) {
    return (
      <div className={`rounded-2xl border bg-muted/20 flex flex-col items-center justify-center gap-2 p-6 text-center ${altura}`}>
        <FileWarning className="h-7 w-7 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{erro}</p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border bg-card/60 overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          {titulo && <span className="text-xs font-medium truncate">{titulo}</span>}
          <Badge variant="secondary" className="shrink-0 font-normal">
            {doc ? `${indice + 1} de ${doc.numPages} página${doc.numPages > 1 ? "s" : ""}` : "abrindo…"}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={indice <= 0} onClick={() => irPara(indice - 1)} title="Página anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={!doc || indice >= doc.numPages - 1} onClick={() => irPara(indice + 1)} title="Próxima página">
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="mx-1 h-4 w-px bg-border" />
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={zoomIdx <= 0} onClick={() => setZoomIdx((z) => z - 1)} title="Reduzir zoom">
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="text-[11px] tabular-nums text-muted-foreground w-10 text-center">
            {Math.round(ESCALAS[zoomIdx] * 100)}%
          </span>
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={zoomIdx >= ESCALAS.length - 1} onClick={() => setZoomIdx((z) => z + 1)} title="Aumentar zoom">
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setZoomIdx(3)} title="Zoom padrão">
            <Maximize2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className={`flex ${altura}`}>
        {!compacto && (
          <div className="w-[124px] shrink-0 border-r bg-muted/20 overflow-y-auto p-2 space-y-2">
            {thumbs.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => irPara(i)}
                className={`block w-full rounded-lg border-2 p-1 transition-colors ${
                  i === indice ? "border-primary bg-primary/5" : "border-transparent hover:border-primary/30"
                }`}
              >
                {src ? (
                  <img src={src} alt={`Página ${i + 1}`} className="w-full rounded shadow-sm" />
                ) : (
                  <div className="aspect-[1/1.41] w-full rounded bg-muted animate-pulse" />
                )}
                <div className="mt-1 text-[10px] text-muted-foreground text-center">{rodapeMiniatura?.(i) ?? `pág. ${i + 1}`}</div>
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 min-w-0 overflow-auto bg-muted/40 p-4">
          <div className="mx-auto w-fit" style={{ transform: `rotate(${rotacaoVisual?.(indice) ?? 0}deg)`, transition: "transform 150ms ease" }}>
            <div
              ref={paginaRef}
              className={`relative shadow-lg bg-white ${onClicarPagina ? "cursor-crosshair" : ""}`}
              onClick={(e) => {
                if (!onClicarPagina) return;
                const r = e.currentTarget.getBoundingClientRect();
                onClicarPagina(
                  { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height },
                  indice,
                );
              }}
            >
              {imagem ? (
                <img src={imagem} alt={`Página ${indice + 1}`} className="block max-w-full" onLoad={medir} />
              ) : (
                <div className="flex h-[420px] w-[300px] items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              )}
              {conteudoOverlay}
              {carregando && imagem && (
                <div className="absolute right-2 top-2 rounded-full bg-background/85 p-1.5 shadow">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
