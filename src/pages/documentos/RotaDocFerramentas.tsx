import { useEffect, useMemo, useRef, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { ETA_TICK_MS, textoConcluidoEm, textoTempoRestante } from "@/lib/eta";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { saveAs } from "file-saver";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Wrench, Combine, Scissors, Minimize2, FileType2, FileText, Image as ImageIcon,
  Images, RotateCw, Trash2, ArrowLeftRight, Hash, Droplets, Lock, ScanText,
  PenLine, Upload, ArrowLeft, Download, Loader2, X, CheckCircle2, ShieldCheck, Eye,
  FileArchive, AlertTriangle, PencilRuler, Plus, Search, MousePointerClick, Crop,
} from "lucide-react";
import { ImageCropEditor } from "@/components/rotadoc/ImageCropEditor";
import { ResultadoPreviewDialog, type PreviewAlvo } from "@/components/rotadoc/ResultadoPreviewDialog";
import { PdfPreview, type ContextoOverlay } from "@/components/rotadoc/PdfPreview";
import { ComparativoResultado } from "@/components/rotadoc/ComparativoResultado";
import { OverlayArrastavel } from "@/components/rotadoc/OverlayArrastavel";
import { Link } from "react-router-dom";
import * as ops from "@/lib/rotadoc-ops";
import { MAX_FILE_BYTES, formatarBytes, type InfoArquivo, type ResultFile } from "@/lib/rotadoc-ops";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { comTimeout, criarTrava, foiCancelado, mensagemErro, validarLote } from "@/lib/rotadoc-guard";


type ToolId =
  | "juntar" | "dividir" | "comprimir" | "word-pdf" | "pdf-word" | "img-pdf"
  | "pdf-img" | "girar" | "remover" | "reordenar" | "numerar" | "marca-dagua"
  | "senha" | "ocr" | "assinar" | "recortar-img";

type Grupo = "organizar" | "converter" | "marcar" | "seguranca" | "imagens";

interface Tool {
  id: ToolId;
  nome: string;
  descricao: string;
  icon: React.ElementType;
  accept: string;
  multiple?: boolean;
  cor: string;
  grupo: Grupo;
}

