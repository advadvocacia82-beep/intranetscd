import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { saveAs } from "file-saver";
import { Link } from "react-router-dom";
import {
  PencilRuler, Upload, ArrowLeft, Undo2, Redo2, ZoomIn, ZoomOut, Type, Image as ImageIcon,
  Square, Circle, Minus, Eraser, PenLine, Droplets, Hash, RotateCw, Copy, Trash2, FilePlus2,
  Save, Loader2, Download, Eye, AlignLeft, AlignCenter, AlignRight, Bold, Italic, X, GripVertical,
} from "lucide-react";
import { ResultadoPreviewDialog, type PreviewAlvo } from "@/components/rotadoc/ResultadoPreviewDialog";
import { abrirPreview, formatarBytes, validarArquivo, type DocumentoPreview, type ResultFile } from "@/lib/rotadoc-ops";
import {
  adicionarPaginaBranca, carregarAtivoImagem, duplicarPagina, estadoInicial, excluirPagina,
  gerarPdfEditado, girarPagina, moverPagina, novoId,
  type AtivoImagem, type ElementoEditor, type EstadoEditor, type TipoElemento,
} from "@/lib/rotadoc-editor";

const ZOOMS = [0.5, 0.65, 0.8, 1, 1.25, 1.5, 2];
const A4_PT = { largura: 595.28, altura: 841.89 };

interface Dimensoes { largura: number; altura: number }

