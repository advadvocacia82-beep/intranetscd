import { useEffect, useMemo, useRef, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { ETA_TICK_MS, textoConcluidoEm, textoTempoRestante } from "@/lib/eta";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { saveAs } from "file-saver";
import {
  Wrench, Combine, Scissors, Minimize2, FileType2, FileText, Image as ImageIcon,
  Images, RotateCw, Trash2, ArrowLeftRight, Hash, Droplets, Lock, ScanText,
  PenLine, Upload, ArrowLeft, Download, Loader2, X, CheckCircle2, ShieldCheck, Eye,
} from "lucide-react";
import { ResultadoPreviewDialog, type PreviewAlvo } from "@/components/rotadoc/ResultadoPreviewDialog";
import { Link } from "react-router-dom";
import * as ops from "@/lib/rotadoc-ops";
import { MAX_FILE_BYTES, type ResultFile } from "@/lib/rotadoc-ops";

type ToolId =
  | "juntar" | "dividir" | "comprimir" | "word-pdf" | "pdf-word" | "img-pdf"
  | "pdf-img" | "girar" | "remover" | "reordenar" | "numerar" | "marca-dagua"
  | "senha" | "ocr" | "assinar";

interface Tool {
  id: ToolId;
  nome: string;
  descricao: string;
  icon: React.ElementType;
  accept: string;
  multiple?: boolean;
  cor: string;
}

const TOOLS: Tool[] = [
  { id: "juntar", nome: "Juntar PDFs", descricao: "Une vários PDFs em um único arquivo. Você pode arrastar para mudar a ordem.", icon: Combine, accept: "application/pdf", multiple: true, cor: "text-blue-500" },
  { id: "dividir", nome: "Dividir PDF", descricao: "Separe páginas ou extraia só os intervalos que você precisa.", icon: Scissors, accept: "application/pdf", cor: "text-amber-500" },
  { id: "comprimir", nome: "Comprimir PDF", descricao: "Deixa o arquivo mais leve para enviar por e-mail ou anexar no processo.", icon: Minimize2, accept: "application/pdf", cor: "text-emerald-500" },
  { id: "word-pdf", nome: "Word para PDF", descricao: "Transforma um arquivo .docx em PDF.", icon: FileType2, accept: ".docx", cor: "text-sky-500" },
  { id: "pdf-word", nome: "PDF para Word", descricao: "Gera um .docx editável a partir de um PDF com texto.", icon: FileText, accept: "application/pdf", cor: "text-indigo-500" },
  { id: "img-pdf", nome: "Imagem para PDF", descricao: "Junta fotos JPG/PNG em um só PDF (uma imagem por página).", icon: ImageIcon, accept: "image/jpeg,image/png", multiple: true, cor: "text-pink-500" },
  { id: "pdf-img", nome: "PDF para Imagem", descricao: "Salva cada página do PDF como JPG ou PNG.", icon: Images, accept: "application/pdf", cor: "text-fuchsia-500" },
  { id: "girar", nome: "Girar páginas", descricao: "Gira 90°, 180° ou 270° — todas as páginas ou só algumas.", icon: RotateCw, accept: "application/pdf", cor: "text-orange-500" },
  { id: "remover", nome: "Remover páginas", descricao: "Apaga páginas indesejadas do documento.", icon: Trash2, accept: "application/pdf", cor: "text-red-500" },
  { id: "reordenar", nome: "Reordenar páginas", descricao: "Veja as miniaturas e arraste para colocar na ordem certa.", icon: ArrowLeftRight, accept: "application/pdf", cor: "text-cyan-500" },
  { id: "numerar", nome: "Numerar páginas", descricao: "Insere o número da página na posição que você escolher.", icon: Hash, accept: "application/pdf", cor: "text-violet-500" },
  { id: "marca-dagua", nome: "Marca d'água", descricao: "Aplica um texto ou imagem por cima de todas as páginas.", icon: Droplets, accept: "application/pdf", cor: "text-teal-500" },
  { id: "senha", nome: "Proteger / remover senha", descricao: "Coloca senha no PDF ou retira a senha existente.", icon: Lock, accept: "application/pdf", cor: "text-yellow-600" },
  { id: "ocr", nome: "OCR (PDF pesquisável)", descricao: "Lê documentos escaneados em português e deixa o texto pesquisável.", icon: ScanText, accept: "application/pdf,image/jpeg,image/png", cor: "text-lime-600" },
  { id: "assinar", nome: "Assinar PDF", descricao: "Envie a imagem da sua assinatura e posicione na página.", icon: PenLine, accept: "application/pdf", cor: "text-rose-500" },
];

export default function RotaDocFerramentas() {
  const [tool, setTool] = useState<Tool | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [etapa, setEtapa] = useState("");
  const [results, setResults] = useState<ResultFile[]>([]);
  const [previa, setPrevia] = useState<PreviewAlvo | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // opções
  const [ranges, setRanges] = useState("");
  const [splitMode, setSplitMode] = useState<"extrair" | "separar">("extrair");
  const [quality, setQuality] = useState(0.6);
  const [imgFormat, setImgFormat] = useState<"jpeg" | "png">("jpeg");
  const [angle, setAngle] = useState("90");
  const [posicao, setPosicao] = useState<ops.Posicao>("rodape-centro");
  const [wmText, setWmText] = useState("CÓPIA");
  const [wmImage, setWmImage] = useState<File | null>(null);
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmDiagonal, setWmDiagonal] = useState(true);
  const [senha, setSenha] = useState("");
  const [senhaModo, setSenhaModo] = useState<"proteger" | "remover">("proteger");
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [assinatura, setAssinatura] = useState<File | null>(null);
  const [assPagina, setAssPagina] = useState(1);
  const [assX, setAssX] = useState(0.55);
  const [assY, setAssY] = useState(0.8);
  const [assLargura, setAssLargura] = useState(0.28);

  const reset = () => {
    setFiles([]);
    setResults([]);
    setPct(0);
    setEtapa("");
    setThumbs([]);
    setOrder([]);
    setRanges("");
    setSenha("");
    setAssinatura(null);
    setWmImage(null);
  };

  useEffect(() => {
    if (tool?.id === "reordenar" && files[0]) {
      setThumbs([]);
      ops
        .renderThumbnails(files[0], (p, l) => { setPct(p); setEtapa(l ?? ""); })
        .then((t) => { setThumbs(t); setOrder(t.map((_, i) => i)); setPct(0); setEtapa(""); })
        .catch((e) => toast.error(e.message || "Não foi possível gerar as miniaturas"));
    }
  }, [tool?.id, files]);

  const addFiles = (list: File[]) => {
    const validos = list.filter((f) => {
      if (f.size > MAX_FILE_BYTES) {
        toast.error(`"${f.name}" tem mais de 100 MB e não pode ser processado.`);
        return false;
      }
      return true;
    });
    if (!validos.length) return;
    setResults([]);
    setFiles((prev) => (tool?.multiple ? [...prev, ...validos] : [validos[0]]));
  };

  const onProgress: ops.Progress = (p, label) => { setPct(p); setEtapa(label ?? ""); };

  // Estimativa de tempo restante
  const [inicioMs, setInicioMs] = useState(0);
  const [agora, setAgora] = useState(0);
  const [duracaoMs, setDuracaoMs] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), ETA_TICK_MS);
    return () => clearInterval(id);
  }, [busy]);

  const executar = async () => {
    if (!tool || !files.length) return;
    setBusy(true);
    setPct(1);
    setResults([]);
    const inicio = Date.now();
    setInicioMs(inicio);
    setDuracaoMs(0);
    try {
      let out: ResultFile[] = [];
      switch (tool.id) {
        case "juntar":
          if (files.length < 2) throw new Error("Selecione pelo menos 2 PDFs");
          out = [await ops.mergePdfs(files, onProgress)];
          break;
        case "dividir":
          out = await ops.splitPdf(files[0], ranges, splitMode);
          break;
        case "comprimir":
          out = [await ops.compressPdf(files[0], quality, onProgress)];
          break;
        case "word-pdf":
          out = [await ops.wordToPdf(files[0], onProgress)];
          break;
        case "pdf-word":
          out = [await ops.pdfToWord(files[0], onProgress)];
          break;
        case "img-pdf":
          out = [await ops.imagesToPdf(files, onProgress)];
          break;
        case "pdf-img":
          out = await ops.pdfToImages(files[0], imgFormat, onProgress);
          break;
        case "girar":
          out = [await ops.rotatePdf(files[0], parseInt(angle, 10), ranges)];
          break;
        case "remover":
          out = [await ops.removePages(files[0], ranges)];
          break;
        case "reordenar":
          if (!order.length) throw new Error("Aguarde as miniaturas carregarem");
          out = [await ops.reorderPages(files[0], order)];
          break;
        case "numerar":
          out = [await ops.numberPages(files[0], posicao)];
          break;
        case "marca-dagua":
          if (!wmText.trim() && !wmImage) throw new Error("Informe um texto ou envie uma imagem");
          out = [await ops.watermarkPdf(files[0], { text: wmText, image: wmImage, opacity: wmOpacity, diagonal: wmDiagonal })];
          break;
        case "senha":
          if (!senha) throw new Error("Informe a senha");
          out = [senhaModo === "proteger" ? await ops.protectPdf(files[0], senha) : await ops.unlockPdf(files[0], senha)];
          break;
        case "ocr":
          out = [await ops.ocrPdf(files[0], onProgress)];
          break;
        case "assinar":
          if (!assinatura) throw new Error("Envie a imagem da assinatura");
          out = [await ops.signPdf(files[0], assinatura, assPagina, { x: assX, y: assY }, assLargura)];
          break;
      }
      setResults(out);
      setPct(100);
      // Abre a prévia automaticamente para o usuário conferir antes de baixar
      if (out.length === 1) setPrevia({ name: out[0].name, blob: out[0].blob });
      toast.success("Pronto! Confira a prévia antes de baixar.");
    } catch (e: any) {
      console.error("[RotaDoc]", e);
      toast.error(e?.message || "Não foi possível concluir a operação");
    } finally {
      setDuracaoMs(Date.now() - inicio);
      setBusy(false);
      setEtapa("");
    }
  };

  const moverThumb = (from: number, to: number) => {
    setOrder((prev) => {
      const n = [...prev];
      const [m] = n.splice(from, 1);
      n.splice(to, 0, m);
      return n;
    });
  };

  const opcoes = useMemo(() => {
    if (!tool) return null;
    switch (tool.id) {
      case "dividir":
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Páginas (ex.: 1-3, 7)</Label>
              <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="deixe vazio para todas" />
            </div>
            <div>
              <Label>O que fazer</Label>
              <Select value={splitMode} onValueChange={(v) => setSplitMode(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="extrair">Gerar 1 PDF só com essas páginas</SelectItem>
                  <SelectItem value="separar">Gerar 1 PDF por página</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        );
      case "comprimir":
        return (
          <div>
            <Label>Qualidade da imagem: {Math.round(quality * 100)}% (menor = arquivo mais leve)</Label>
            <Slider value={[quality * 100]} min={30} max={90} step={5} onValueChange={(v) => setQuality(v[0] / 100)} />
          </div>
        );
      case "pdf-img":
        return (
          <div className="max-w-xs">
            <Label>Formato das imagens</Label>
            <Select value={imgFormat} onValueChange={(v) => setImgFormat(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="jpeg">JPG</SelectItem>
                <SelectItem value="png">PNG</SelectItem>
              </SelectContent>
            </Select>
          </div>
        );
      case "girar":
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>Girar</Label>
              <Select value={angle} onValueChange={setAngle}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="90">90° para a direita</SelectItem>
                  <SelectItem value="180">180°</SelectItem>
                  <SelectItem value="270">270°</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Páginas (vazio = todas)</Label>
              <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="ex.: 1, 4-6" />
            </div>
          </div>
        );
      case "remover":
        return (
          <div>
            <Label>Páginas a remover</Label>
            <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="ex.: 2, 5-7" />
          </div>
        );
      case "numerar":
        return (
          <div className="max-w-xs">
            <Label>Posição do número</Label>
            <Select value={posicao} onValueChange={(v) => setPosicao(v as ops.Posicao)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="rodape-centro">Rodapé — centro</SelectItem>
                <SelectItem value="rodape-direita">Rodapé — direita</SelectItem>
                <SelectItem value="rodape-esquerda">Rodapé — esquerda</SelectItem>
                <SelectItem value="topo-centro">Topo — centro</SelectItem>
                <SelectItem value="topo-direita">Topo — direita</SelectItem>
                <SelectItem value="topo-esquerda">Topo — esquerda</SelectItem>
              </SelectContent>
            </Select>
          </div>
        );
      case "marca-dagua":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Texto da marca d'água</Label>
                <Input value={wmText} onChange={(e) => setWmText(e.target.value)} placeholder="ex.: CÓPIA" />
              </div>
              <div>
                <Label>Ou imagem (PNG/JPG)</Label>
                <Input type="file" accept="image/png,image/jpeg" onChange={(e) => setWmImage(e.target.files?.[0] ?? null)} />
              </div>
            </div>
            <div>
              <Label>Opacidade: {Math.round(wmOpacity * 100)}%</Label>
              <Slider value={[wmOpacity * 100]} min={5} max={80} step={5} onValueChange={(v) => setWmOpacity(v[0] / 100)} />
            </div>
            <div className="flex items-center justify-between border rounded-lg p-3">
              <Label>Na diagonal</Label>
              <Switch checked={wmDiagonal} onCheckedChange={setWmDiagonal} />
            </div>
          </div>
        );
      case "senha":
        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>O que fazer</Label>
              <Select value={senhaModo} onValueChange={(v) => setSenhaModo(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proteger">Proteger com senha</SelectItem>
                  <SelectItem value="remover">Remover a senha</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Senha</Label>
              <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
            </div>
          </div>
        );
      case "reordenar":
        return (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Arraste as miniaturas para a ordem desejada.</p>
            <div className="flex flex-wrap gap-3">
              {order.map((pageIdx, i) => (
                <div
                  key={pageIdx}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => { e.preventDefault(); if (dragIdx !== null && dragIdx !== i) { moverThumb(dragIdx, i); setDragIdx(i); } }}
                  onDragEnd={() => setDragIdx(null)}
                  className="w-24 rounded-lg border bg-card p-1 cursor-grab active:cursor-grabbing"
                >
                  <img src={thumbs[pageIdx]} alt={`Página ${pageIdx + 1}`} className="w-full rounded" />
                  <p className="text-[10px] text-center text-muted-foreground mt-1">pág. {pageIdx + 1}</p>
                </div>
              ))}
              {!thumbs.length && <p className="text-sm text-muted-foreground">Carregando miniaturas…</p>}
            </div>
          </div>
        );
      case "assinar":
        return (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label>Imagem da assinatura (PNG com fundo transparente é o ideal)</Label>
                <Input type="file" accept="image/png,image/jpeg" onChange={(e) => setAssinatura(e.target.files?.[0] ?? null)} />
              </div>
              <div>
                <Label>Página</Label>
                <Input type="number" min={1} value={assPagina} onChange={(e) => setAssPagina(Math.max(1, Number(e.target.value) || 1))} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Posição horizontal: {Math.round(assX * 100)}%</Label>
                <Slider value={[assX * 100]} min={0} max={90} step={1} onValueChange={(v) => setAssX(v[0] / 100)} />
              </div>
              <div>
                <Label>Posição vertical: {Math.round(assY * 100)}%</Label>
                <Slider value={[assY * 100]} min={0} max={95} step={1} onValueChange={(v) => setAssY(v[0] / 100)} />
              </div>
              <div>
                <Label>Tamanho: {Math.round(assLargura * 100)}% da largura</Label>
                <Slider value={[assLargura * 100]} min={10} max={60} step={1} onValueChange={(v) => setAssLargura(v[0] / 100)} />
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, ranges, splitMode, quality, imgFormat, angle, posicao, wmText, wmImage, wmOpacity, wmDiagonal, senha, senhaModo, thumbs, order, dragIdx, assinatura, assPagina, assX, assY, assLargura]);

  return (
    <ModulePage
      title="RotaDoc"
      description="Central de ferramentas de PDF do escritório. Tudo acontece no seu computador — nenhum arquivo é enviado para a internet."
      icon={Wrench}
    >
      {!tool ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Link to="/documentos/rotadoc/marcar-cliente" className="block">
            <Card className="h-full cursor-pointer rounded-2xl hover:shadow-lg hover:border-primary/40 transition-all">
              <CardContent className="p-5 flex gap-4 items-start">
                <div className="p-3 rounded-xl bg-muted/60 shrink-0">
                  <ShieldCheck className="h-6 w-6 text-primary" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold">Marcar documento do cliente</h3>
                  <p className="text-sm text-muted-foreground mt-1">
                    Aplica marca de origem (marca d'água em ladrilho, rodapé com hash e QR de verificação) antes de juntar aos autos.
                  </p>
                </div>
              </CardContent>
            </Card>
          </Link>

          {TOOLS.map((t) => (
            <Card
              key={t.id}
              onClick={() => { reset(); setTool(t); }}
              className="cursor-pointer rounded-2xl hover:shadow-lg hover:border-primary/40 transition-all"
            >
              <CardContent className="p-5 flex gap-4 items-start">
                <div className="p-3 rounded-xl bg-muted/60 shrink-0">
                  <t.icon className={`h-6 w-6 ${t.cor}`} />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold">{t.nome}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{t.descricao}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-5 max-w-4xl">
          <Button variant="ghost" onClick={() => { reset(); setTool(null); }}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar para as ferramentas
          </Button>

          <div className="flex items-start gap-3">
            <div className="p-3 rounded-xl bg-muted/60"><tool.icon className={`h-6 w-6 ${tool.cor}`} /></div>
            <div>
              <h2 className="text-xl font-semibold">{tool.nome}</h2>
              <p className="text-sm text-muted-foreground">{tool.descricao}</p>
            </div>
          </div>

          {!results.length && (
            <>
              <div
                onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)); }}
                className={`relative rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
                  dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                }`}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept={tool.accept}
                  multiple={tool.multiple}
                  className="hidden"
                  onChange={(e) => e.target.files && addFiles(Array.from(e.target.files))}
                />
                <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                <p className="font-medium">Arraste o arquivo aqui</p>
                <p className="text-sm text-muted-foreground mb-4">Limite de 100 MB por arquivo</p>
                <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                  Selecionar arquivo
                </Button>
              </div>

              {files.length > 0 && (
                <div className="space-y-2">
                  {files.map((f, i) => (
                    <div
                      key={`${f.name}-${i}`}
                      draggable={tool.multiple}
                      onDragStart={() => setDragIdx(i)}
                      onDragOver={(e) => {
                        if (!tool.multiple) return;
                        e.preventDefault();
                        if (dragIdx !== null && dragIdx !== i) {
                          setFiles((prev) => { const n = [...prev]; const [m] = n.splice(dragIdx, 1); n.splice(i, 0, m); return n; });
                          setDragIdx(i);
                        }
                      }}
                      onDragEnd={() => setDragIdx(null)}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{f.name}</p>
                        <p className="text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(2)} MB</p>
                      </div>
                      <Button size="icon" variant="ghost" onClick={() => setFiles((p) => p.filter((_, x) => x !== i))}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {files.length > 0 && opcoes && <Card><CardContent className="p-4 space-y-4">{opcoes}</CardContent></Card>}

              {busy && (
                <div className="space-y-2">
                  <Progress value={pct} className="h-2" />
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{etapa || `${Math.round(pct)}% concluído`}</span>
                    <span className="font-medium shrink-0">
                      {textoTempoRestante(inicioMs > 0 ? agora - inicioMs : 0, Math.min(pct / 100, 1))}
                    </span>
                  </div>
                </div>
              )}

              <Button size="lg" disabled={!files.length || busy} onClick={executar}>
                {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                {busy ? "Processando..." : "Processar"}
              </Button>
            </>
          )}

          {results.length > 0 && (
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-center gap-2 flex-wrap text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                  <p className="font-semibold">Operação concluída</p>
                  {duracaoMs > 0 && (
                    <span className="text-xs text-muted-foreground">{textoConcluidoEm(duracaoMs)}</span>
                  )}
                </div>

                <div className="space-y-2">
                  {results.map((r, i) => (
                    <div key={i} className="flex items-center justify-between gap-3 rounded-xl border p-3">
                      <p className="text-sm truncate">{r.name}</p>
                      <div className="flex gap-2 shrink-0">
                        <Button size="sm" variant="secondary" onClick={() => setPrevia({ name: r.name, blob: r.blob })}>
                          <Eye className="h-4 w-4 mr-1.5" /> Ver prévia
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => saveAs(r.blob, r.name)}>
                          <Download className="h-4 w-4 mr-1.5" /> Baixar
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {results.length > 1 && (
                    <Button onClick={() => results.forEach((r) => saveAs(r.blob, r.name))}>
                      Baixar todos
                    </Button>
                  )}
                  <Button variant="outline" onClick={reset}>Fazer outra operação</Button>
                  <Button variant="ghost" onClick={() => { reset(); setTool(null); }}>Escolher outra ferramenta</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <ResultadoPreviewDialog
        alvo={previa}
        onClose={() => setPrevia(null)}
        onDownload={(a) => a.blob && saveAs(a.blob, a.name)}
      />
    </ModulePage>
  );
}