const TOOLS: Tool[] = [
  { id: "juntar", nome: "Juntar PDFs", descricao: "Une vários PDFs em um único arquivo, com a ordem que você definir.", icon: Combine, accept: "application/pdf,.pdf", multiple: true, cor: "text-blue-500", grupo: "organizar" },
  { id: "dividir", nome: "Dividir PDF", descricao: "Escolha páginas nas miniaturas, extraia, exclua ou monte grupos.", icon: Scissors, accept: "application/pdf,.pdf", cor: "text-amber-500", grupo: "organizar" },
  { id: "girar", nome: "Girar páginas", descricao: "Gira 90°, 180° ou 270° com prévia na hora.", icon: RotateCw, accept: "application/pdf,.pdf", cor: "text-orange-500", grupo: "organizar" },
  { id: "remover", nome: "Remover páginas", descricao: "Selecione nas miniaturas o que deve sair do documento.", icon: Trash2, accept: "application/pdf,.pdf", cor: "text-red-500", grupo: "organizar" },
  { id: "reordenar", nome: "Reordenar páginas", descricao: "Arraste as miniaturas para colocar na ordem certa.", icon: ArrowLeftRight, accept: "application/pdf,.pdf", cor: "text-cyan-500", grupo: "organizar" },
  { id: "comprimir", nome: "Comprimir PDF", descricao: "Deixa o arquivo mais leve para peticionar ou enviar por e-mail.", icon: Minimize2, accept: "application/pdf,.pdf", cor: "text-emerald-500", grupo: "organizar" },

  { id: "word-pdf", nome: "Word para PDF", descricao: "Converte .docx preservando timbre, tabelas e imagens.", icon: FileType2, accept: ".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword", cor: "text-sky-500", grupo: "converter" },
  { id: "pdf-word", nome: "PDF para Word", descricao: "Gera .docx editável (com OCR quando escaneado) ou cópia fiel.", icon: FileText, accept: "application/pdf,.pdf", cor: "text-indigo-500", grupo: "converter" },
  { id: "img-pdf", nome: "Imagem para PDF", descricao: "Junta fotos JPG/PNG em um PDF, uma imagem por página.", icon: ImageIcon, accept: "image/jpeg,image/png,.jpg,.jpeg,.png", multiple: true, cor: "text-pink-500", grupo: "converter" },
  { id: "pdf-img", nome: "PDF para Imagem", descricao: "Salva as páginas como JPG ou PNG, com opção de ZIP.", icon: Images, accept: "application/pdf,.pdf", cor: "text-fuchsia-500", grupo: "converter" },
  { id: "ocr", nome: "OCR (PDF pesquisável)", descricao: "Lê documentos escaneados em português e deixa o texto pesquisável.", icon: ScanText, accept: "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png", cor: "text-lime-600", grupo: "converter" },

  { id: "numerar", nome: "Numerar páginas", descricao: "Clique na página para definir a posição exata do número.", icon: Hash, accept: "application/pdf,.pdf", cor: "text-violet-500", grupo: "marcar" },
  { id: "marca-dagua", nome: "Marca d'água", descricao: "Texto ou imagem arrastando direto sobre a prévia da página.", icon: Droplets, accept: "application/pdf,.pdf", cor: "text-teal-500", grupo: "marcar" },
  { id: "assinar", nome: "Assinar PDF", descricao: "Posicione e redimensione sua assinatura na página.", icon: PenLine, accept: "application/pdf,.pdf", cor: "text-rose-500", grupo: "marcar" },

  { id: "senha", nome: "Proteger / remover senha", descricao: "Coloca senha no PDF ou retira a senha existente.", icon: Lock, accept: "application/pdf,.pdf", cor: "text-yellow-600", grupo: "seguranca" },

  { id: "recortar-img", nome: "Recortar imagem", descricao: "Recorte, gire, espelhe e ajuste a proporção de fotos JPG/PNG antes de virar PDF.", icon: Crop, accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp", cor: "text-purple-500", grupo: "imagens" },
];

const GRUPOS: { id: Grupo; titulo: string; descricao: string }[] = [
  { id: "organizar", titulo: "Organizar páginas", descricao: "Juntar, dividir, girar, remover, reordenar e comprimir." },
  { id: "converter", titulo: "Converter formatos", descricao: "Word, PDF, imagens e OCR." },
  { id: "marcar", titulo: "Marcar e assinar", descricao: "Numeração, marca d'água e assinatura." },
  { id: "seguranca", titulo: "Segurança", descricao: "Senha e proteção do documento." },
  { id: "imagens", titulo: "Imagens", descricao: "Recorte, rotação e ajustes de fotos e digitalizações." },
];

/** Ferramentas que exibem grade de miniaturas para seleção/ordenação. */
const COM_MINIATURAS: ToolId[] = ["girar", "remover", "reordenar", "dividir"];
/** Ferramentas com preview do arquivo de entrada. */
const SEM_PREVIEW_ENTRADA: ToolId[] = ["word-pdf", "recortar-img"];

type DividirModo = "extrair" | "separar" | "excluir" | "grupos";
interface GrupoPaginas { id: string; inicio: number; fim: number }

export default function RotaDocFerramentas() {
  const [tool, setTool] = useState<Tool | null>(null);
  const [busca, setBusca] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [infos, setInfos] = useState<Record<string, InfoArquivo>>({});
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [etapa, setEtapa] = useState("");
  const [results, setResults] = useState<ResultFile[]>([]);
  const [previa, setPrevia] = useState<PreviewAlvo | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const trava = useRef(criarTrava());
  const abortRef = useRef<AbortController | null>(null);
  const [erroThumbs, setErroThumbs] = useState<string | null>(null);
  const execucaoRef = useRef(0);


  // opções
  const [ranges, setRanges] = useState("");
  const [dividirModo, setDividirModo] = useState<DividirModo>("extrair");
  const [grupos, setGrupos] = useState<GrupoPaginas[]>([]);
  const [quality, setQuality] = useState(0.6);
  const [imgFormat, setImgFormat] = useState<"jpeg" | "png">("jpeg");
  const [modoWord, setModoWord] = useState<ops.ModoPdfWord>("fiel");
  const [detectarTimbre, setDetectarTimbre] = useState(true);
  /** Resultado pronto que aguarda o "sim" do usuário por causa da diferença visual. */
  const [confirmacao, setConfirmacao] = useState<ResultFile[] | null>(null);
  const [angle, setAngle] = useState("90");
  const [posicao, setPosicao] = useState<ops.Posicao>("rodape-centro");
  const [numDe, setNumDe] = useState(1);
  const [numInicial, setNumInicial] = useState(1);
  const [numTamanho, setNumTamanho] = useState(10);
  const [numPonto, setNumPonto] = useState<{ x: number; y: number } | null>(null);
  const [wmText, setWmText] = useState("CÓPIA");
  const [wmImage, setWmImage] = useState<File | null>(null);
  const [wmImageUrl, setWmImageUrl] = useState<string | null>(null);
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmRotacao, setWmRotacao] = useState(45);
  const [wmEscala, setWmEscala] = useState(0.5);
  const [wmPosicao, setWmPosicao] = useState<ops.PosicaoMarca>("centro");
  const [wmPonto, setWmPonto] = useState<{ x: number; y: number } | null>(null);
  const [senha, setSenha] = useState("");
  const [senhaModo, setSenhaModo] = useState<"proteger" | "remover">("proteger");
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [order, setOrder] = useState<number[]>([]);
  const [selecionadas, setSelecionadas] = useState<number[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [assinatura, setAssinatura] = useState<File | null>(null);
  const [assinaturaUrl, setAssinaturaUrl] = useState<string | null>(null);
  const [assPagina, setAssPagina] = useState(1);
  const [assX, setAssX] = useState(0.55);
  const [assY, setAssY] = useState(0.8);
  const [assLargura, setAssLargura] = useState(0.28);
  const [zipando, setZipando] = useState(false);
  const [paginaPreview, setPaginaPreview] = useState(0);
  const [imagemEditada, setImagemEditada] = useState<File | null>(null);
  const [imagemUrl, setImagemUrl] = useState<string | null>(null);
  const [abrirRecorte, setAbrirRecorte] = useState(false);

  const arquivoBase = files[0] ?? null;
  const infoBase = arquivoBase ? infos[`${arquivoBase.name}-${arquivoBase.size}`] : undefined;
  const totalPaginas = thumbs.length || infoBase?.paginas || 0;

  // ObjectURLs liberados após o uso
  useEffect(() => {
    if (!wmImage) { setWmImageUrl(null); return; }
    const u = URL.createObjectURL(wmImage);
    setWmImageUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [wmImage]);
  useEffect(() => {
    if (!assinatura) { setAssinaturaUrl(null); return; }
    const u = URL.createObjectURL(assinatura);
    setAssinaturaUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [assinatura]);
  // Prévia da imagem em edição (recorte)
  useEffect(() => {
    const alvo = imagemEditada ?? (tool?.id === "recortar-img" ? files[0] ?? null : null);
    if (!alvo) { setImagemUrl(null); return; }
    const u = URL.createObjectURL(alvo);
    setImagemUrl(u);
    return () => URL.revokeObjectURL(u);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagemEditada, files, tool?.id]);

  // Sair da tela cancela o processamento em andamento (OCR/PDF→Word continuavam pesando em segundo plano).
  useEffect(() => () => abortRef.current?.abort(), []);

  const reset = () => {
    abortRef.current?.abort(); // trocar de arquivo/ferramenta para o trabalho anterior
    execucaoRef.current += 1;
    setFiles([]);
    setInfos({});
    setResults([]);
    setPct(0);
    setEtapa("");
    setThumbs([]);
    setOrder([]);
    setSelecionadas([]);
    setRanges("");
    setSenha("");
    setAssinatura(null);
    setWmImage(null);
    setWmPonto(null);
    setNumPonto(null);
    setGrupos([]);
    setPaginaPreview(0);
    setImagemEditada(null);
    setAbrirRecorte(false);
    setConfirmacao(null);
  };

  // Miniaturas para seleção/ordenação
  useEffect(() => {
    if (!tool || !COM_MINIATURAS.includes(tool.id) || !files[0]) return;
    let cancelado = false;
    setThumbs([]);
    setSelecionadas([]);
    setErroThumbs(null);
    ops
      .renderThumbnails(files[0], (p, l) => { setPct(p); setEtapa(l ?? ""); })
      .then((t) => {
        if (cancelado) return;
        setThumbs(t);
        setOrder(t.map((_, i) => i));
        setPct(0);
        setEtapa("");
      })
      .catch((e) => {
        if (cancelado) return;
        // Sem isso a grade ficava em "carregando" para sempre depois do aviso de 4 s.
        const msg = mensagemErro(e);
        setErroThumbs(msg);
        setPct(0);
        setEtapa("");
        toast.error(msg);
      });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool?.id, files]);

  // Seleção nas miniaturas alimenta o campo de páginas
  useEffect(() => {
    if (!tool || !["girar", "remover", "dividir"].includes(tool.id)) return;
    if (!selecionadas.length) return;
    setRanges([...selecionadas].sort((a, b) => a - b).map((i) => i + 1).join(", "));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selecionadas, tool?.id]);

  const addFiles = async (list: File[]) => {
    if (!tool) return;
    const validos: File[] = [];
    for (const f of list) {
      const erro = ops.validarArquivo(f, tool.accept);
      if (erro) { toast.error(erro); continue; }
      validos.push(f);
    }
    if (!validos.length) return;
    execucaoRef.current += 1;
    setPrevia(null);
    setResults([]);
    const proximos = tool.multiple ? [...files, ...validos] : [validos[0]];
    setFiles(proximos);
    if (tool.id === "recortar-img") { setImagemEditada(null); setAbrirRecorte(true); }

    for (const f of validos) {
      const info = await ops.inspecionarArquivo(f);
      setInfos((prev) => ({ ...prev, [`${f.name}-${f.size}`]: info }));
      if (info.protegido && tool.id !== "senha") {
        toast.warning(`"${f.name}" está protegido por senha. Remova a senha primeiro na ferramenta “Proteger / remover senha”.`);
      }
    }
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

  const rangesEfetivo = selecionadas.length
    ? [...selecionadas].sort((a, b) => a - b).map((i) => i + 1).join(", ")
    : ranges;

  const rodar = async (arquivo: File, sinal?: AbortSignal): Promise<ResultFile[]> => {
    if (!tool) return [];
    switch (tool.id) {
      case "juntar":
        return [await ops.mergePdfs(files, onProgress)];
      case "dividir": {
        if (dividirModo === "excluir") {
          if (!rangesEfetivo.trim()) throw new Error("Selecione as páginas que devem sair");
          return [await ops.removePages(arquivo, rangesEfetivo)];
        }
        if (dividirModo === "grupos") {
          if (!grupos.length) throw new Error("Crie pelo menos um grupo de páginas");
          const saida: ResultFile[] = [];
          for (let i = 0; i < grupos.length; i++) {
            const g = grupos[i];
            const [r] = await ops.splitPdf(arquivo, `${g.inicio}-${g.fim}`, "extrair", undefined);
            saida.push({ ...r, name: `${ops.baseName(arquivo.name)}-grupo-${i + 1}-p${g.inicio}-${g.fim}.pdf` });
            onProgress(((i + 1) / grupos.length) * 100, `Grupo ${i + 1}/${grupos.length}`);
          }
          return saida;
        }
        return await ops.splitPdf(arquivo, rangesEfetivo, dividirModo, onProgress);
      }
      case "comprimir":
        return [await ops.compressPdf(arquivo, quality, onProgress, sinal)];
      case "word-pdf":
        return [await ops.wordToPdf(arquivo, onProgress, sinal)];
      case "pdf-word":
        return [await ops.pdfToWord(arquivo, modoWord, onProgress, sinal, { detectarCabecalho: detectarTimbre })];
      case "img-pdf":
        return [await ops.imagesToPdf(files, onProgress)];
      case "pdf-img":
        return await ops.pdfToImages(arquivo, imgFormat, ranges, onProgress, sinal);
      case "girar":
        return [await ops.rotatePdf(arquivo, parseInt(angle, 10), rangesEfetivo)];
      case "remover":
        return [await ops.removePages(arquivo, rangesEfetivo)];
      case "reordenar":
        if (!order.length) throw new Error("Aguarde as miniaturas carregarem");
        return [await ops.reorderPages(arquivo, order)];
      case "numerar":
        return [await ops.numberPages(arquivo, {
          posicao,
          aPartirDe: numDe,
          numeroInicial: numInicial,
          tamanho: numTamanho,
          ponto: numPonto ?? undefined,
        })];
      case "marca-dagua":
        return [await ops.watermarkPdf(arquivo, {
          text: wmImage ? undefined : wmText,
          image: wmImage,
          opacity: wmOpacity,
          rotacao: wmRotacao,
          escala: wmEscala,
          posicao: wmPosicao,
          ranges,
          ponto: wmPonto ?? undefined,
        })];
      case "senha":
        return [senhaModo === "proteger" ? await ops.protectPdf(arquivo, senha) : await ops.unlockPdf(arquivo, senha)];
      case "ocr":
        return [await ops.ocrPdf(arquivo, onProgress, sinal)];
      case "assinar":
        if (!assinatura) throw new Error("Envie a imagem da assinatura");
        return [await ops.signPdf(arquivo, assinatura, assPagina, { x: assX, y: assY }, assLargura)];
      case "recortar-img": {
        if (!imagemEditada) throw new Error("Abra o editor e aplique o recorte antes de gerar o arquivo");
        onProgress(100, "Recorte aplicado");
        return [{ name: imagemEditada.name, blob: imagemEditada, bytesOriginal: arquivo.size }];
      }
      default:
        return [];
    }
  };

  const executar = async () => {
    if (!tool || !files.length || busy || trava.current.ocupado) return;
    const lote = validarLote(files);
    if (!lote.ok) { toast.error(lote.erro!); return; }
    if (infoBase?.erro && tool.id !== "senha") {
      toast.error(
        infoBase.protegido
          ? "Este PDF está protegido por senha. Use “Proteger / remover senha” antes de continuar."
          : `Não foi possível ler este arquivo: ${infoBase.erro}`,
      );
      return;
    }
    if (tool.id === "remover" || (tool.id === "dividir" && dividirModo === "excluir")) {
      const alvo = ops.parsePageRanges(rangesEfetivo, totalPaginas || 9999);
      if (!alvo.length) { toast.error("Selecione as páginas que devem ser removidas."); return; }
      if (!window.confirm(`Confirmar a remoção de ${alvo.length} página(s): ${alvo.map((i) => i + 1).join(", ")}?`)) return;
    }
    setBusy(true);
    setPct(1);
    setResults([]);
    setConfirmacao(null);
    setPrevia(null);
    const idExecucao = execucaoRef.current + 1;
    execucaoRef.current = idExecucao;
    const inicio = Date.now();
    setInicioMs(inicio);
    setDuracaoMs(0);
    const controle = new AbortController();
    abortRef.current = controle;
    try {
      const out = await trava.current.executar(() =>
        // Estourou o tempo: cancela de verdade o trabalho, senão ele seguia rodando junto com a próxima tentativa.
        comTimeout(rodar(files[0], controle.signal), tool.nome).catch((e) => { controle.abort(); throw e; }),
      );
      if (!out.length || out.some((r) => !r.blob || r.blob.size === 0)) {
        throw new Error("O arquivo final não foi gerado. Nenhum download foi liberado.");
      }
      if (idExecucao !== execucaoRef.current || controle.signal.aborted) return;
      setPct(100);
      // Diferença visual não descarta mais o arquivo: perguntamos ao usuário.
      if (out.some((r) => r.avisoFidelidade)) {
        setConfirmacao(out);
        return;
      }
      setResults(out);
      toast.success("Pronto! Confira o resultado antes de baixar.");
    } catch (e) {
      if (foiCancelado(e)) {
        setPct(0);
        toast.info("Processamento cancelado. O arquivo original continua intacto.");
      } else {
        console.error("[RotaDoc]", tool.id, e);
        toast.error(mensagemErro(e));
      }
    } finally {
      abortRef.current = null;
      setDuracaoMs(Date.now() - inicio);
      setBusy(false);
      setEtapa("");
    }
  };

  /** Cancela o processamento em andamento sem tocar no arquivo original. */
  const cancelar = () => {
    abortRef.current?.abort();
    setEtapa("Cancelando…");
  };


  const baixarZip = async () => {
    setZipando(true);
    try {
      const zip = await ops.zipResults(results, `${tool?.id ?? "rotadoc"}-resultados`);
      saveAs(zip.blob, zip.name);
    } catch (e) {
      toast.error((e as { message?: string })?.message || "Não foi possível gerar o ZIP");
    } finally {
      setZipando(false);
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

  const alternarSelecao = (idx: number) =>
    setSelecionadas((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));

  /* --------------------------- grade de miniaturas -------------------------- */
  const gridSelecao = (destaque: string) => (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs text-muted-foreground">
          {thumbs.length ? "Clique nas páginas para selecionar." : erroThumbs ? <span className="text-destructive">Não foi possível mostrar as páginas: {erroThumbs}</span> : "Carregando miniaturas…"}
        </p>
        {thumbs.length > 0 && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSelecionadas(thumbs.map((_, i) => i))}>
              Todas
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setSelecionadas([]); setRanges(""); }}>
              Limpar
            </Button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[340px] overflow-y-auto pr-1">
        {thumbs.map((src, i) => {
          const ativa = selecionadas.includes(i);
          return (
            <button
              type="button"
              key={i}
              onClick={() => { alternarSelecao(i); setPaginaPreview(i); }}
              className={`rounded-lg border-2 p-1 text-left transition-colors ${ativa ? destaque : "border-border hover:border-primary/40"}`}
            >
              <img src={src} alt={`Página ${i + 1}`} className="w-full rounded" />
              <p className="text-[10px] text-center text-muted-foreground mt-1">pág. {i + 1}</p>
            </button>
          );
        })}
        {!thumbs.length && !erroThumbs && Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="aspect-[1/1.41] rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    </div>
  );

  /* ------------------------------ configurações ---------------------------- */
  const opcoes = useMemo(() => {
    if (!tool) return null;
    switch (tool.id) {
      case "dividir":
        return (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>O que fazer</Label>
                <Select value={dividirModo} onValueChange={(v) => setDividirModo(v as DividirModo)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="extrair">Extrair selecionadas em 1 PDF</SelectItem>
                    <SelectItem value="excluir">Excluir selecionadas do PDF</SelectItem>
                    <SelectItem value="separar">Gerar 1 PDF por página</SelectItem>
                    <SelectItem value="grupos">Criar vários grupos</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Páginas (ou use as miniaturas)</Label>
                <Input value={ranges} onChange={(e) => { setRanges(e.target.value); setSelecionadas([]); }} placeholder="ex.: 1-3, 5, 8-12" />
              </div>
            </div>

            {dividirModo === "grupos" ? (
              <div className="space-y-2">
                {grupos.map((g, i) => (
                  <div key={g.id} className="flex items-end gap-2">
                    <Badge variant="secondary" className="mb-2">Grupo {i + 1}</Badge>
                    <div className="w-24">
                      <Label className="text-xs">De</Label>
                      <Input type="number" min={1} value={g.inicio}
                        onChange={(e) => setGrupos((p) => p.map((x) => x.id === g.id ? { ...x, inicio: Math.max(1, Number(e.target.value) || 1) } : x))} />
                    </div>
                    <div className="w-24">
                      <Label className="text-xs">Até</Label>
                      <Input type="number" min={1} value={g.fim}
                        onChange={(e) => setGrupos((p) => p.map((x) => x.id === g.id ? { ...x, fim: Math.max(1, Number(e.target.value) || 1) } : x))} />
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => setGrupos((p) => p.filter((x) => x.id !== g.id))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button size="sm" variant="outline" onClick={() => {
                  const ini = selecionadas.length ? Math.min(...selecionadas) + 1 : 1;
                  const fim = selecionadas.length ? Math.max(...selecionadas) + 1 : Math.min(5, totalPaginas || 5);
                  setGrupos((p) => [...p, { id: `${Date.now()}-${p.length}`, inicio: ini, fim }]);
                }}>
                  <Plus className="h-4 w-4 mr-1.5" /> Adicionar grupo {selecionadas.length ? "com a seleção" : ""}
                </Button>
                <p className="text-xs text-muted-foreground">Cada grupo gera um PDF próprio (ex.: 1–5, 6–10, 15–18).</p>
              </div>
            ) : (
              gridSelecao("border-amber-500 bg-amber-500/10")
            )}
          </div>
        );
      case "comprimir": {
        const niveis = [
          { id: "baixa", valor: 0.85, titulo: "Baixa", ajuda: "Mantém a qualidade máxima e reduz pouco o tamanho." },
          { id: "media", valor: 0.6, titulo: "Média", ajuda: "Equilíbrio recomendado entre leveza e legibilidade." },
          { id: "alta", valor: 0.4, titulo: "Alta", ajuda: "Arquivo mais leve possível, ainda legível." },
        ];
        const atual = niveis.reduce((a, b) => (Math.abs(b.valor - quality) < Math.abs(a.valor - quality) ? b : a));
        return (
          <div className="space-y-3">
            <Label>Nível de compressão</Label>
            <div className="grid grid-cols-3 gap-2">
              {niveis.map((n) => (
                <Button
                  key={n.id}
                  type="button"
                  variant={atual.id === n.id ? "default" : "outline"}
                  onClick={() => setQuality(n.valor)}
                >
                  {n.titulo}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {atual.ajuda} Em PDFs com texto pesquisável aplicamos apenas otimização sem perdas, para não apagar o
              texto — sempre devolvemos o menor arquivo válido e mostramos os tamanhos.
            </p>
          </div>
        );
      }
      case "pdf-word":
        return (
          <div className="space-y-2">
            <Label>Word editável</Label>
            <p className="text-xs text-muted-foreground">
              O texto vira parágrafos, títulos, listas, tabelas e colunas editáveis, com a mesma fonte, tamanho,
              negrito e itálico. Logotipos, brasões, carimbos e assinaturas ficam como imagens no lugar certo.
              Páginas escaneadas passam por reconhecimento de texto, e palavras incertas ficam marcadas em amarelo
              para revisão. Nenhuma página vira imagem inteira.
            </p>
            <p className="text-xs text-amber-600">
              A conversão cria outro arquivo. Assinaturas digitais, como Gov.br, podem perder a validade criptográfica.
            </p>
          </div>
        );
      case "word-pdf":
        return (
          <p className="text-xs text-amber-600">
            A conversão cria outro arquivo e mantém o original. Assinaturas digitais, como Gov.br, podem perder a validade criptográfica.
          </p>
        );
      case "pdf-img":
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Formato das imagens</Label>
              <Select value={imgFormat} onValueChange={(v) => setImgFormat(v as typeof imgFormat)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="jpeg">JPG</SelectItem>
                  <SelectItem value="png">PNG</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Páginas (vazio = todas)</Label>
              <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="ex.: 1-3, 7" />
            </div>
          </div>
        );
      case "girar":
        return (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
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
                <Input value={ranges} onChange={(e) => { setRanges(e.target.value); setSelecionadas([]); }} placeholder="ex.: 1, 4-6" />
              </div>
            </div>
            {gridSelecao("border-orange-500 bg-orange-500/10")}
          </div>
        );
      case "remover":
        return (
          <div className="space-y-4">
            <div>
              <Label>Páginas a remover</Label>
              <Input value={ranges} onChange={(e) => { setRanges(e.target.value); setSelecionadas([]); }} placeholder="ex.: 2, 5-7" />
            </div>
            {gridSelecao("border-red-500 bg-red-500/10")}
          </div>
        );
      case "numerar":
        return (
          <div className="space-y-4">
            <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground flex items-start gap-2">
              <MousePointerClick className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Clique na prévia para posicionar o número exatamente onde quiser.{" "}
                {numPonto ? (
                  <button className="underline" onClick={() => setNumPonto(null)}>voltar para a posição padrão</button>
                ) : "Ou escolha uma posição pronta abaixo."}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Posição pronta</Label>
                <Select value={posicao} onValueChange={(v) => { setPosicao(v as ops.Posicao); setNumPonto(null); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rodape-centro">Inferior — centro</SelectItem>
                    <SelectItem value="rodape-direita">Inferior — direita</SelectItem>
                    <SelectItem value="rodape-esquerda">Inferior — esquerda</SelectItem>
                    <SelectItem value="topo-centro">Superior — centro</SelectItem>
                    <SelectItem value="topo-direita">Superior — direita</SelectItem>
                    <SelectItem value="topo-esquerda">Superior — esquerda</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Numerar a partir da página</Label>
                <Input type="number" min={1} value={numDe} onChange={(e) => setNumDe(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div>
                <Label>Número inicial</Label>
                <Input type="number" min={1} value={numInicial} onChange={(e) => setNumInicial(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div>
                <Label>Tamanho da fonte: {numTamanho}pt</Label>
                <Slider value={[numTamanho]} min={6} max={24} step={1} onValueChange={(v) => setNumTamanho(v[0])} />
              </div>
            </div>
          </div>
        );
      case "marca-dagua":
        return (
          <div className="space-y-4">
            <div className="rounded-xl border bg-muted/30 p-3 text-xs text-muted-foreground">
              Arraste a marca sobre a prévia para posicionar.{" "}
              {wmPonto && <button className="underline" onClick={() => setWmPonto(null)}>voltar à posição padrão</button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Texto da marca d'água</Label>
                <Input value={wmText} onChange={(e) => setWmText(e.target.value)} placeholder="ex.: CÓPIA" disabled={!!wmImage} />
              </div>
              <div>
                <Label>Ou imagem (PNG/JPG)</Label>
                <Input type="file" accept="image/png,image/jpeg" className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-2 file:py-1 file:text-xs file:font-medium file:text-primary" onChange={(e) => setWmImage(e.target.files?.[0] ?? null)} />
              </div>
              <div>
                <Label>Posição</Label>
                <Select value={wmPosicao} onValueChange={(v) => { setWmPosicao(v as ops.PosicaoMarca); setWmPonto(null); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="centro">Centro da página</SelectItem>
                    <SelectItem value="topo">Parte superior</SelectItem>
                    <SelectItem value="rodape">Parte inferior</SelectItem>
                    <SelectItem value="ladrilho">Repetida em toda a página</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Páginas (vazio = todas)</Label>
                <Input value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="ex.: 1, 3-5" />
              </div>
              <div>
                <Label>Opacidade: {Math.round(wmOpacity * 100)}%</Label>
                <Slider value={[wmOpacity * 100]} min={5} max={80} step={5} onValueChange={(v) => setWmOpacity(v[0] / 100)} />
              </div>
              <div>
                <Label>Tamanho: {Math.round(wmEscala * 100)}% da página</Label>
                <Slider value={[wmEscala * 100]} min={10} max={100} step={5} onValueChange={(v) => setWmEscala(v[0] / 100)} />
              </div>
              <div className="sm:col-span-2">
                <Label>Rotação: {wmRotacao}°</Label>
                <Slider value={[wmRotacao]} min={0} max={90} step={15} onValueChange={(v) => setWmRotacao(v[0])} />
              </div>
            </div>
          </div>
        );
      case "senha":
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>O que fazer</Label>
              <Select value={senhaModo} onValueChange={(v) => setSenhaModo(v as typeof senhaModo)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="proteger">Proteger com senha</SelectItem>
                  <SelectItem value="remover">Remover a senha</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{senhaModo === "proteger" ? "Nova senha" : "Senha atual do PDF"}</Label>
              <Input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} />
            </div>
          </div>
        );
      case "reordenar":
        return (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Arraste as miniaturas para a ordem desejada.</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[360px] overflow-y-auto pr-1">
              {order.map((pageIdx, i) => (
                <div
                  key={pageIdx}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => { e.preventDefault(); if (dragIdx !== null && dragIdx !== i) { moverThumb(dragIdx, i); setDragIdx(i); } }}
                  onDragEnd={() => setDragIdx(null)}
                  onClick={() => setPaginaPreview(pageIdx)}
                  className="rounded-lg border bg-card p-1 cursor-grab active:cursor-grabbing hover:border-primary/40"
                >
                  <img src={thumbs[pageIdx]} alt={`Página ${pageIdx + 1}`} className="w-full rounded" />
                  <p className="text-[10px] text-center text-muted-foreground mt-1">
                    {i + 1}ª · pág. {pageIdx + 1}
                  </p>
                </div>
              ))}
              {!thumbs.length && !erroThumbs && Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="aspect-[1/1.41] rounded-lg bg-muted animate-pulse" />
              ))}
              {!thumbs.length && erroThumbs && (
                <p className="col-span-full text-xs text-destructive">Não foi possível mostrar as páginas: {erroThumbs}</p>
              )}
            </div>
          </div>
        );
      case "assinar":
        return (
          <div className="space-y-4">
            <div>
              <Label>Imagem da assinatura (PNG com fundo transparente é o ideal)</Label>
              <Input type="file" accept="image/png,image/jpeg" className="cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-2 file:py-1 file:text-xs file:font-medium file:text-primary" onChange={(e) => setAssinatura(e.target.files?.[0] ?? null)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Página</Label>
                <Input type="number" min={1} value={assPagina}
                  onChange={(e) => { const p = Math.max(1, Number(e.target.value) || 1); setAssPagina(p); setPaginaPreview(p - 1); }} />
              </div>
              <div>
                <Label>Tamanho: {Math.round(assLargura * 100)}% da largura</Label>
                <Slider value={[assLargura * 100]} min={10} max={60} step={1} onValueChange={(v) => setAssLargura(v[0] / 100)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {assinatura ? "Arraste a assinatura na prévia e use o ponto no canto para redimensionar." : "Envie a imagem para posicionar direto na prévia."}
            </p>
            <p className="text-xs text-amber-600">
              Esta ferramenta insere uma imagem de assinatura; ela não cria assinatura digital ICP-Brasil ou Gov.br.
            </p>
          </div>
        );
      case "recortar-img":
        return (
          <div className="space-y-3">
            {imagemUrl && (
              <div className="rounded-xl border bg-muted/20 p-2">
                <img src={imagemUrl} alt="Imagem selecionada" className="mx-auto max-h-[260px] rounded" />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setAbrirRecorte(true)} disabled={!files[0]}>
                <Crop className="h-4 w-4 mr-1.5" /> {imagemEditada ? "Ajustar novamente" : "Abrir editor de recorte"}
              </Button>
              {imagemEditada && (
                <>
                  <Badge variant="secondary" className="rounded-full">recorte aplicado</Badge>
                  <Button size="sm" variant="ghost" onClick={() => setImagemEditada(null)}>Desfazer recorte</Button>
                </>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              No editor você pode recortar, girar, espelhar, dar zoom e escolher a proporção (livre, 1:1, 4:3 ou A4).
              Depois clique em Processar para gerar o arquivo final.
            </p>
          </div>
        );
      default:
        return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool, ranges, dividirModo, grupos, quality, imgFormat, modoWord, angle, posicao, numDe, numInicial, numTamanho,
      numPonto, wmText, wmImage, wmOpacity, wmRotacao, wmEscala, wmPosicao, wmPonto, senha, senhaModo, thumbs, order,
      selecionadas, dragIdx, assinatura, assPagina, assLargura, totalPaginas, imagemUrl, imagemEditada]);

  /* ------------------------------ overlays vivos --------------------------- */
  const overlay = useMemo<((ctx: ContextoOverlay) => React.ReactNode) | undefined>(() => {
    if (!tool) return undefined;
    if (tool.id === "marca-dagua") {
      const ponto = wmPonto ?? {
        x: 0.5,
        y: wmPosicao === "topo" ? 0.18 : wmPosicao === "rodape" ? 0.88 : 0.5,
      };
      // mesma fórmula usada em watermarkPdf, para o preview refletir o PDF final
      const fonte = (px: number) =>
        Math.max(8, Math.min(140, (px * wmEscala * 1.9) / Math.max((wmText || "").length, 5)));
      if (wmPosicao === "ladrilho" && !wmPonto) {
        return ({ largura }: ContextoOverlay) => (
          <div className="pointer-events-none absolute inset-0 flex flex-wrap items-center justify-center gap-6 overflow-hidden">
            {Array.from({ length: 12 }).map((_, i) => (
              <span
                key={i}
                style={{ opacity: wmOpacity, transform: `rotate(-${wmRotacao}deg)`, fontSize: `${fonte(largura) * 0.5}px` }}
                className="font-bold text-muted-foreground"
              >
                {wmImage ? "IMAGEM" : wmText}
              </span>
            ))}
          </div>
        );
      }
      return ({ largura }: ContextoOverlay) => (
        <OverlayArrastavel
          x={ponto.x}
          y={ponto.y}
          largura={wmEscala}
          ancoraCentro
          rotulo="marca d'água"
          onMover={setWmPonto}
          onRedimensionar={(l) => setWmEscala(Math.min(1, l))}
        >
          <div className="flex items-center justify-center" style={{ opacity: wmOpacity, transform: `rotate(-${wmRotacao}deg)` }}>
            {wmImageUrl ? (
              <img src={wmImageUrl} alt="marca d'água" className="w-full" />
            ) : (
              <span className="whitespace-nowrap font-bold text-muted-foreground" style={{ fontSize: `${fonte(largura)}px` }}>
                {wmText}
              </span>
            )}
          </div>
        </OverlayArrastavel>
      );
    }
    if (tool.id === "assinar" && assinaturaUrl) {
      return ({ indice }: { indice: number }) =>
        indice + 1 === assPagina ? (
          <OverlayArrastavel
            x={assX}
            y={assY}
            largura={assLargura}
            rotulo="assinatura"
            onMover={({ x, y }) => { setAssX(x); setAssY(y); }}
            onRedimensionar={(l) => setAssLargura(Math.min(0.6, Math.max(0.1, l)))}
          >
            <img src={assinaturaUrl} alt="assinatura" className="w-full" />
          </OverlayArrastavel>
        ) : null;
    }
    if (tool.id === "numerar") {
      const ponto = numPonto ?? { x: posicao.endsWith("direita") ? 0.9 : posicao.endsWith("esquerda") ? 0.1 : 0.5, y: posicao.startsWith("topo") ? 0.05 : 0.955 };
      return ({ indice }: { indice: number }) =>
        indice + 1 >= numDe ? (
          <OverlayArrastavel x={ponto.x} y={ponto.y} ancoraCentro rotulo="número" onMover={setNumPonto}>
            <span className="whitespace-nowrap rounded bg-background/70 px-1 text-muted-foreground" style={{ fontSize: `${numTamanho}px` }}>
              {numInicial + Math.max(0, indice + 1 - numDe)} / {numInicial + Math.max(0, (totalPaginas || 1) - numDe)}
            </span>
          </OverlayArrastavel>
        ) : null;
    }
    return undefined;
  }, [tool, wmPonto, wmPosicao, wmEscala, wmOpacity, wmRotacao, wmText, wmImage, wmImageUrl,
      assinaturaUrl, assX, assY, assLargura, assPagina, numPonto, posicao, numDe, numInicial, numTamanho, totalPaginas]);

  const listaFiltrada = TOOLS.filter((t) =>
    `${t.nome} ${t.descricao}`.toLowerCase().includes(busca.trim().toLowerCase()));

  /* ------------------------------- galeria -------------------------------- */
  if (!tool) {
    return (
      <ModulePage
        title="RotaDoc"
        description="Central de ferramentas de PDF do escritório. Tudo acontece no seu computador — nenhum arquivo é enviado para a internet."
        icon={Wrench}
      >
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            <Link to="/documentos/rotadoc/editar" className="block">
              <Card className="h-full rounded-2xl border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent transition-colors hover:border-primary/60">
                <CardContent className="p-6 flex gap-4 items-start">
                  <div className="rounded-xl bg-primary/15 p-3 shrink-0">
                    <PencilRuler className="h-6 w-6 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-lg">Editar PDF</h3>
                      <Badge className="rounded-full">novo</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      Edite páginas e conteúdo do PDF em um único ambiente: texto, imagens, formas,
                      assinatura, marca d'água, numeração e reorganização.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/documentos/rotadoc/marcar-cliente" className="block">
              <Card className="h-full rounded-2xl transition-colors hover:border-primary/50">
                <CardContent className="p-6 flex gap-4 items-start">
                  <div className="rounded-xl bg-muted/60 p-3 shrink-0">
                    <ShieldCheck className="h-6 w-6 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-lg">Marcar documento do cliente</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Marca de origem com marca d'água em ladrilho, rodapé com hash e QR de verificação antes de juntar aos autos.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>

            <Link to="/documentos/rotadoc/processar" className="block">
              <Card className="h-full rounded-2xl transition-colors hover:border-primary/50">
                <CardContent className="p-6 flex gap-4 items-start">
                  <div className="rounded-xl bg-muted/60 p-3 shrink-0">
                    <Wrench className="h-6 w-6 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-lg">Processar em lote</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                      Envie vários arquivos de uma vez para converter, recortar e organizar em sequência.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </div>


          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar ferramenta…" className="pl-9" />
          </div>

          {GRUPOS.map((g) => {
            const itens = listaFiltrada.filter((t) => t.grupo === g.id);
            if (!itens.length) return null;
            return (
              <div key={g.id} className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{g.titulo}</h3>
                  <p className="text-xs text-muted-foreground">{g.descricao}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {itens.map((t) => (
                    <Card
                      key={t.id}
                      onClick={() => { reset(); setTool(t); }}
                      className="cursor-pointer rounded-2xl transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md"
                    >
                      <CardContent className="p-4 flex gap-3 items-start">
                        <div className="rounded-xl bg-muted/60 p-2.5 shrink-0">
                          <t.icon className={`h-5 w-5 ${t.cor}`} />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-medium leading-tight">{t.nome}</h4>
                          <p className="text-xs text-muted-foreground mt-1">{t.descricao}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}
          {!listaFiltrada.length && (
            <p className="text-sm text-muted-foreground">Nenhuma ferramenta encontrada para “{busca}”.</p>
          )}
        </div>
      </ModulePage>
    );
  }

  /* ------------------------------- workspace ------------------------------- */
  const mostrarPreviewEntrada = !!arquivoBase && !SEM_PREVIEW_ENTRADA.includes(tool.id) && !infoBase?.erro;
  const primeiro = results[0];

  return (
    <ModulePage
      title="RotaDoc"
      description="Central de ferramentas de PDF do escritório. Tudo acontece no seu computador."
      icon={Wrench}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => { reset(); setTool(null); }}>
            <ArrowLeft className="h-4 w-4 mr-1.5" /> Ferramentas
          </Button>
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-muted/60 p-2.5"><tool.icon className={`h-5 w-5 ${tool.cor}`} /></div>
            <div>
              <h2 className="font-semibold leading-tight">{tool.nome}</h2>
              <p className="text-xs text-muted-foreground">{tool.descricao}</p>
            </div>
          </div>
        </div>

        {/* Isolamento por ferramenta: uma falha aqui nunca derruba o menu do RotaDoc.
            A key reinicia a barreira ao trocar de ferramenta. */}
        <ErrorBoundary key={tool.id}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] items-start">
          {/* Coluna de trabalho */}
          <div className="space-y-4">
            {!files.length ? (
              <div
                onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
                onDragOver={(e) => e.preventDefault()}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); void addFiles(Array.from(e.dataTransfer.files)); }}
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                  dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 bg-muted/20"
                }`}
              >
                <div className="mx-auto mb-3 w-fit rounded-2xl bg-background p-3 shadow-sm">
                  <Upload className="h-6 w-6 text-primary" />
                </div>
                <p className="font-medium">Arraste {tool.multiple ? "os arquivos" : "o arquivo"} aqui</p>
                <p className="text-xs text-muted-foreground mb-4">Até {formatarBytes(MAX_FILE_BYTES)} por arquivo</p>
                <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                  Selecionar {tool.multiple ? "arquivos" : "arquivo"}
                </Button>
              </div>
            ) : (
              <Card className="rounded-2xl">
                <CardContent className="p-3 space-y-2">
                  {files.map((f, i) => {
                    const info = infos[`${f.name}-${f.size}`];
                    return (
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
                        className={`flex items-center justify-between gap-3 rounded-xl border bg-card p-2.5 ${tool.multiple ? "cursor-grab" : ""}`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{f.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatarBytes(f.size)}
                            {info?.paginas ? ` · ${info.paginas} página${info.paginas > 1 ? "s" : ""}` : ""}
                            {info?.protegido ? " · protegido por senha" : ""}
                          </p>
                          {info?.erro && (
                            <p className="text-xs text-destructive flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="h-3 w-3" /> {info.erro}
                            </p>
                          )}
                        </div>
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setFiles((p) => p.filter((_, x) => x !== i))}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                  <div className="flex gap-2 pt-1">
                    <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
                      {tool.multiple ? "Adicionar arquivos" : "Trocar arquivo"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={reset}>Limpar</Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <input
              ref={inputRef}
              type="file"
              accept={tool.accept}
              multiple={tool.multiple}
              className="hidden"
              onChange={(e) => { if (e.target.files) void addFiles(Array.from(e.target.files)); e.target.value = ""; }}
            />

            {files.length > 0 && opcoes && (
              <Card className="rounded-2xl">
                <CardContent className="p-4 space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Configurações</p>
                  <ErrorBoundary>{opcoes}</ErrorBoundary>
                </CardContent>
              </Card>
            )}


            {busy && (
              <Card className="rounded-2xl border-primary/40">
                <CardContent className="p-4 space-y-2">
                  <Progress value={pct} className="h-2" />
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{etapa || `${Math.round(pct)}% concluído`}</span>
                    <span className="font-medium shrink-0">
                      {textoTempoRestante(inicioMs > 0 ? agora - inicioMs : 0, Math.min(pct / 100, 1))}
                    </span>
                  </div>
                  <Button variant="outline" size="sm" className="w-full" onClick={cancelar}>
                    <X className="h-4 w-4 mr-1.5" /> Cancelar processamento
                  </Button>
                  <p className="text-[11px] text-muted-foreground">
                    Pode cancelar sem medo: o arquivo original nunca é alterado.
                  </p>
                </CardContent>
              </Card>
            )}

            <div className="flex flex-wrap gap-2">
              <Button size="lg" className="flex-1 min-w-[180px]" disabled={!files.length || busy} onClick={executar}>
                {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                {busy ? "Processando…" : results.length ? "Processar novamente" : "Processar"}
              </Button>
              {results.length > 0 && primeiro && (
                <Button size="lg" variant="secondary" onClick={() => saveAs(primeiro.blob, primeiro.name)}>
                  <Download className="h-4 w-4 mr-1.5" /> Baixar resultado
                </Button>
              )}
            </div>
          </div>

          {/* Coluna de prévia */}
          <div className="space-y-4 xl:sticky xl:top-4">
            {mostrarPreviewEntrada ? (
              <ErrorBoundary>
                <PdfPreview
                  arquivo={arquivoBase}
                  titulo={results.length ? "Arquivo original" : "Prévia do arquivo"}
                  paginaAtual={paginaPreview}
                  onPaginaChange={setPaginaPreview}
                  overlay={overlay}
                  onClicarPagina={tool.id === "numerar" ? (rel) => setNumPonto(rel) : undefined}
                  rotacaoVisual={
                    tool.id === "girar"
                      ? (i) => (!selecionadas.length || selecionadas.includes(i) ? parseInt(angle, 10) : 0)
                      : undefined
                  }
                  rodapeMiniatura={
                    tool.id === "reordenar"
                      ? (i) => `pos. ${order.indexOf(i) + 1}`
                      : undefined
                  }
                  altura="h-[560px]"
                />
              </ErrorBoundary>
            ) : (

              <div className="rounded-2xl border bg-muted/20 h-[240px] flex flex-col items-center justify-center gap-2 text-center px-6">
                <Eye className="h-6 w-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {files.length
                    ? tool.id === "recortar-img"
                      ? "A imagem aparece nas configurações ao lado — use o editor de recorte para ajustar."
                      : "Este formato não tem prévia antes da conversão — o resultado será exibido lado a lado."
                    : "Selecione um arquivo para ver a prévia das páginas."}
                </p>
              </div>
            )}

            {results.length > 0 && primeiro && (
              <Card className="rounded-2xl border-emerald-500/40">
                <CardContent className="p-4 space-y-4">
                  <div className="flex items-center gap-2 flex-wrap text-emerald-600">
                    <CheckCircle2 className="h-5 w-5" />
                    <p className="font-semibold">Arquivo gerado</p>
                    {duracaoMs > 0 && <span className="text-xs text-muted-foreground">{textoConcluidoEm(duracaoMs)}</span>}
                  </div>

                  <ErrorBoundary>
                    <ComparativoResultado
                      original={files.length === 1 ? files[0] : null}
                      resultadoNome={primeiro.name}
                      resultadoBlob={primeiro.blob}
                    />
                  </ErrorBoundary>

                  <Separator />

                  <div className="space-y-2">
                    {results.map((r, i) => (
                      <div key={i} className="flex items-center justify-between gap-3 rounded-xl border p-2.5">
                        <div className="min-w-0">
                          <p className="text-sm truncate">{r.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {r.bytesOriginal
                              ? `${formatarBytes(r.bytesOriginal)} → ${formatarBytes(r.blob.size)} (${Math.max(0, Math.round((1 - r.blob.size / r.bytesOriginal) * 100))}% menor)`
                              : formatarBytes(r.blob.size)}
                          </p>
                          {r.nota && <p className="text-xs text-muted-foreground mt-0.5">{r.nota}</p>}
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <Button size="sm" variant="ghost" onClick={() => setPrevia({ name: r.name, blob: r.blob })}>
                            <Eye className="h-4 w-4 mr-1.5" /> Ampliar
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => saveAs(r.blob, r.name)}>
                            <Download className="h-4 w-4 mr-1.5" /> Baixar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {results.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={baixarZip} disabled={zipando}>
                        {zipando ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <FileArchive className="h-4 w-4 mr-1.5" />}
                        Baixar tudo em ZIP
                      </Button>
                      <Button variant="outline" onClick={() => results.forEach((r) => saveAs(r.blob, r.name))}>
                        Baixar separados
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
        </ErrorBoundary>
      </div>

      <ResultadoPreviewDialog
        alvo={previa}
        onClose={() => setPrevia(null)}
        onDownload={(a) => a.blob && saveAs(a.blob, a.name)}
      />

      {tool.id === "recortar-img" && files[0] && (
        <ErrorBoundary>
        <ImageCropEditor
          file={imagemEditada ?? files[0]}
          isOpen={abrirRecorte}
          onClose={() => setAbrirRecorte(false)}
          onSave={(editado) => {
            const base = ops.baseName(files[0].name);
            setImagemEditada(new File([editado], `${base}-recortado.jpg`, { type: "image/jpeg" }));
            setResults([]);
            setAbrirRecorte(false);
            toast.success("Recorte aplicado. Clique em Processar para gerar o arquivo.");
          }}
        />
        </ErrorBoundary>
      )}

      <AlertDialog open={Boolean(confirmacao)} onOpenChange={(aberto) => { if (!aberto) setConfirmacao(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>O resultado ficou diferente do original</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacao?.find((r) => r.avisoFidelidade)?.avisoFidelidade}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setConfirmacao(null); setPct(0); }}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmacao) {
                  setResults(confirmacao);
                  toast.success("Arquivo liberado. Confira antes de baixar.");
                }
                setConfirmacao(null);
              }}
            >
              Sim, usar assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
