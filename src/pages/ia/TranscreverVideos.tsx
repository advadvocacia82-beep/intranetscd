import { useEffect, useRef, useState } from "react";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";

import ModulePage from "@/components/layout/ModulePage";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { criarAtaDeTranscricao } from "@/lib/atasCriar";
import { exportHumanizadoPdf, exportHumanizadoWord, stampFileName } from "@/lib/humanizador-utils";
import {
  countWords,
  formatBytes,
  formatDuration,
  getMediaDuration,
} from "@/lib/mediaAudio";
import {
  cancelarTranscricao,
  iniciarTranscricao,
  servidorMidiaOnline,
  tentarNovamente,
  reprocessarParte,
  pausarTranscricao,
  continuarTranscricao,
  carregarPartes,
  formatarVelocidade,
  type JobRow,
  type ParteJob,
  type PartePersistida,
} from "@/lib/transcricaoJob";

import {
  Copy,
  Trash2,
  Upload,
  Loader2,
  History,
  FileText,
  FileType2,
  FileVideo,
  Download,
  Wand2,
  Settings2,
  X,
  Clock,
  Mic,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
const MAX_SECONDS = 4 * 60 * 60; // 4 horas
const MAX_PARTES = 1; // um único arquivo: a divisão é automática
const ACCEPT =
  ".mp4,.mov,.avi,.mkv,.webm,.mpeg,.mpg,.mp3,.wav,.m4a,.aac,.ogg,video/*,audio/*";

const TS_OPTIONS = [
  { v: "nenhum", l: "Sem horários" },
  { v: "fala", l: "Horário a cada fala" },
  { v: "minuto", l: "Horário a cada minuto" },
];

const POS_ACOES = [
  { v: "corrigir_portugues", l: "Corrigir português" },
  { v: "pontuacao", l: "Melhorar pontuação" },
  { v: "remover_repeticoes", l: "Remover repetições" },
  { v: "organizar_interlocutor", l: "Organizar por interlocutor" },
  { v: "resumo", l: "Criar resumo" },
  { v: "ata", l: "Criar ata da audiência" },
  { v: "decisoes", l: "Destacar decisões do juiz" },
  { v: "depoimentos", l: "Destacar depoimentos" },
  { v: "perguntas", l: "Destacar perguntas" },
  { v: "respostas", l: "Destacar respostas" },
  { v: "relatorio", l: "Gerar relatório jurídico" },
];

const SUGESTOES = [
  "Identifique cada participante.",
  "Coloque timestamps.",
  "Gere ata da audiência.",
  "Corrija erros de português.",
  "Ignore pausas.",
  "Destaque perguntas e respostas.",
  "Organize por interlocutor.",
];

type HistItem = {
  id: string;
  arquivo_nome: string;
  arquivo_tamanho: number | null;
  duracao_segundos: number | null;
  tempo_processamento_segundos: number | null;
  palavras: number | null;
  modelo: string | null;
  status: string;
  transcricao: string;
  created_at: string;
  arquivo_original_path?: string | null;
  transcricao_literal?: string | null;
  transcricao_revisada?: string | null;
  segmentos?: { inicio: number; fim: number; texto: string }[] | null;
};

function srtTempo(t: number) {
  const ms = Math.max(0, Math.round(t * 1000));
  const pad = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor((ms % 3600000) / 60000))}:${pad(
    Math.floor((ms % 60000) / 1000)
  )},${pad(ms % 1000, 3)}`;
}

function gerarSrt(segs: { inicio: number; fim: number; texto: string }[]) {
  return segs
    .map((s, i) => `${i + 1}\n${srtTempo(s.inicio)} --> ${srtTempo(s.fim)}\n${s.texto}\n`)
    .join("\n");
}

function hhmmss(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export default function TranscreverVideos() {
  const [files, setFiles] = useState<File[]>([]);
  const [duracoes, setDuracoes] = useState<number[]>([]);
  const modoPartes = false; // o arquivo é único: a divisão em partes é automática
  const [instrucoes, setInstrucoes] = useState("");
  const [timestamps, setTimestamps] = useState("nenhum");
  const [transcricao, setTranscricao] = useState("");
  const [modelo, setModelo] = useState<string | null>(null);
  const [fase, setFase] = useState<string | null>(null);
  const [progresso, setProgresso] = useState(0);
  const [rodando, setRodando] = useState(false);
  const [posLoading, setPosLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [historico, setHistorico] = useState<HistItem[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [erroJob, setErroJob] = useState<string | null>(null);
  const [partesJob, setPartesJob] = useState<ParteJob[]>([]);
  const [inicioJob, setInicioJob] = useState<number | null>(null);
  const [partesDetalhe, setPartesDetalhe] = useState<PartePersistida[]>([]);
  const [pausado, setPausado] = useState(false);
  const [totalJob, setTotalJob] = useState(0);
  const [originalPath, setOriginalPath] = useState<string | null>(null);
  const [literal, setLiteral] = useState<string | null>(null);
  const [revisada, setRevisada] = useState<string | null>(null);
  const [segmentosHist, setSegmentosHist] = useState<{ inicio: number; fim: number; texto: string }[]>([]);
  const [servidorOnline, setServidorOnline] = useState<boolean | null>(null);
  const [envio, setEnvio] = useState<{
    parte: number;
    total: number;
    pct: number;
    velocidade: number;
    restanteSegundos: number;
  } | null>(null);

  const duracaoTotal = duracoes.reduce((s, d) => s + (d || 0), 0);
  const tamanhoTotal = files.reduce((s, f) => s + f.size, 0);

  // Progresso por trecho e tempo restante estimado
  const trechosFeitos = partesDetalhe.length
    ? partesDetalhe.filter((p) => p.status === "concluida").length
    : partesJob.filter((p) => typeof p.texto === "string").length;
  const trechosTotal = Math.max(partesDetalhe.length, totalJob, partesJob.length);
  const restanteSegundos =
    inicioJob && trechosFeitos > 0 && trechosTotal > trechosFeitos
      ? Math.round(
          ((Date.now() - inicioJob) / 1000 / trechosFeitos) * (trechosTotal - trechosFeitos)
        )
      : null;

  /** Progresso de uma das partes do vídeo (arquivo enviado). */
  const progressoDaParte = (ordem: number) => {
    const doArquivo = partesJob.filter((p) => (p.arquivoOrdem ?? 1) === ordem);
    if (!doArquivo.length) return null;
    const prontos = doArquivo.filter((p) => typeof p.texto === "string").length;
    return { prontos, total: doArquivo.length, pct: Math.round((prontos / doArquivo.length) * 100) };
  };


  useEffect(() => {
    servidorMidiaOnline().then(setServidorOnline).catch(() => setServidorOnline(false));
  }, []);

  const carregarHistorico = async () => {
    const { data } = await supabase
      .from("transcricoes_historico")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (data) setHistorico(data as unknown as HistItem[]);
  };
  useEffect(() => {
    carregarHistorico();
  }, []);

  // Se o usuário fechou a página, ao voltar encontra o trabalho em andamento.
  useEffect(() => {
    let ativo = true;
    (async () => {
      const { data } = await supabase
        .from("transcricao_jobs")
        .select("id,status,arquivo_nome")
        .in("status", ["extraindo_audio", "enviando", "transcrevendo", "organizando", "pausado", "erro"])
        .order("created_at", { ascending: false })
        .limit(1);
      const job = data?.[0];
      if (!ativo || !job) return;
      setJobId(job.id as string);
      setInicioJob(Date.now());
      if (job.status !== "erro" && job.status !== "pausado") setRodando(true);
      toast({
        title: "Transcrição em andamento",
        description: `${job.arquivo_nome} — acompanhando de onde parou.`,
      });
    })();
    return () => {
      ativo = false;
    };
  }, []);

  /** Ordena por nome de forma natural: parte1, parte2, parte10 (e não parte1, parte10, parte2). */
  const ordenarNatural = (lista: File[]) =>
    [...lista].sort((a, b) =>
      a.name.localeCompare(b.name, "pt-BR", { numeric: true, sensitivity: "base" })
    );

  const aceitarArquivos = async (novos: File[]) => {
    if (!novos.length) return;
    const limite = modoPartes ? MAX_PARTES : 1;
    // Um arquivo por vez: escolher outro substitui o anterior (em vez de bloquear).
    const atuais = modoPartes && MAX_PARTES > 1 ? files : [];
    const atuaisDur = modoPartes && MAX_PARTES > 1 ? duracoes : [];

    const aceitos: File[] = [];
    const dur: number[] = [];
    for (const f of novos.slice(0, limite - atuais.length)) {
      if (f.size > MAX_BYTES) {
        toast({ title: "Arquivo muito grande", description: `${f.name}: limite de 2 GB.`, variant: "destructive" });
        continue;
      }
      const d = await getMediaDuration(f);
      if (d > MAX_SECONDS) {
        toast({
          title: "Duração acima do limite",
          description: `${f.name}: o limite é de 3 horas por arquivo.`,
          variant: "destructive",
        });
        continue;
      }
      if (atuais.some((x) => x.name === f.name && x.size === f.size)) continue;
      aceitos.push(f);
      dur.push(d);
    }
    if (!aceitos.length) return;

    // Em modo de partes, a ordem é definida pelo nome do arquivo e pode ser ajustada na tela.
    const juntos = [...atuais, ...aceitos];
    const juntosDur = [...atuaisDur, ...dur];
    if (modoPartes && aceitos.length > 1 && atuais.length === 0) {
      const ordenados = ordenarNatural(juntos);
      setFiles(ordenados);
      setDuracoes(ordenados.map((f) => juntosDur[juntos.indexOf(f)]));
    } else {
      setFiles(juntos);
      setDuracoes(juntosDur);
    }
    setTranscricao("");
    setModelo(null);
  };

  const moverParte = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= files.length) return;
    const f = [...files];
    const d = [...duracoes];
    [f[i], f[j]] = [f[j], f[i]];
    [d[i], d[j]] = [d[j], d[i]];
    setFiles(f);
    setDuracoes(d);
  };

  const removerParte = (i: number) => {
    setFiles(files.filter((_, x) => x !== i));
    setDuracoes(duracoes.filter((_, x) => x !== i));
  };

  const limpar = () => {
    setFiles([]);
    setDuracoes([]);
    setTranscricao("");
    setInstrucoes("");
    setModelo(null);
    setProgresso(0);
    setFase(null);
    setJobId(null);
    setErroJob(null);
    setPartesJob([]);
    setInicioJob(null);
  };

  // Acompanha o trabalho em tempo real (com consulta periódica de segurança)
  useEffect(() => {
    if (!jobId) return;
    let ativo = true;

    const aplicar = (job: JobRow) => {
      if (!ativo) return;
      setProgresso(job.progresso ?? 0);
      setFase(job.etapa_msg ?? null);
      if (job.transcricao) setTranscricao(job.transcricao);
      if (job.modelo) setModelo(job.modelo);
      if (Array.isArray(job.partes)) setPartesJob(job.partes as ParteJob[]);
      setPausado(Boolean(job.pausado));
      setTotalJob(Number(job.total_partes) || 0);
      if (job.processador === "servidor" && job.arquivo_path) setOriginalPath(job.arquivo_path);
      if (job.transcricao_literal) setLiteral(job.transcricao_literal);
      setRevisada(job.transcricao_revisada ?? null);

      if (job.status === "concluido") {
        setRodando(false);
        setFase(null);
        carregarHistorico();
        toast({
          title: "Transcrição concluída",
          description: `${countWords(job.transcricao ?? "")} palavras.`,
        });
        setJobId(null);
      } else if (job.status === "erro") {
        setRodando(false);
        setErroJob(job.erro ?? "Erro desconhecido");
        setFase(null);
        toast({
          title: "Falha na transcrição",
          description: job.erro ?? "Erro desconhecido",
          variant: "destructive",
        });
      } else if (job.status === "cancelado") {
        setRodando(false);
        setFase(null);
        setProgresso(0);
        setJobId(null);
        toast({ title: "Transcrição cancelada" });
      } else if (job.status === "pausado") {
        setRodando(false);
        setFase("Pausado");
      } else {
        setRodando(true);
      }
    };

    const consultar = async () => {
      const { data } = await supabase
        .from("transcricao_jobs")
        .select(
          "id,status,progresso,etapa_msg,transcricao,modelo,erro,total_partes,parte_atual,tempos,partes,pausado,fase,processador,arquivo_path,transcricao_literal,transcricao_revisada"
        )
        .eq("id", jobId)
        .maybeSingle();
      if (data) aplicar(data as unknown as JobRow);
      setPartesDetalhe(await carregarPartes(jobId));
    };

    const canal = supabase
      .channel(`transcricao-job-${jobId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "transcricao_jobs", filter: `id=eq.${jobId}` },
        (payload) => aplicar(payload.new as unknown as JobRow)
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "transcricao_partes", filter: `job_id=eq.${jobId}` },
        async () => {
          if (ativo) setPartesDetalhe(await carregarPartes(jobId));
        }
      )
      .subscribe();

    consultar();
    const timer = setInterval(consultar, 5000);

    return () => {
      ativo = false;
      clearInterval(timer);
      supabase.removeChannel(canal);
    };
  }, [jobId]);


  const transcrever = async () => {
    if (!files.length) return;
    setRodando(true);
    setTranscricao("");
    setErroJob(null);
    setPartesJob([]);
    setProgresso(3);
    setInicioJob(Date.now());
    setFase("Preparando o envio");
    try {
      const id = await iniciarTranscricao(files[0], {
        instrucoes,
        timestamps,
        duracao: duracaoTotal,
        duracoes,
        onEtapa: (msg, p) => {
          setFase(msg);
          setProgresso(p);
        },
        onEnvio: (p) => setEnvio(p),
        onJobCriado: (id) => setJobId(id),
      });
      setJobId(id);
      setEnvio(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro desconhecido";
      setRodando(false);
      setFase(null);
      setProgresso(0);
      setErroJob(msg);

      toast({
        title: "Falha na transcrição",
        description: msg,
        variant: "destructive",
      });
    }
  };

  const cancelar = async () => {
    if (!jobId) return;
    await cancelarTranscricao(jobId);
    setFase("Cancelando...");
  };

  const retentar = async () => {
    if (!jobId) return;
    setErroJob(null);
    setRodando(true);
    setFase("Retomando a transcrição");
    await tentarNovamente(jobId);
  };


  const posProcessar = async (acao: string, label: string) => {
    if (!transcricao.trim()) return;
    setPosLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("transcricao-pos-processar", {
        body: { texto: transcricao, acao, instrucoes, timestamps },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setTranscricao((data as any).resultado);
      setModelo((data as any)?.modelo ?? modelo);
      toast({ title: label, description: "Texto atualizado." });
    } catch (e: any) {
      toast({ title: "Falha no processamento", description: e?.message, variant: "destructive" });
    } finally {
      setPosLoading(false);
    }
  };

  const [enviandoAta, setEnviandoAta] = useState(false);
  const transformarEmAta = async () => {
    if (!transcricao.trim()) return;
    setEnviandoAta(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const nome = files[0]?.name?.replace(/\.[^.]+$/, "") || "Reunião transcrita";
      await criarAtaDeTranscricao({
        texto: transcricao,
        titulo: nome,
        origem: "transcricao",
        transcricaoJobId: jobId,
        duracaoSegundos: duracaoTotal ? Math.round(duracaoTotal) : null,
        userId: user?.id ?? null,
      });
      toast({ title: "Ata criada", description: "Ela já está em Documentos → Atas de Reunião." });
    } catch (e: any) {
      toast({ title: "Não foi possível criar a ata", description: await getEdgeFunctionErrorMessage(e, e?.message || "Erro"), variant: "destructive" });
    } finally {
      setEnviandoAta(false);
    }
  };

  const copiar = () => {
    navigator.clipboard.writeText(transcricao);
    toast({ title: "Copiado para a área de transferência" });
  };

  const segmentosAtuais = partesDetalhe.some((p) => p.segmentos?.length)
    ? partesDetalhe.flatMap((p) => p.segmentos ?? [])
    : segmentosHist;

  const baixarSrt = () => {
    const blob = new Blob([gerarSrt(segmentosAtuais)], { type: "application/x-subrip;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = stampFileName("legenda", "srt");
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const baixarOriginal = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("transcricoes-temp")
      .createSignedUrl(path, 3600, { download: true });
    if (error || !data) {
      toast({ title: "Vídeo original indisponível", description: error?.message, variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const baixar = (ext: "txt" | "md") => {
    const blob = new Blob([transcricao], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = stampFileName("transcricao", ext);
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const chipClass =
    "h-9 w-auto min-w-[170px] gap-1.5 rounded-full border border-border/70 bg-background/60 backdrop-blur px-3 text-sm shadow-none hover:bg-background transition-colors";

  return (
    <ModulePage
      title="Transcrever Vídeos"
      description="Envie vídeos ou áudios de audiências e receba a transcrição limpa, com ata, resumo e exportação."
      icon={FileVideo}
    >
      <Tabs defaultValue="editor" className="w-full">
        <TabsList className="bg-muted/60 backdrop-blur border border-border/60 p-1 rounded-full">
          <TabsTrigger value="editor" className="rounded-full data-[state=active]:shadow-sm px-4">
            <Mic className="w-4 h-4 mr-2" /> Transcrever
          </TabsTrigger>
          <TabsTrigger value="historico" className="rounded-full data-[state=active]:shadow-sm px-4">
            <History className="w-4 h-4 mr-2" /> Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="editor" className="space-y-4 mt-4">
          {/* Toolbar */}
          <Card className="p-3 border-border/60 bg-gradient-to-r from-primary/5 via-background to-background shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 pr-1 text-xs font-medium text-muted-foreground">
                <Settings2 className="w-3.5 h-3.5" /> Configurações
              </div>
              <Select value={timestamps} onValueChange={setTimestamps}>
                <SelectTrigger className={chipClass}>
                  <span className="text-xs text-muted-foreground">Horários:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TS_OPTIONS.map((o) => (
                    <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {modelo && (
                <Badge
                  variant="outline"
                  className="ml-auto text-[10px] font-normal gap-1 rounded-full border-primary/30 bg-primary/5 text-primary"
                >
                  <Wand2 className="w-3 h-3" /> {modelo}
                </Badge>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Painel esquerdo */}
            <Card className="p-4 space-y-3 shadow-sm border-border/60 rounded-2xl">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                  <FileVideo className="w-4 h-4 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm leading-tight">Envie um vídeo ou áudio</h3>
                  <p className="text-[11px] text-muted-foreground">
                    MP4, MOV, AVI, MKV, WEBM, MPEG, MP3, WAV, M4A, AAC, OGG — até 2 GB / 4 horas.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                <p className="text-sm font-medium">Envie um vídeo ou áudio de até 4 horas</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  O sistema fará os cortes automaticamente, transcreverá as partes em paralelo e
                  entregará uma transcrição completa.
                </p>
                {servidorOnline === true && (
                  <p className="text-[11px] mt-1.5 text-muted-foreground">
                    Servidor de mídia ativo: depois que o envio terminar, pode fechar a página.
                  </p>
                )}
                {servidorOnline === false && (
                  <p className="text-xs mt-1.5 font-semibold text-destructive">
                    Servidor de mídia indisponível. Não é possível iniciar novas transcrições agora.
                  </p>
                )}
                <p className="text-[11px] mt-1.5 text-muted-foreground">
                  {timestamps === "nenhum"
                    ? "Modelo: OpenAI gpt-4o-transcribe (mais preciso)."
                    : "Com horários, é usado o whisper-1 (único que devolve horários), um pouco menos preciso."}
                </p>
              </div>

              {files.length ? (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3">
                  {files.map((f, i) => {
                    const pp = modoPartes ? progressoDaParte(i + 1) : null;
                    return (
                      <div key={`${f.name}-${f.size}-${i}`} className="space-y-1.5">
                        <div className="flex items-start gap-3">
                          <FileVideo className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate">
                              {modoPartes && <span className="text-primary">Parte {i + 1} · </span>}
                              {f.name}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatBytes(f.size)} ·{" "}
                              {duracoes[i] ? formatDuration(duracoes[i]) : "duração indisponível"}
                              {pp ? ` · ${pp.prontos}/${pp.total} trechos (${pp.pct}%)` : ""}
                            </p>
                          </div>
                          {modoPartes && files.length > 1 && (
                            <div className="flex flex-col">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-6"
                                onClick={() => moverParte(i, -1)}
                                disabled={rodando || i === 0}
                                aria-label="Mover parte para cima"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-5 w-6"
                                onClick={() => moverParte(i, 1)}
                                disabled={rodando || i === files.length - 1}
                                aria-label="Mover parte para baixo"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => (modoPartes ? removerParte(i) : limpar())}
                            disabled={rodando}
                            aria-label="Remover arquivo"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                        {pp && <Progress value={pp.pct} className="h-1" />}
                      </div>
                    );
                  })}

                  {modoPartes && (
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
                      <p className="text-[11px] text-muted-foreground">
                        {files.length} de {MAX_PARTES} partes · {formatBytes(tamanhoTotal)}
                        {duracaoTotal ? ` · ${formatDuration(duracaoTotal)} no total` : ""}
                      </p>
                      {files.length < MAX_PARTES && !rodando && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[11px]"
                          onClick={() => document.getElementById("transcricao-upload")?.click()}
                        >
                          Adicionar parte
                        </Button>
                      )}
                    </div>
                  )}

                  {(rodando || progresso > 0) && (
                    <div className="space-y-1">
                      <Progress value={progresso} className="h-1.5" />
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" /> {fase ?? "Processando"}{" "}
                        {progresso}%
                        {trechosTotal > 0 ? ` · ${trechosFeitos}/${trechosTotal} partes` : ""}
                        {restanteSegundos ? ` · faltam ~${formatDuration(restanteSegundos)}` : ""}
                      </p>
                      {envio && (
                        <p className="text-[11px] text-muted-foreground">
                          Enviando parte {envio.parte} — {envio.pct}%
                          {envio.velocidade ? ` · ${formatarVelocidade(envio.velocidade)}` : ""}
                          {envio.restanteSegundos
                            ? ` · faltam ~${formatDuration(envio.restanteSegundos)}`
                            : ""}
                        </p>
                      )}
                      {servidorOnline && jobId && !envio && (
                        <p className="text-[11px] text-muted-foreground">
                          Você pode sair desta página. O processamento continuará em segundo plano.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const lista = Array.from(e.dataTransfer.files ?? []);
                    if (lista.length) aceitarArquivos(modoPartes ? lista : [lista[0]]);
                  }}
                  onClick={() => document.getElementById("transcricao-upload")?.click()}
                  className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50 hover:bg-muted/30"
                  }`}
                >
                  <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">
                    {modoPartes ? "Arraste as partes aqui" : "Arraste o arquivo aqui"}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {modoPartes
                      ? `ou clique para selecionar até ${MAX_PARTES} partes na ordem`
                      : "ou clique para selecionar"}
                  </p>
                </div>
              )}

              <input
                id="transcricao-upload"
                type="file"
                accept={ACCEPT}
                multiple={modoPartes}
                className="hidden"
                onChange={(e) => {
                  const lista = Array.from(e.target.files ?? []);
                  if (lista.length) aceitarArquivos(modoPartes ? lista : [lista[0]]);
                  e.target.value = "";
                }}
              />

              {partesDetalhe.length > 0 && (
                <div className="rounded-xl border border-border/60 divide-y divide-border/50">
                  <div className="px-3 py-2 text-xs font-medium text-muted-foreground">
                    Partes ({partesDetalhe.filter((p) => p.status === "concluida").length} de{" "}
                    {trechosTotal} concluídas
                    {partesDetalhe.some((p) => p.status === "transcrevendo") &&
                      ` · ${partesDetalhe.filter((p) => p.status === "transcrevendo").length} em processamento`}
                    {partesDetalhe.some((p) => p.status === "erro") &&
                      ` · ${partesDetalhe.filter((p) => p.status === "erro").length} com erro`}
                    )
                  </div>
                  {partesDetalhe.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <span className="text-xs font-medium w-20">Parte {p.indice + 1}</span>
                      <span className="text-[11px] text-muted-foreground">
                        {hhmmss(p.inicio_segundos || 0)}
                        {p.fim_segundos ? ` – ${hhmmss(p.fim_segundos)}` : ""}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] rounded-full ${
                          p.status === "concluida"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : p.status === "erro"
                              ? "border-destructive/30 bg-destructive/10 text-destructive"
                              : p.status === "transcrevendo"
                                ? "border-primary/30 bg-primary/10 text-primary"
                                : ""
                        }`}
                      >
                        {p.status === "concluida"
                          ? "concluída"
                          : p.status === "transcrevendo"
                            ? "transcrevendo"
                            : p.status === "erro"
                              ? "erro"
                              : "aguardando"}
                      </Badge>
                      <div className="ml-auto flex items-center gap-1">
                        {p.texto && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-[11px]"
                              onClick={() => setTranscricao(p.texto ?? "")}
                            >
                              Ver
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={`Copiar parte ${p.indice + 1}`}
                              onClick={() => {
                                navigator.clipboard.writeText(p.texto ?? "");
                                toast({ title: `Parte ${p.indice + 1} copiada` });
                              }}
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={`Baixar parte ${p.indice + 1}`}
                              onClick={() => {
                                const blob = new Blob([p.texto ?? ""], {
                                  type: "text/plain;charset=utf-8",
                                });
                                const a = document.createElement("a");
                                a.href = URL.createObjectURL(blob);
                                a.download = stampFileName(`transcricao-parte-${p.indice + 1}`, "txt");
                                a.click();
                                URL.revokeObjectURL(a.href);
                              }}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                        {p.status === "erro" && jobId && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px]"
                            onClick={() => reprocessarParte(jobId, p.indice)}
                          >
                            Tentar novamente
                          </Button>
                        )}
                      </div>
                      {p.erro && (
                        <p className="w-full text-[11px] text-destructive">{p.erro}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Instruções (opcional)
                </label>
                <Textarea
                  value={instrucoes}
                  onChange={(e) => setInstrucoes(e.target.value.slice(0, 2000))}
                  placeholder="Ex.: Identifique cada participante e destaque as decisões do juiz."
                  className="min-h-[92px] text-sm resize-none rounded-xl bg-muted/20 border-border/60"
                />
                <div className="flex flex-wrap gap-1.5">
                  {SUGESTOES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() =>
                        setInstrucoes((prev) => (prev ? `${prev} ${s}` : s).slice(0, 2000))
                      }
                      className="text-[11px] px-2.5 py-1 rounded-full border border-border/70 bg-background/60 hover:bg-muted transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button variant="outline" size="sm" asChild>
                  <label htmlFor="transcricao-upload" className="cursor-pointer">
                    <Upload className="w-4 h-4 mr-1.5" /> Enviar
                  </label>
                </Button>
                <Button variant="ghost" size="sm" onClick={limpar} disabled={rodando || !files.length}>
                  <Trash2 className="w-4 h-4 mr-1.5" /> Limpar
                </Button>
                {rodando || (jobId && pausado) ? (
                  <>
                    {jobId && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="ml-auto"
                        onClick={async () => {
                          if (pausado) {
                            await continuarTranscricao(jobId);
                            setPausado(false);
                            setRodando(true);
                          } else {
                            await pausarTranscricao(jobId);
                            setPausado(true);
                          }
                        }}
                      >
                        {pausado ? "Continuar" : "Pausar"}
                      </Button>
                    )}
                    <Button size="sm" variant="destructive" onClick={cancelar}>
                      <X className="w-4 h-4 mr-1.5" /> Cancelar
                    </Button>
                  </>
                ) : erroJob && jobId ? (
                  <Button size="sm" className="ml-auto shadow-sm" onClick={retentar}>
                    <Wand2 className="w-4 h-4 mr-1.5" /> Tentar novamente
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="ml-auto shadow-sm"
                    onClick={transcrever}
                    disabled={!files.length || servidorOnline !== true}
                  >
                    <Mic className="w-4 h-4 mr-1.5" /> Transcrever
                  </Button>
                )}
              </div>
              {erroJob && (
                <p className="text-[11px] text-destructive">
                  {erroJob} — ao tentar novamente, apenas os trechos que faltam são refeitos; o que
                  já foi transcrito é mantido.
                </p>
              )}
            </Card>

            {/* Painel direito */}
            <Card className="p-4 space-y-3 shadow-sm rounded-2xl border-primary/30 bg-gradient-to-b from-primary/[0.03] to-background">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <FileText className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm leading-tight flex items-center gap-2">
                      Transcrição
                      {transcricao && !rodando && (
                        <Badge
                          variant="outline"
                          className="text-[10px] font-normal rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        >
                          pronta
                        </Badge>
                      )}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Edite livremente antes de copiar ou exportar.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums px-2 py-0.5 rounded-full bg-muted/60">
                  {countWords(transcricao).toLocaleString("pt-BR")} palavras
                </span>
              </div>

              {rodando && (
                <div className="space-y-1">
                  <Progress value={progresso} className="h-1.5" />
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" /> {fase}
                  </p>
                </div>
              )}

              <Textarea
                value={transcricao}
                onChange={(e) => setTranscricao(e.target.value)}
                placeholder="A transcrição aparecerá aqui..."
                className="min-h-[380px] text-[15px] leading-relaxed resize-none rounded-xl bg-muted/20 border-border/60"
              />

              <div className="flex flex-wrap items-center gap-2">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" disabled={!transcricao || posLoading}>
                      {posLoading ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-4 h-4 mr-1.5" />
                      )}
                      Pós-processar <ChevronDown className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-64">
                    <DropdownMenuLabel>Ações com IA</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {POS_ACOES.map((a) => (
                      <DropdownMenuItem key={a.v} onClick={() => posProcessar(a.v, a.l)}>
                        {a.l}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" disabled={!transcricao}>
                      <Download className="w-4 h-4 mr-1.5" /> Exportar
                      <ChevronDown className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => baixar("txt")}>
                      <FileText className="w-4 h-4 mr-2" /> TXT
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportHumanizadoWord(transcricao)}>
                      <FileType2 className="w-4 h-4 mr-2" /> DOCX
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportHumanizadoPdf(transcricao)}>
                      <FileText className="w-4 h-4 mr-2" /> PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => baixar("md")}>
                      <FileText className="w-4 h-4 mr-2" /> Markdown
                    </DropdownMenuItem>
                    {segmentosAtuais.length > 0 && (
                      <DropdownMenuItem onClick={baixarSrt}>
                        <FileText className="w-4 h-4 mr-2" /> Legenda SRT
                      </DropdownMenuItem>
                    )}
                    {originalPath && (
                      <DropdownMenuItem onClick={() => baixarOriginal(originalPath)}>
                        <Download className="w-4 h-4 mr-2" /> Vídeo original
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>

                {revisada && literal && (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setTranscricao(literal)}>
                      Literal
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setTranscricao(revisada)}>
                      Revisada
                    </Button>
                  </>
                )}
                <Button variant="ghost" size="sm" onClick={copiar} disabled={!transcricao}>
                  <Copy className="w-4 h-4 mr-1.5" /> Copiar
                </Button>
                <Button variant="outline" size="sm" onClick={transformarEmAta} disabled={!transcricao || enviandoAta}>
                  {enviandoAta ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <FileText className="w-4 h-4 mr-1.5" />}
                  Transformar em ata
                </Button>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          <Card className="p-4 rounded-2xl border-border/60">
            {historico.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                Nenhuma transcrição registrada ainda.
              </p>
            ) : (
              <div className="space-y-2">
                {historico.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-border/60 hover:bg-muted/30 transition-colors"
                  >
                    <FileVideo className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{h.arquivo_nome}</p>
                      <p className="text-[11px] text-muted-foreground flex flex-wrap gap-x-2">
                        <span>{new Date(h.created_at).toLocaleString("pt-BR")}</span>
                        <span>· {formatBytes(h.arquivo_tamanho ?? 0)}</span>
                        <span>· {formatDuration(h.duracao_segundos ?? 0)}</span>
                        <span>· {(h.palavras ?? 0).toLocaleString("pt-BR")} palavras</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {h.tempo_processamento_segundos ?? 0}s
                        </span>
                        {h.modelo && <span>· {h.modelo}</span>}
                      </p>
                    </div>
                    <Badge variant="outline" className="rounded-full text-[10px]">
                      {h.status}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setTranscricao(h.transcricao_literal || h.transcricao);
                        setLiteral(h.transcricao_literal ?? null);
                        setRevisada(h.transcricao_revisada ?? null);
                        setOriginalPath(h.arquivo_original_path ?? null);
                        setSegmentosHist(Array.isArray(h.segmentos) ? h.segmentos : []);
                        setModelo(h.modelo);
                        toast({ title: "Transcrição carregada no editor" });
                      }}
                    >
                      Abrir
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={async () => {
                        await supabase.from("transcricoes_historico").delete().eq("id", h.id);
                        carregarHistorico();
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