export default function EditarPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<DocumentoPreview | null>(null);
  const [estado, setEstado] = useState<EstadoEditor>({ paginas: [], elementos: [], numeracao: { ativa: false, tamanho: 10, x: 0.5, y: 0.955, comTotal: true } });
  const [historico, setHistorico] = useState<EstadoEditor[]>([]);
  const [futuro, setFuturo] = useState<EstadoEditor[]>([]);
  const [ativos, setAtivos] = useState<Record<string, AtivoImagem>>({});
  const [paginaAtiva, setPaginaAtiva] = useState(0);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [zoomIdx, setZoomIdx] = useState(3);
  const [imagens, setImagens] = useState<Record<number, string>>({});
  const [miniaturas, setMiniaturas] = useState<Record<number, string>>({});
  const [dimsPt, setDimsPt] = useState<Record<number, Dimensoes>>({});
  const [dragPagina, setDragPagina] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [pct, setPct] = useState(0);
  const [etapa, setEtapa] = useState("");
  const [resultado, setResultado] = useState<ResultFile | null>(null);
  const [previa, setPrevia] = useState<PreviewAlvo | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const assInputRef = useRef<HTMLInputElement>(null);
  const paginaRef = useRef<HTMLDivElement>(null);
  const [caixa, setCaixa] = useState<Dimensoes>({ largura: 0, altura: 0 });

  const pagina = estado.paginas[paginaAtiva];
  const zoom = ZOOMS[zoomIdx];

  const aplicar = useCallback((mut: (e: EstadoEditor) => EstadoEditor) => {
    setEstado((atual) => {
      const proximo = mut(atual);
      if (proximo === atual) return atual;
      setHistorico((h) => [...h.slice(-49), atual]);
      setFuturo([]);
      setResultado(null);
      return proximo;
    });
  }, []);

  const desfazer = () => {
    setHistorico((h) => {
      if (!h.length) return h;
      const anterior = h[h.length - 1];
      setFuturo((f) => [estado, ...f]);
      setEstado(anterior);
      setResultado(null);
      return h.slice(0, -1);
    });
  };
  const refazer = () => {
    setFuturo((f) => {
      if (!f.length) return f;
      setHistorico((h) => [...h, estado]);
      setEstado(f[0]);
      setResultado(null);
      return f.slice(1);
    });
  };

  /* ------------------------------ abrir arquivo ---------------------------- */
  const abrir = async (arquivo: File) => {
    const erro = validarArquivo(arquivo, "application/pdf,.pdf");
    if (erro) { toast.error(erro); return; }
    try {
      const d = await abrirPreview(arquivo);
      setFile(arquivo);
      setDoc(d);
      setEstado(estadoInicial(d.numPages));
      setHistorico([]); setFuturo([]);
      setImagens({}); setMiniaturas({}); setDimsPt({});
      setPaginaAtiva(0); setSelecionado(null); setResultado(null);
      toast.success(`${arquivo.name} aberto — ${d.numPages} página(s).`);
    } catch (e) {
      toast.error((e as { message?: string })?.message || "Não foi possível abrir este PDF");
    }
  };

  useEffect(() => () => { void doc?.destroy(); }, [doc]);

  // Renderiza sob demanda a página exibida + miniaturas
  useEffect(() => {
    if (!doc || !pagina || pagina.origem === null) return;
    const origem = pagina.origem;
    if (imagens[origem]) return;
    let ativo = true;
    doc.renderPagina(origem, 1.4)
      .then((url) => { if (ativo) setImagens((p) => ({ ...p, [origem]: url })); })
      .catch(() => undefined);
    doc.tamanhoPagina(origem)
      .then((t) => { if (ativo) setDimsPt((p) => ({ ...p, [origem]: { largura: t.largura, altura: t.altura } })); })
      .catch(() => undefined);
    return () => { ativo = false; };
  }, [doc, pagina, imagens]);

  useEffect(() => {
    if (!doc) return;
    let ativo = true;
    (async () => {
      for (const p of estado.paginas) {
        if (!ativo) return;
        if (p.origem === null || miniaturas[p.origem]) continue;
        try {
          const url = await doc.renderPagina(p.origem, 0.2);
          if (!ativo) return;
          setMiniaturas((prev) => ({ ...prev, [p.origem as number]: url }));
        } catch { /* ignora */ }
        await new Promise((r) => window.setTimeout(r, 0));
      }
    })();
    return () => { ativo = false; };
  }, [doc, estado.paginas, miniaturas]);

  const medir = useCallback(() => {
    const el = paginaRef.current;
    if (el) setCaixa({ largura: el.clientWidth, altura: el.clientHeight });
  }, []);
  useEffect(() => { medir(); }, [medir, zoomIdx, paginaAtiva, imagens]);
  useEffect(() => {
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [medir]);

  const dimPagina = useMemo<Dimensoes>(() => {
    if (!pagina || pagina.origem === null) return A4_PT;
    const base = dimsPt[pagina.origem] ?? A4_PT;
    return pagina.rotacao % 180 === 0 ? base : { largura: base.altura, altura: base.largura };
  }, [pagina, dimsPt]);

  const escalaPtParaPx = caixa.largura > 0 ? caixa.largura / dimPagina.largura : 1;

  /* -------------------------------- elementos ------------------------------ */
  const elementosPagina = pagina ? estado.elementos.filter((e) => e.paginaId === pagina.id) : [];
  const elSelecionado = estado.elementos.find((e) => e.id === selecionado) ?? null;

  const inserir = (parcial: Partial<ElementoEditor> & { tipo: TipoElemento }) => {
    if (!pagina) { toast.error("Abra um PDF primeiro"); return; }
    const el: ElementoEditor = {
      id: novoId(),
      paginaId: pagina.id,
      x: 0.2, y: 0.2, largura: 0.3, altura: 0.08,
      cor: "#111827",
      opacidade: 1,
      fonte: 12,
      alinhamento: "esquerda",
      ...parcial,
    };
    aplicar((e) => ({ ...e, elementos: [...e.elementos, el] }));
    setSelecionado(el.id);
  };

  const atualizarEl = (id: string, patch: Partial<ElementoEditor>) =>
    aplicar((e) => ({ ...e, elementos: e.elementos.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const removerEl = (id: string) => {
    aplicar((e) => ({ ...e, elementos: e.elementos.filter((x) => x.id !== id) }));
    setSelecionado(null);
  };

  const inserirImagem = async (arquivo: File, tipo: "imagem" | "assinatura") => {
    try {
      const ativo = await carregarAtivoImagem(arquivo);
      setAtivos((p) => ({ ...p, [ativo.id]: ativo }));
      const proporcao = ativo.altura / ativo.largura;
      const largura = tipo === "assinatura" ? 0.28 : 0.4;
      inserir({
        tipo,
        ativoId: ativo.id,
        largura,
        altura: largura * proporcao * (dimPagina.largura / dimPagina.altura),
        x: 0.3,
        y: tipo === "assinatura" ? 0.75 : 0.25,
      });
    } catch (e) {
      toast.error((e as { message?: string })?.message || "Imagem inválida");
    }
  };

  const urlAtivo = (id?: string) => {
    if (!id || !ativos[id]) return null;
    const a = ativos[id];
    const blob = new Blob([a.bytes as unknown as BlobPart], { type: a.png ? "image/png" : "image/jpeg" });
    return URL.createObjectURL(blob);
  };
  const urlsAtivos = useMemo(() => {
    const mapa: Record<string, string> = {};
    Object.keys(ativos).forEach((id) => { const u = urlAtivo(id); if (u) mapa[id] = u; });
    return mapa;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativos]);
  useEffect(() => () => { Object.values(urlsAtivos).forEach((u) => URL.revokeObjectURL(u)); }, [urlsAtivos]);

  /* --------------------------- arraste / resize ---------------------------- */
  const iniciarArraste = (e: React.PointerEvent, el: ElementoEditor, modo: "mover" | "redimensionar") => {
    e.preventDefault();
    e.stopPropagation();
    setSelecionado(el.id);
    const box = paginaRef.current?.getBoundingClientRect();
    if (!box) return;
    const inicio = { cx: e.clientX, cy: e.clientY, x: el.x, y: el.y, w: el.largura, h: el.altura };
    let ultimo: Partial<ElementoEditor> = {};
    const mover = (ev: PointerEvent) => {
      const dx = (ev.clientX - inicio.cx) / box.width;
      const dy = (ev.clientY - inicio.cy) / box.height;
      ultimo = modo === "mover"
        ? { x: Math.min(0.99, Math.max(0, inicio.x + dx)), y: Math.min(0.99, Math.max(0, inicio.y + dy)) }
        : { largura: Math.min(1, Math.max(0.02, inicio.w + dx)), altura: Math.min(1, Math.max(0.01, inicio.h + dy)) };
      setEstado((atual) => ({ ...atual, elementos: atual.elementos.map((x) => (x.id === el.id ? { ...x, ...ultimo } : x)) }));
    };
    const soltar = () => {
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      if (Object.keys(ultimo).length) {
        setHistorico((h) => [...h.slice(-49), { ...estado }]);
        setFuturo([]);
        setResultado(null);
      }
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
  };

  /* --------------------------------- salvar -------------------------------- */
  const salvar = async () => {
    if (!file) return;
    setSalvando(true);
    setPct(1);
    setResultado(null);
    try {
      const out = await gerarPdfEditado(file, {
        nomeOriginal: file.name,
        estado,
        ativos,
        onProgress: (p, l) => { setPct(p); setEtapa(l ?? ""); },
      });
      if (!out.blob.size) throw new Error("O PDF final não foi gerado");
      setResultado(out);
      toast.success("PDF salvo — confira a prévia antes de baixar.");
    } catch (e) {
      console.error("[EditarPDF]", e);
      toast.error((e as { message?: string })?.message || "Não foi possível gerar o PDF");
    } finally {
      setSalvando(false);
      setEtapa("");
    }
  };

  /* ------------------------------- tela vazia ------------------------------ */
  if (!file || !doc) {
    return (
      <ModulePage title="Editar PDF" description="Edite páginas e conteúdo do PDF em um único ambiente." icon={PencilRuler}>
        <div className="space-y-4 max-w-2xl">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/documentos/rotadoc/ferramentas"><ArrowLeft className="h-4 w-4 mr-1.5" /> Ferramentas</Link>
          </Button>
          <div
            onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) void abrir(f); }}
            className={`rounded-2xl border-2 border-dashed p-12 text-center transition-colors ${dragging ? "border-primary bg-primary/5" : "border-border bg-muted/20 hover:border-primary/50"}`}
          >
            <div className="mx-auto mb-3 w-fit rounded-2xl bg-background p-3 shadow-sm">
              <Upload className="h-6 w-6 text-primary" />
            </div>
            <p className="font-medium">Arraste o PDF aqui para editar</p>
            <p className="text-xs text-muted-foreground mb-4">O arquivo é processado no seu computador</p>
            <Button variant="outline" onClick={() => inputRef.current?.click()}>Selecionar PDF</Button>
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void abrir(f); }} />
          </div>
          <Card className="rounded-2xl">
            <CardContent className="p-4 text-sm text-muted-foreground space-y-1.5">
              <p className="font-medium text-foreground">O que dá para fazer aqui</p>
              <p>Selecionar, excluir, duplicar, girar, reordenar (arrastando) e adicionar páginas; inserir texto,
                imagens, assinatura, formas, marca d'água e numeração; mover e redimensionar tudo com o mouse.</p>
              <p>
                O texto que já existe dentro do PDF não é reescrito diretamente — para corrigir um trecho use
                <strong className="text-foreground"> Cobrir/redigir</strong>, que tapa a área original, e insira um
                texto novo por cima. O restante da página fica intacto.
              </p>
            </CardContent>
          </Card>
        </div>
      </ModulePage>
    );
  }

  /* --------------------------------- editor -------------------------------- */
  const imagemPagina = pagina?.origem !== null && pagina ? imagens[pagina.origem] : null;

  return (
    <ModulePage title="Editar PDF" description="Edite páginas e conteúdo do PDF em um único ambiente." icon={PencilRuler}>
      <div className="space-y-3">
        {/* barra superior */}
        <Card className="rounded-2xl">
          <CardContent className="p-2 flex flex-wrap items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => { void doc.destroy(); setFile(null); setDoc(null); }}>
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Trocar arquivo
            </Button>
            <span className="mx-1 h-6 w-px bg-border" />
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Desfazer" disabled={!historico.length} onClick={desfazer}><Undo2 className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Refazer" disabled={!futuro.length} onClick={refazer}><Redo2 className="h-4 w-4" /></Button>
            <span className="mx-1 h-6 w-px bg-border" />
            <Button size="sm" variant="ghost" title="Inserir texto" onClick={() => inserir({ tipo: "texto", texto: "Novo texto", fonte: 12 })}><Type className="h-4 w-4 mr-1.5" /> Texto</Button>
            <Button size="sm" variant="ghost" title="Cobrir/redigir área" onClick={() => inserir({ tipo: "redacao", fundo: "#ffffff", altura: 0.04 })}><Eraser className="h-4 w-4 mr-1.5" /> Cobrir</Button>
            <Button size="sm" variant="ghost" title="Inserir imagem" onClick={() => imgInputRef.current?.click()}><ImageIcon className="h-4 w-4 mr-1.5" /> Imagem</Button>
            <Button size="sm" variant="ghost" title="Inserir assinatura" onClick={() => assInputRef.current?.click()}><PenLine className="h-4 w-4 mr-1.5" /> Assinatura</Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Retângulo" onClick={() => inserir({ tipo: "retangulo", largura: 0.25, altura: 0.1 })}><Square className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Elipse" onClick={() => inserir({ tipo: "elipse", largura: 0.2, altura: 0.12 })}><Circle className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Linha" onClick={() => inserir({ tipo: "linha", largura: 0.3, altura: 0.001 })}><Minus className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" title="Marca d'água na página" onClick={() => inserir({ tipo: "texto", texto: "CÓPIA", fonte: 48, opacidade: 0.22, rotacao: 45, x: 0.22, y: 0.55, largura: 0.6, altura: 0.12, alinhamento: "centro", cor: "#6b7280" })}>
              <Droplets className="h-4 w-4 mr-1.5" /> Marca d'água
            </Button>
            <Button size="sm" variant={estado.numeracao.ativa ? "secondary" : "ghost"} title="Numerar páginas"
              onClick={() => aplicar((e) => ({ ...e, numeracao: { ...e.numeracao, ativa: !e.numeracao.ativa } }))}>
              <Hash className="h-4 w-4 mr-1.5" /> Numerar
            </Button>
            <span className="mx-1 h-6 w-px bg-border" />
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Reduzir zoom" disabled={zoomIdx <= 0} onClick={() => setZoomIdx((z) => z - 1)}><ZoomOut className="h-4 w-4" /></Button>
            <span className="text-[11px] tabular-nums text-muted-foreground w-10 text-center">{Math.round(zoom * 100)}%</span>
            <Button size="icon" variant="ghost" className="h-8 w-8" title="Aumentar zoom" disabled={zoomIdx >= ZOOMS.length - 1} onClick={() => setZoomIdx((z) => z + 1)}><ZoomIn className="h-4 w-4" /></Button>
            <div className="ml-auto flex items-center gap-2">
              <Badge variant="secondary" className="font-normal">{estado.paginas.length} página(s)</Badge>
              <Button size="sm" disabled={salvando} onClick={salvar}>
                {salvando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Salvar como novo PDF
              </Button>
            </div>
            <input ref={imgInputRef} type="file" accept="image/png,image/jpeg" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void inserirImagem(f, "imagem"); }} />
            <input ref={assInputRef} type="file" accept="image/png,image/jpeg" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void inserirImagem(f, "assinatura"); }} />
          </CardContent>
        </Card>

        {salvando && (
          <Card className="rounded-2xl border-primary/40">
            <CardContent className="p-3 space-y-1.5">
              <Progress value={pct} className="h-2" />
              <p className="text-xs text-muted-foreground">{etapa || `${Math.round(pct)}%`}</p>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-3 lg:grid-cols-[140px_minmax(0,1fr)_280px] items-start">
          {/* miniaturas */}
          <Card className="rounded-2xl">
            <CardContent className="p-2 space-y-2 max-h-[70vh] overflow-y-auto">
              {estado.paginas.map((p, i) => (
                <div
                  key={p.id}
                  draggable
                  onDragStart={() => setDragPagina(i)}
                  onDragOver={(e) => { e.preventDefault(); if (dragPagina !== null && dragPagina !== i) { aplicar((s) => moverPagina(s, dragPagina, i)); setDragPagina(i); setPaginaAtiva(i); } }}
                  onDragEnd={() => setDragPagina(null)}
                  onClick={() => { setPaginaAtiva(i); setSelecionado(null); }}
                  className={`rounded-lg border-2 p-1 cursor-pointer transition-colors ${i === paginaAtiva ? "border-primary bg-primary/5" : "border-transparent hover:border-primary/30"}`}
                >
                  {p.origem === null ? (
                    <div className="aspect-[1/1.41] w-full rounded bg-white border" />
                  ) : miniaturas[p.origem] ? (
                    <img src={miniaturas[p.origem]} alt={`Página ${i + 1}`} className="w-full rounded shadow-sm"
                      style={{ transform: `rotate(${p.rotacao}deg)` }} />
                  ) : (
                    <div className="aspect-[1/1.41] w-full rounded bg-muted animate-pulse" />
                  )}
                  <div className="mt-1 flex items-center justify-between px-0.5">
                    <span className="text-[10px] text-muted-foreground">{i + 1}</span>
                    <GripVertical className="h-3 w-3 text-muted-foreground" />
                  </div>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-1 pt-1">
                <Button size="icon" variant="outline" className="h-8 w-full" title="Girar página" onClick={() => aplicar((s) => girarPagina(s, paginaAtiva, 90))}><RotateCw className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="outline" className="h-8 w-full" title="Duplicar página" onClick={() => aplicar((s) => duplicarPagina(s, paginaAtiva))}><Copy className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="outline" className="h-8 w-full" title="Nova página em branco" onClick={() => aplicar((s) => adicionarPaginaBranca(s, paginaAtiva))}><FilePlus2 className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="outline" className="h-8 w-full text-destructive" title="Excluir página"
                  onClick={() => { if (estado.paginas.length <= 1) { toast.error("O documento precisa de ao menos 1 página"); return; } aplicar((s) => excluirPagina(s, paginaAtiva)); setPaginaAtiva((i) => Math.max(0, i - 1)); }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* página */}
          <div className="rounded-2xl border bg-muted/40 p-4 overflow-auto max-h-[74vh]">
            <div className="mx-auto w-fit">
              <div
                ref={paginaRef}
                onClick={() => setSelecionado(null)}
                className="relative bg-white shadow-lg"
                style={{ width: `${dimPagina.largura * zoom * 1.1}px` }}
              >
                {pagina?.origem === null ? (
                  <div style={{ aspectRatio: `${dimPagina.largura} / ${dimPagina.altura}` }} />
                ) : imagemPagina ? (
                  <img src={imagemPagina} alt={`Página ${paginaAtiva + 1}`} className="block w-full"
                    style={{ transform: `rotate(${pagina?.rotacao ?? 0}deg)` }} onLoad={medir} />
                ) : (
                  <div className="flex h-[420px] items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
                )}

                {elementosPagina.map((el) => {
                  const ativo = el.id === selecionado;
                  const fontePx = (el.fonte ?? 12) * escalaPtParaPx;
                  return (
                    <div
                      key={el.id}
                      onPointerDown={(e) => iniciarArraste(e, el, "mover")}
                      onClick={(e) => { e.stopPropagation(); setSelecionado(el.id); }}
                      className={`absolute cursor-move ${ativo ? "ring-2 ring-primary" : "ring-1 ring-primary/25"}`}
                      style={{
                        left: `${el.x * 100}%`,
                        top: `${el.y * 100}%`,
                        width: `${el.largura * 100}%`,
                        height: `${el.altura * 100}%`,
                        opacity: el.opacidade ?? 1,
                      }}
                    >
                      {el.tipo === "texto" && (
                        <div
                          className="h-full w-full overflow-hidden whitespace-pre-wrap break-words"
                          style={{
                            fontFamily: "Helvetica, Arial, sans-serif",
                            fontSize: `${fontePx}px`,
                            lineHeight: 1.25,
                            fontWeight: el.negrito ? 700 : 400,
                            fontStyle: el.italico ? "italic" : "normal",
                            color: el.cor,
                            textAlign: el.alinhamento === "centro" ? "center" : el.alinhamento === "direita" ? "right" : "left",
                            transform: el.rotacao ? `rotate(-${el.rotacao}deg)` : undefined,
                            transformOrigin: "left bottom",
                          }}
                        >
                          {el.texto}
                        </div>
                      )}
                      {el.tipo === "redacao" && <div className="h-full w-full" style={{ background: el.fundo ?? "#ffffff" }} />}
                      {el.tipo === "retangulo" && <div className="h-full w-full border" style={{ borderColor: el.cor, background: el.fundo ?? "transparent" }} />}
                      {el.tipo === "elipse" && <div className="h-full w-full rounded-[50%] border" style={{ borderColor: el.cor, background: el.fundo ?? "transparent" }} />}
                      {el.tipo === "linha" && <div className="w-full" style={{ height: 1.4, background: el.cor, marginTop: "100%" }} />}
                      {(el.tipo === "imagem" || el.tipo === "assinatura") && el.ativoId && urlsAtivos[el.ativoId] && (
                        <img src={urlsAtivos[el.ativoId]} alt="" className="h-full w-full object-fill" draggable={false} />
                      )}
                      {ativo && (
                        <span
                          onPointerDown={(e) => iniciarArraste(e, el, "redimensionar")}
                          className="absolute -bottom-1.5 -right-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-background bg-primary"
                        />
                      )}
                    </div>
                  );
                })}

                {estado.numeracao.ativa && (
                  <span
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-background/70 px-1 text-muted-foreground"
                    style={{
                      left: `${estado.numeracao.x * 100}%`,
                      top: `${estado.numeracao.y * 100}%`,
                      fontSize: `${estado.numeracao.tamanho * escalaPtParaPx}px`,
                    }}
                  >
                    {paginaAtiva + 1}{estado.numeracao.comTotal ? ` / ${estado.paginas.length}` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* propriedades */}
          <Card className="rounded-2xl">
            <CardContent className="p-3 space-y-3 max-h-[74vh] overflow-y-auto">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Propriedades</p>

              {!elSelecionado && (
                <p className="text-xs text-muted-foreground">
                  Clique em um elemento inserido para editar. Use <strong>Cobrir</strong> para tapar um trecho
                  original e depois <strong>Texto</strong> para escrever por cima.
                </p>
              )}

              {elSelecionado && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="secondary" className="capitalize">{elSelecionado.tipo}</Badge>
                    <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => removerEl(elSelecionado.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {elSelecionado.tipo === "texto" && (
                    <>
                      <div>
                        <Label className="text-xs">Texto</Label>
                        <Textarea rows={4} value={elSelecionado.texto ?? ""} onChange={(e) => atualizarEl(elSelecionado.id, { texto: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs">Tamanho da fonte: {elSelecionado.fonte ?? 12}pt</Label>
                        <Slider value={[elSelecionado.fonte ?? 12]} min={6} max={72} step={1} onValueChange={(v) => atualizarEl(elSelecionado.id, { fonte: v[0] })} />
                      </div>
                      <div className="flex gap-1">
                        <Button size="icon" variant={elSelecionado.negrito ? "secondary" : "outline"} className="h-8 w-8" onClick={() => atualizarEl(elSelecionado.id, { negrito: !elSelecionado.negrito })}><Bold className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant={elSelecionado.italico ? "secondary" : "outline"} className="h-8 w-8" onClick={() => atualizarEl(elSelecionado.id, { italico: !elSelecionado.italico })}><Italic className="h-3.5 w-3.5" /></Button>
                        <span className="mx-1 h-8 w-px bg-border" />
                        <Button size="icon" variant={elSelecionado.alinhamento === "esquerda" ? "secondary" : "outline"} className="h-8 w-8" onClick={() => atualizarEl(elSelecionado.id, { alinhamento: "esquerda" })}><AlignLeft className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant={elSelecionado.alinhamento === "centro" ? "secondary" : "outline"} className="h-8 w-8" onClick={() => atualizarEl(elSelecionado.id, { alinhamento: "centro" })}><AlignCenter className="h-3.5 w-3.5" /></Button>
                        <Button size="icon" variant={elSelecionado.alinhamento === "direita" ? "secondary" : "outline"} className="h-8 w-8" onClick={() => atualizarEl(elSelecionado.id, { alinhamento: "direita" })}><AlignRight className="h-3.5 w-3.5" /></Button>
                      </div>
                      <div>
                        <Label className="text-xs">Rotação: {elSelecionado.rotacao ?? 0}°</Label>
                        <Slider value={[elSelecionado.rotacao ?? 0]} min={0} max={90} step={5} onValueChange={(v) => atualizarEl(elSelecionado.id, { rotacao: v[0] })} />
                      </div>
                    </>
                  )}

                  {["texto", "retangulo", "elipse", "linha"].includes(elSelecionado.tipo) && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Cor</Label>
                        <Input type="color" value={elSelecionado.cor ?? "#111827"} onChange={(e) => atualizarEl(elSelecionado.id, { cor: e.target.value })} className="h-9 p-1" />
                      </div>
                      {elSelecionado.tipo !== "texto" && elSelecionado.tipo !== "linha" && (
                        <div>
                          <Label className="text-xs">Preenchimento</Label>
                          <Input type="color" value={elSelecionado.fundo ?? "#ffffff"} onChange={(e) => atualizarEl(elSelecionado.id, { fundo: e.target.value })} className="h-9 p-1" />
                        </div>
                      )}
                    </div>
                  )}

                  {elSelecionado.tipo === "redacao" && (
                    <div>
                      <Label className="text-xs">Cor da cobertura</Label>
                      <Input type="color" value={elSelecionado.fundo ?? "#ffffff"} onChange={(e) => atualizarEl(elSelecionado.id, { fundo: e.target.value })} className="h-9 p-1" />
                    </div>
                  )}

                  <div>
                    <Label className="text-xs">Opacidade: {Math.round((elSelecionado.opacidade ?? 1) * 100)}%</Label>
                    <Slider value={[(elSelecionado.opacidade ?? 1) * 100]} min={5} max={100} step={5} onValueChange={(v) => atualizarEl(elSelecionado.id, { opacidade: v[0] / 100 })} />
                  </div>
                </div>
              )}

              {estado.numeracao.ativa && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Numeração</p>
                    <div>
                      <Label className="text-xs">Tamanho: {estado.numeracao.tamanho}pt</Label>
                      <Slider value={[estado.numeracao.tamanho]} min={6} max={24} step={1}
                        onValueChange={(v) => aplicar((e) => ({ ...e, numeracao: { ...e.numeracao, tamanho: v[0] } }))} />
                    </div>
                    <div>
                      <Label className="text-xs">Formato</Label>
                      <Select value={estado.numeracao.comTotal ? "total" : "simples"}
                        onValueChange={(v) => aplicar((e) => ({ ...e, numeracao: { ...e.numeracao, comTotal: v === "total" } }))}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="total">3 / 12</SelectItem>
                          <SelectItem value="simples">3</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label className="text-xs">Horizontal: {Math.round(estado.numeracao.x * 100)}%</Label>
                        <Slider value={[estado.numeracao.x * 100]} min={5} max={95} step={1}
                          onValueChange={(v) => aplicar((e) => ({ ...e, numeracao: { ...e.numeracao, x: v[0] / 100 } }))} />
                      </div>
                      <div>
                        <Label className="text-xs">Vertical: {Math.round(estado.numeracao.y * 100)}%</Label>
                        <Slider value={[estado.numeracao.y * 100]} min={2} max={98} step={1}
                          onValueChange={(v) => aplicar((e) => ({ ...e, numeracao: { ...e.numeracao, y: v[0] / 100 } }))} />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {resultado && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">PDF gerado</p>
                    <p className="text-xs text-muted-foreground truncate">{resultado.name} · {formatarBytes(resultado.blob.size)}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" className="flex-1" onClick={() => setPrevia({ name: resultado.name, blob: resultado.blob })}>
                        <Eye className="h-4 w-4 mr-1.5" /> Conferir
                      </Button>
                      <Button size="sm" className="flex-1" onClick={() => saveAs(resultado.blob, resultado.name)}>
                        <Download className="h-4 w-4 mr-1.5" /> Baixar
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ResultadoPreviewDialog alvo={previa} onClose={() => setPrevia(null)} onDownload={(a) => a.blob && saveAs(a.blob, a.name)} />
    </ModulePage>
  );
}
