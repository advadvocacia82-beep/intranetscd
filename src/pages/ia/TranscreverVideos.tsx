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
import { exportHumanizadoPdf, exportHumanizadoWord, stampFileName } from "@/lib/humanizador-utils";
import {
  countWords,
  decodeToMono16k,
  formatBytes,
  formatDuration,
  getMediaDuration,
  joinTranscripts,
  splitIntoChunks,
} from "@/lib/mediaAudio";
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
} from "lucide-react";

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
const MAX_SECONDS = 3 * 60 * 60; // 3 horas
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
};

function hhmmss(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export default function TranscreverVideos() {
  const [file, setFile] = useState<File | null>(null);
  const [duracao, setDuracao] = useState(0);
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
  const cancelRef = useRef(false);

  const carregarHistorico = async () => {
    const { data } = await supabase
      .from("transcricoes_historico")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (data) setHistorico(data as HistItem[]);
  };
  useEffect(() => {
    carregarHistorico();
  }, []);

  const aceitarArquivo = async (f: File) => {
    if (f.size > MAX_BYTES) {
      toast({ title: "Arquivo muito grande", description: "Limite de 2 GB.", variant: "destructive" });
      return;
    }
    const dur = await getMediaDuration(f);
    if (dur > MAX_SECONDS) {
      toast({
        title: "Duração acima do limite",
        description: "O limite é de 3 horas por arquivo.",
        variant: "destructive",
      });
      return;
    }
    setFile(f);
    setDuracao(dur);
    setTranscricao("");
    setModelo(null);
  };

  const limpar = () => {
    setFile(null);
    setDuracao(0);
    setTranscricao("");
    setInstrucoes("");
    setModelo(null);
    setProgresso(0);
    setFase(null);
  };

  const salvarHistorico = async (texto: string, mod: string | null, segundos: number, status: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user || !file) return;
    await supabase.from("transcricoes_historico").insert({
      user_id: userData.user.id,
      arquivo_nome: file.name,
      arquivo_tamanho: file.size,
      duracao_segundos: duracao || null,
      tempo_processamento_segundos: segundos,
      palavras: countWords(texto),
      modelo: mod,
      status,
      instrucoes: instrucoes || null,
      timestamps_modo: timestamps,
      transcricao: texto,
    });
    carregarHistorico();
  };

  const transcrever = async () => {
    if (!file) return;
    cancelRef.current = false;
    setRodando(true);
    setTranscricao("");
    const inicio = Date.now();

    try {
      setFase("Extraindo áudio...");
      setProgresso(10);
      const samples = await decodeToMono16k(file, setProgresso);
      if (cancelRef.current) throw new Error("__cancelado__");

      const chunks = splitIntoChunks(samples);
      setFase("Transcrevendo...");
      setProgresso(0);

      const partes: string[] = [];
      let modeloUsado: string | null = null;

      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      for (let i = 0; i < chunks.length; i++) {
        if (cancelRef.current) throw new Error("__cancelado__");
        const c = chunks[i];

        let data: any = null;
        const esperas = [4000, 10000, 20000, 40000];
        for (let tentativa = 0; ; tentativa++) {
          if (cancelRef.current) throw new Error("__cancelado__");
          const fd = new FormData();
          fd.append("audio", c.blob, `parte-${i}.wav`);
          const res = await supabase.functions.invoke("transcrever-midia", { body: fd });
          let msg = "";
          if (res.error) {
            msg = await getEdgeFunctionErrorMessage(res.error, "Falha ao transcrever parte do áudio");
          } else if ((res.data as any)?.error) {
            msg = (res.data as any).error;
          } else {
            data = res.data;
            break;
          }
          const limite = /limite|429|rate/i.test(msg);
          if (limite && tentativa < esperas.length) {
            const espera = esperas[tentativa];
            setFase(`Serviço de IA ocupado — nova tentativa automática em ${Math.round(espera / 1000)}s (parte ${i + 1}/${chunks.length})`);
            await sleep(espera);
            setFase(`Transcrevendo parte ${i + 1} de ${chunks.length}...`);
            continue;
          }
          throw new Error(msg);
        }

        let texto = ((data as any)?.text ?? "").trim();
        modeloUsado = (data as any)?.modelo ?? modeloUsado;
        if (texto && timestamps !== "nenhum" && chunks.length > 1) {
          texto = `[${hhmmss(c.startSeconds)}] ${texto}`;
        }
        partes.push(texto);
        setProgresso(Math.round(((i + 1) / chunks.length) * 100));
        setTranscricao(joinTranscripts(partes));
        if (i < chunks.length - 1) await sleep(1500);
      }


      let final = joinTranscripts(partes);
      if (!final) throw new Error("Não foi possível reconhecer áudio neste arquivo.");

      setFase("Corrigindo texto...");
      setProgresso(60);
      try {
        const { data, error } = await supabase.functions.invoke("transcricao-pos-processar", {
          body: { texto: final, acao: "limpar", instrucoes, timestamps },
        });
        if (!error && (data as any)?.resultado) final = (data as any).resultado;
      } catch {
        /* mantém a transcrição bruta se a correção falhar */
      }

      setFase("Finalizando...");
      setProgresso(95);
      setTranscricao(final);
      setModelo(modeloUsado);
      const segundos = Math.round((Date.now() - inicio) / 1000);
      await salvarHistorico(final, modeloUsado, segundos, "concluida");
      setProgresso(100);
      toast({ title: "Transcrição concluída", description: `${countWords(final)} palavras em ${segundos}s.` });
    } catch (e: any) {
      if (e?.message === "__cancelado__") {
        toast({ title: "Transcrição cancelada" });
      } else {
        toast({
          title: "Falha na transcrição",
          description: e?.message ?? "Erro desconhecido",
          variant: "destructive",
        });
      }
    } finally {
      setRodando(false);
      setFase(null);
      setTimeout(() => setProgresso(0), 600);
    }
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

  const copiar = () => {
    navigator.clipboard.writeText(transcricao);
    toast({ title: "Copiado para a área de transferência" });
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
                    MP4, MOV, AVI, MKV, WEBM, MPEG, MP3, WAV, M4A, AAC, OGG — até 2 GB / 3 horas.
                  </p>
                </div>
              </div>

              {file ? (
                <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <FileVideo className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{file.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatBytes(file.size)} · {duracao ? formatDuration(duracao) : "duração indisponível"}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      onClick={limpar}
                      disabled={rodando}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  {(rodando || progresso > 0) && (
                    <div className="space-y-1">
                      <Progress value={progresso} className="h-1.5" />
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" /> {fase ?? "Processando"} {progresso}%
                      </p>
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
                    const f = e.dataTransfer.files?.[0];
                    if (f) aceitarArquivo(f);
                  }}
                  onClick={() => document.getElementById("transcricao-upload")?.click()}
                  className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/50 hover:bg-muted/30"
                  }`}
                >
                  <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                  <p className="text-sm font-medium">Arraste o arquivo aqui</p>
                  <p className="text-[11px] text-muted-foreground mt-1">ou clique para selecionar</p>
                </div>
              )}

              <input
                id="transcricao-upload"
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) aceitarArquivo(f);
                  e.target.value = "";
                }}
              />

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
                <Button variant="ghost" size="sm" onClick={limpar} disabled={rodando || !file}>
                  <Trash2 className="w-4 h-4 mr-1.5" /> Limpar
                </Button>
                {rodando ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    className="ml-auto"
                    onClick={() => (cancelRef.current = true)}
                  >
                    <X className="w-4 h-4 mr-1.5" /> Cancelar
                  </Button>
                ) : (
                  <Button size="sm" className="ml-auto shadow-sm" onClick={transcrever} disabled={!file}>
                    <Mic className="w-4 h-4 mr-1.5" /> Transcrever
                  </Button>
                )}
              </div>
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
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button variant="ghost" size="sm" onClick={copiar} disabled={!transcricao}>
                  <Copy className="w-4 h-4 mr-1.5" /> Copiar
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
                        setTranscricao(h.transcricao);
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
