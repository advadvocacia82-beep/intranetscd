import { useEffect, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { processFile } from "@/lib/fileExtract";
import {
  limparTextoHumanizado,
  exportHumanizadoPdf,
  exportHumanizadoWord,
} from "@/lib/humanizador-utils";
import {
  Copy,
  Trash2,
  Upload,
  Wand2,
  Save,
  RotateCcw,
  FileText,
  FileType2,
  Loader2,
  History,
  Sparkles,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  ChevronDown,
  Download,
  MoreHorizontal,
  Settings2,
} from "lucide-react";

type HistItem = {
  id: string;
  texto_original: string;
  texto_humanizado: string;
  tipo_texto: string | null;
  tom: string | null;
  nivel_alteracao: string | null;
  tamanho: string | null;
  modelo: string | null;
  created_at: string;
};

type Deteccao = {
  probabilidade_ia: number;
  probabilidade_humana: number;
  nivel_risco: string;
  trechos_artificiais: string[];
  sugestoes: string[];
};

const MAX_CHARS = 30000;

const TIPO_OPTIONS = [
  { v: "juridico", l: "Jurídico" },
  { v: "profissional", l: "Profissional" },
  { v: "academico", l: "Acadêmico" },
  { v: "comercial", l: "Comercial" },
  { v: "atendimento", l: "Atendimento ao cliente" },
  { v: "redes_sociais", l: "Redes sociais" },
  { v: "comum", l: "Texto comum" },
  { v: "personalizado", l: "Personalizado" },
];
const TOM_OPTIONS = [
  { v: "natural", l: "Natural" },
  { v: "profissional", l: "Profissional" },
  { v: "formal", l: "Formal" },
  { v: "acolhedor", l: "Acolhedor" },
  { v: "persuasivo", l: "Persuasivo" },
  { v: "objetivo", l: "Objetivo" },
  { v: "tecnico", l: "Técnico" },
  { v: "simples", l: "Simples" },
];
const NIVEL_OPTIONS = [
  { v: "juridico_profissional", l: "Jurídico profissional" },
  { v: "leve", l: "Leve" },
  { v: "moderado", l: "Moderado" },
  { v: "profundo", l: "Profundo" },
];
const TAMANHO_OPTIONS = [
  { v: "manter", l: "Manter" },
  { v: "resumir", l: "Resumir" },
  { v: "expandir", l: "Expandir" },
];

function riscoTone(nivel?: string | null): "success" | "warning" | "danger" {
  const n = String(nivel ?? "").toLowerCase();
  if (n.includes("baix")) return "success";
  if (n.includes("moder")) return "warning";
  return "danger";
}

export default function HumanizadorTexto() {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState("");
  const [tipo, setTipo] = useState("juridico");
  const [tom, setTom] = useState("natural");
  const [nivel, setNivel] = useState("juridico_profissional");
  const [tamanho, setTamanho] = useState("manter");
  const [instrucoes, setInstrucoes] = useState("");
  const [loading, setLoading] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [blocoAtual, setBlocoAtual] = useState(0);
  const [totalBlocos, setTotalBlocos] = useState(0);
  const [modelo, setModelo] = useState<string | null>(null);
  const [historico, setHistorico] = useState<HistItem[]>([]);
  const [deteccao, setDeteccao] = useState<Deteccao | null>(null);
  const [detLoading, setDetLoading] = useState(false);
  const [reduzindo, setReduzindo] = useState(false);
  const [showDetector, setShowDetector] = useState(false);

  const carregarHistorico = async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) {
        setHistorico([]);
        return;
      }
      const { data, error } = await supabase
        .from("humanizador_historico")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) {
        console.error("[Humanizador] falha ao carregar histórico:", error);
        setHistorico([]);
        return;
      }
      setHistorico((data ?? []) as HistItem[]);
    } catch (err) {
      console.error("[Humanizador] erro inesperado no histórico:", err);
      setHistorico([]);
    }
  };
  useEffect(() => {
    carregarHistorico();
  }, []);


  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const att = await processFile(f);
      if (att.kind !== "text") {
        toast({ title: "Formato inválido", description: "Envie PDF, DOCX ou TXT.", variant: "destructive" });
        return;
      }
      setTexto(att.text.slice(0, MAX_CHARS));
      toast({ title: "Arquivo carregado", description: f.name });
    } catch (err) {
      toast({
        title: "Erro ao ler arquivo",
        description: (err as Error).message,
        variant: "destructive",
      });
    } finally {
      e.target.value = "";
    }
  };

  // Divide por parágrafos respeitando o limite — cada bloco vira uma chamada
  // curta à edge function, evitando timeout em textos longos.
  const splitBlocos = (t: string, max = 6000): string[] => {
    if (t.length <= max) return [t];
    const paras = t.split(/\n{2,}/);
    const out: string[] = [];
    let cur = "";
    for (const p of paras) {
      if (cur && (cur + "\n\n" + p).length > max) {
        out.push(cur);
        cur = p;
      } else {
        cur = cur ? cur + "\n\n" + p : p;
      }
    }
    if (cur) out.push(cur);
    // parágrafo gigante isolado: corta por tamanho
    return out.flatMap((b) =>
      b.length <= max ? [b] : (b.match(new RegExp(`[\\s\\S]{1,${max}}`, "g")) ?? [b]),
    );
  };

  const chamarHumanizador = async (
    modo: "humanizar" | "reduzir_ia" = "humanizar",
    opts?: { variacao?: boolean },
  ) => {
    const input = modo === "reduzir_ia" ? resultado : texto;
    if (!input.trim()) {
      toast({ title: "Insira um texto", variant: "destructive" });
      return;
    }
    // Sessão expirada: avisa em vez de quebrar a tela
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) {
      toast({
        title: "Sessão expirada",
        description: "Entre novamente para continuar.",
        variant: "destructive",
      });
      return;
    }
    if (modo === "humanizar") setLoading(true);
    else setReduzindo(true);
    if (modo === "humanizar") setResultado("");
    setDeteccao(null);

    const blocos = splitBlocos(input);
    setTotalBlocos(blocos.length);
    setProgresso(3);

    const invoke = (bloco: string, parte: number) =>
      supabase.functions.invoke("humanizar-texto", {
        body: {
          texto: bloco,
          tipo,
          tom,
          nivel,
          tamanho,
          modo,
          parte,
          total: blocos.length,
          variacao: !!opts?.variacao,
          instrucoes_personalizadas: tipo === "personalizado" ? instrucoes : undefined,
        },
      });


    const extrairErro = async (error: any): Promise<string> => {
      try {
        const ctx = error?.context;
        if (ctx && typeof ctx.json === "function") {
          const body = await ctx.clone().json();
          if (body?.error) return body.error as string;
        }
      } catch {
        /* ignore */
      }
      if (error?.message?.includes("Failed to send")) {
        return "Não foi possível falar com o servidor. Verifique sua conexão e tente novamente.";
      }
      return error?.message ?? "Erro desconhecido";
    };

    try {
      const partes: string[] = [];
      for (let i = 0; i < blocos.length; i++) {
        setBlocoAtual(i + 1);
        let ultimoErro = "";
        let ok = false;
        for (let tentativa = 0; tentativa < 2 && !ok; tentativa++) {
          const { data, error } = await invoke(blocos[i], i + 1);
          if (!error && (data as any)?.resultado) {
            partes.push(limparTextoHumanizado((data as any).resultado));
            setModelo((data as any)?.modelo ?? null);
            ok = true;
            break;
          }
          ultimoErro = error
            ? await extrairErro(error)
            : "A IA devolveu uma resposta vazia.";
          if (tentativa === 0) await new Promise((r) => setTimeout(r, 2500));
        }
        if (!ok) {
          throw new Error(
            blocos.length > 1
              ? `Falha no bloco ${i + 1} de ${blocos.length}: ${ultimoErro}`
              : ultimoErro,
          );
        }
        // mostra o texto conforme os blocos vão ficando prontos
        setResultado(partes.join("\n\n"));
        setProgresso(Math.round(((i + 1) / blocos.length) * 100));
      }
      const final = partes.join("\n\n");
      if (!final.trim()) {
        throw new Error("O resultado retornou incompleto. Tente novamente.");
      }
      // registra automaticamente no histórico do próprio usuário
      void salvarHistorico({ original: input, humanizado: final, silencioso: true });

    } catch (err: any) {
      toast({
        title: "Falha ao humanizar",
        description: err?.message ?? "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setTimeout(() => {
        setProgresso(0);
        setBlocoAtual(0);
        setTotalBlocos(0);
      }, 600);
      setLoading(false);
      setReduzindo(false);
    }
  };


  const analisarIA = async () => {
    if (!resultado.trim()) return;
    setDetLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("detectar-ia", {
        body: { texto: resultado },
      });
      if (error) throw error;
      // Normaliza a resposta: se a IA devolver campos faltando, a tela não pode quebrar.
      const raw = (data ?? {}) as Partial<Deteccao>;
      const num = (v: unknown) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
      };
      const arr = (v: unknown) =>
        Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : [];
      setDeteccao({
        probabilidade_ia: num(raw.probabilidade_ia),
        probabilidade_humana: num(
          raw.probabilidade_humana ?? 100 - num(raw.probabilidade_ia),
        ),
        nivel_risco: raw.nivel_risco ?? "indefinido",
        trechos_artificiais: arr(raw.trechos_artificiais),
        sugestoes: arr(raw.sugestoes),
      });
    } catch (err: any) {
      toast({
        title: "Falha na análise",
        description: err?.message ?? "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setDetLoading(false);
    }
  };

  const salvarHistorico = async (params?: {
    original?: string;
    humanizado?: string;
    silencioso?: boolean;
  }) => {
    const original = params?.original ?? texto;
    const humanizado = params?.humanizado ?? resultado;
    if (!humanizado) return;
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { error } = await supabase.from("humanizador_historico").insert({
      user_id: userData.user.id,
      texto_original: original,
      texto_humanizado: humanizado,
      tipo_texto: tipo,
      tom,
      nivel_alteracao: nivel,
      tamanho,
      modelo,
    });
    if (error) {
      console.error("[Humanizador] falha ao salvar histórico:", error);
      if (!params?.silencioso) {
        toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
      }
      return;
    }
    if (!params?.silencioso) toast({ title: "Salvo no histórico" });
    carregarHistorico();
  };


  const excluirHistorico = async (id: string) => {
    await supabase.from("humanizador_historico").delete().eq("id", id);
    carregarHistorico();
  };

  const badgeRisco = (nivel: string) => {
    const tone = riscoTone(nivel);
    const cls =
      tone === "success"
        ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30"
        : tone === "warning"
        ? "bg-amber-500/15 text-amber-600 border-amber-500/30"
        : "bg-rose-500/15 text-rose-600 border-rose-500/30";
    const Icon = tone === "success" ? ShieldCheck : tone === "warning" ? ShieldQuestion : ShieldAlert;
    return (
      <Badge variant="outline" className={`gap-1 ${cls}`}>
        <Icon className="w-3.5 h-3.5" /> Risco {nivel}
      </Badge>
    );
  };

  const labelFor = (opts: { v: string; l: string }[], v: string) =>
    opts.find((o) => o.v === v)?.l ?? v;

  const chipClass =
    "h-9 w-auto min-w-[130px] gap-1.5 rounded-full border border-border/70 bg-background/60 backdrop-blur px-3 text-sm shadow-none hover:bg-background transition-colors data-[state=open]:border-primary/50 data-[state=open]:bg-background";

  return (
    <ModulePage
      title="Humanizador de Texto"
      description="Reescreva textos com tom natural, detecte IA e exporte em PDF ou Word."
      icon={Sparkles}
    >
      <Tabs defaultValue="editor" className="w-full">
        <TabsList className="bg-muted/60 backdrop-blur border border-border/60 p-1 rounded-full">
          <TabsTrigger value="editor" className="rounded-full data-[state=active]:shadow-sm px-4">
            <Wand2 className="w-4 h-4 mr-2" /> Editor
          </TabsTrigger>
          <TabsTrigger value="historico" className="rounded-full data-[state=active]:shadow-sm px-4">
            <History className="w-4 h-4 mr-2" /> Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="editor" className="space-y-4 mt-4">
          {/* Toolbar premium: chips em pílula sobre gradiente sutil */}
          <Card className="p-3 border-border/60 bg-gradient-to-r from-primary/5 via-background to-background shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 pr-1 text-xs font-medium text-muted-foreground">
                <Settings2 className="w-3.5 h-3.5" /> Configurações
              </div>

              <Select value={tipo} onValueChange={setTipo}>
                <SelectTrigger className={chipClass}>
                  <span className="text-xs text-muted-foreground">Tipo:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPO_OPTIONS.map((o) => (
                    <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={tom} onValueChange={setTom}>
                <SelectTrigger className={chipClass}>
                  <span className="text-xs text-muted-foreground">Tom:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TOM_OPTIONS.map((o) => (
                    <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={nivel} onValueChange={setNivel}>
                <SelectTrigger className={`${chipClass} min-w-[160px]`}>
                  <span className="text-xs text-muted-foreground">Nível:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {NIVEL_OPTIONS.map((o) => (
                    <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={tamanho} onValueChange={setTamanho}>
                <SelectTrigger className={`${chipClass} min-w-[130px]`}>
                  <span className="text-xs text-muted-foreground">Tamanho:</span>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAMANHO_OPTIONS.map((o) => (
                    <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {modelo && (
                <Badge
                  variant="outline"
                  className="ml-auto text-[10px] font-normal gap-1 rounded-full border-primary/30 bg-primary/5 text-primary"
                >
                  <Sparkles className="w-3 h-3" /> {modelo}
                </Badge>
              )}
            </div>

            {tipo === "personalizado" && (
              <Input
                placeholder="Descreva o estilo desejado (opcional)"
                value={instrucoes}
                onChange={(e) => setInstrucoes(e.target.value)}
                maxLength={2000}
                className="mt-3 rounded-lg"
              />
            )}

            {progresso > 0 && (
              <div className="mt-3 space-y-1">
                <Progress value={progresso} className="h-1.5" />
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" /> Humanizando texto
                  {totalBlocos > 1 ? ` — bloco ${blocoAtual} de ${totalBlocos}` : ""} — {progresso}%
                </p>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {/* Coluna: original */}
            <Card className="p-4 space-y-3 shadow-sm border-border/60 rounded-2xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">
                    <FileText className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm leading-tight">Texto original</h3>
                    <p className="text-[11px] text-muted-foreground">
                      Cole ou envie um arquivo (PDF, DOCX, TXT).
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums px-2 py-0.5 rounded-full bg-muted/60">
                  {texto.length.toLocaleString("pt-BR")} / {MAX_CHARS.toLocaleString("pt-BR")}
                </span>
              </div>

              <Textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value.slice(0, MAX_CHARS))}
                placeholder="Cole ou digite o texto aqui..."
                className="min-h-[380px] text-[15px] leading-relaxed resize-none rounded-xl bg-muted/20 border-border/60 focus-visible:bg-background focus-visible:ring-1 focus-visible:ring-primary/30"
              />


              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  onChange={handleUpload}
                  className="hidden"
                  id="humanizador-upload"
                />
                <Button variant="outline" size="sm" asChild>
                  <label htmlFor="humanizador-upload" className="cursor-pointer">
                    <Upload className="w-4 h-4 mr-1.5" /> Enviar
                  </label>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setTexto("")}
                  disabled={!texto}
                >
                  <Trash2 className="w-4 h-4 mr-1.5" /> Limpar
                </Button>

                <Button
                  size="sm"
                  className="ml-auto shadow-sm"
                  onClick={() => chamarHumanizador("humanizar")}
                  disabled={loading || !texto.trim()}
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4 mr-1.5" />
                  )}
                  Humanizar
                </Button>
              </div>

            </Card>

            {/* Coluna: resultado */}
            <Card className="p-4 space-y-3 shadow-sm rounded-2xl border-primary/30 bg-gradient-to-b from-primary/[0.03] to-background">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm leading-tight flex items-center gap-2">
                      Texto humanizado
                      {resultado && (
                        <Badge variant="outline" className="text-[10px] font-normal rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          pronto
                        </Badge>
                      )}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Edite livremente antes de copiar ou exportar.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums px-2 py-0.5 rounded-full bg-muted/60">
                  {resultado.length.toLocaleString("pt-BR")} caracteres
                </span>
              </div>

              <Textarea
                value={resultado}
                onChange={(e) => setResultado(e.target.value)}
                placeholder={loading ? "Processando..." : "O resultado aparecerá aqui."}
                className="min-h-[380px] text-[15px] leading-relaxed resize-none rounded-xl bg-background/70 border-border/60 focus-visible:ring-1 focus-visible:ring-primary/30"
              />


              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(resultado);
                      toast({ title: "Texto copiado." });
                    } catch {
                      toast({
                        title: "Não foi possível copiar",
                        description: "Selecione o texto e use Ctrl+C.",
                        variant: "destructive",
                      });
                    }
                  }}
                  disabled={!resultado}
                >
                  <Copy className="w-4 h-4 mr-1.5" /> Copiar
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => chamarHumanizador("humanizar", { variacao: true })}
                  disabled={!texto || loading}
                >
                  <RefreshCw className="w-4 h-4 mr-1.5" /> Nova versão
                </Button>


                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" disabled={!resultado}>
                      <Download className="w-4 h-4 mr-2" /> Exportar
                      <ChevronDown className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => exportHumanizadoPdf(resultado)}>
                      <FileText className="w-4 h-4 mr-2" /> Baixar PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportHumanizadoWord(resultado)}>
                      <FileType2 className="w-4 h-4 mr-2" /> Baixar Word
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => salvarHistorico()}>
                      <Save className="w-4 h-4 mr-2" /> Salvar no histórico
                    </DropdownMenuItem>

                  </DropdownMenuContent>
                </DropdownMenu>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" disabled={!resultado} aria-label="Mais ações">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setTexto(resultado)}>
                      <RotateCcw className="w-4 h-4 mr-2" /> Usar como original
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        setResultado("");
                        setDeteccao(null);
                      }}
                    >
                      <Trash2 className="w-4 h-4 mr-2" /> Limpar resultado
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </Card>
          </div>

          {/* Detector de IA — colapsável */}
          <Collapsible open={showDetector} onOpenChange={setShowDetector}>
            <Card className="p-0 overflow-hidden">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted/40 transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
                      <ShieldQuestion className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">Detector de IA</h3>
                      <p className="text-[11px] text-muted-foreground">
                        Analise o quanto o texto humanizado ainda soa artificial.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {deteccao && badgeRisco(deteccao.nivel_risco)}
                    <ChevronDown
                      className={`w-4 h-4 text-muted-foreground transition-transform ${showDetector ? "rotate-180" : ""}`}
                    />
                  </div>
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent>
                <div className="px-4 pb-4 space-y-3 border-t">
                  <div className="flex flex-wrap gap-2 pt-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={analisarIA}
                      disabled={!resultado || detLoading}
                    >
                      {detLoading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <ShieldQuestion className="w-4 h-4 mr-2" />
                      )}
                      Analisar texto
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => chamarHumanizador("reduzir_ia")}
                      disabled={!resultado || reduzindo}
                    >
                      {reduzindo ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Sparkles className="w-4 h-4 mr-2" />
                      )}
                      Reduzir aparência de IA
                    </Button>
                  </div>

                  {deteccao && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="rounded-lg border p-3 space-y-1">
                        <p className="text-xs text-muted-foreground">Probabilidade de IA</p>
                        <p className="text-2xl font-semibold">{deteccao.probabilidade_ia}%</p>
                        <Progress value={deteccao.probabilidade_ia} className="h-1.5" />
                      </div>
                      <div className="rounded-lg border p-3 space-y-1">
                        <p className="text-xs text-muted-foreground">Probabilidade humana</p>
                        <p className="text-2xl font-semibold">{deteccao.probabilidade_humana}%</p>
                        <Progress value={deteccao.probabilidade_humana} className="h-1.5" />
                      </div>
                      <div className="rounded-lg border p-3 space-y-2">
                        <p className="text-xs text-muted-foreground">Nível de risco</p>
                        <div>{badgeRisco(deteccao.nivel_risco)}</div>
                      </div>
                      {deteccao.trechos_artificiais.length > 0 && (
                        <div className="md:col-span-3 rounded-lg border p-3 space-y-1">
                          <p className="text-xs font-medium">Trechos mais artificiais</p>
                          <ul className="text-sm list-disc pl-4 space-y-1">
                            {deteccao.trechos_artificiais.map((t, i) => (
                              <li key={i} className="text-muted-foreground">{t}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {deteccao.sugestoes.length > 0 && (
                        <div className="md:col-span-3 rounded-lg border p-3 space-y-1">
                          <p className="text-xs font-medium">Sugestões de melhoria</p>
                          <ul className="text-sm list-disc pl-4 space-y-1">
                            {deteccao.sugestoes.map((t, i) => (
                              <li key={i} className="text-muted-foreground">{t}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        </TabsContent>

        <TabsContent value="historico" className="space-y-3">
          {historico.length === 0 && (
            <Card className="p-8 text-center">
              <History className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
              <p className="text-muted-foreground text-sm">Nenhum registro salvo ainda.</p>
              <p className="text-xs text-muted-foreground/70 mt-1">
                Textos humanizados salvos aparecerão aqui.
              </p>
            </Card>
          )}
          {historico.map((h) => (
            <Card key={h.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap text-xs">
                  <span className="font-medium">
                    {new Date(h.created_at).toLocaleString("pt-BR")}
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {labelFor(TIPO_OPTIONS, h.tipo_texto ?? "")}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {labelFor(TOM_OPTIONS, h.tom ?? "")}
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {labelFor(NIVEL_OPTIONS, h.nivel_alteracao ?? "")}
                  </Badge>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTexto(h.texto_original);
                      setResultado(h.texto_humanizado);
                      toast({ title: "Reutilizado" });
                    }}
                  >
                    Reutilizar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      navigator.clipboard.writeText(h.texto_humanizado);
                      toast({ title: "Copiado" });
                    }}
                    aria-label="Copiar"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => exportHumanizadoPdf(h.texto_humanizado)}
                    title="Baixar PDF"
                    aria-label="Baixar PDF"
                  >
                    <FileText className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => exportHumanizadoWord(h.texto_humanizado)}
                    title="Baixar Word"
                    aria-label="Baixar Word"
                  >
                    <FileType2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => excluirHistorico(h.id)} aria-label="Excluir">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                <div className="rounded bg-muted/40 p-2 max-h-40 overflow-auto whitespace-pre-wrap">
                  {h.texto_original}
                </div>
                <div className="rounded bg-primary/5 p-2 max-h-40 overflow-auto whitespace-pre-wrap">
                  {h.texto_humanizado}
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
