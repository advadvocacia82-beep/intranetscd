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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { processFile } from "@/lib/fileExtract";
import {
  Copy,
  Trash2,
  Upload,
  Wand2,
  Save,
  RotateCcw,
  Download,
  Loader2,
  History,
  Sparkles,
  RefreshCw,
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
  { v: "leve", l: "Leve" },
  { v: "moderado", l: "Moderado" },
  { v: "profundo", l: "Profundo" },
];
const TAMANHO_OPTIONS = [
  { v: "manter", l: "Manter o tamanho" },
  { v: "resumir", l: "Resumir" },
  { v: "expandir", l: "Expandir" },
];

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function HumanizadorTexto() {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState("");
  const [tipo, setTipo] = useState("profissional");
  const [tom, setTom] = useState("natural");
  const [nivel, setNivel] = useState("moderado");
  const [tamanho, setTamanho] = useState("manter");
  const [instrucoes, setInstrucoes] = useState("");
  const [loading, setLoading] = useState(false);
  const [modelo, setModelo] = useState<string | null>(null);
  const [historico, setHistorico] = useState<HistItem[]>([]);

  const carregarHistorico = async () => {
    const { data, error } = await supabase
      .from("humanizador_historico")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error && data) setHistorico(data as HistItem[]);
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

  const humanizar = async () => {
    if (!texto.trim()) {
      toast({ title: "Insira um texto", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResultado("");
    try {
      const { data, error } = await supabase.functions.invoke("humanizar-texto", {
        body: {
          texto,
          tipo,
          tom,
          nivel,
          tamanho,
          instrucoes_personalizadas: tipo === "personalizado" ? instrucoes : undefined,
        },
      });
      if (error) throw error;
      const r = (data as any)?.resultado as string;
      if (!r) throw new Error("Sem resultado");
      setResultado(r);
      setModelo((data as any)?.modelo ?? null);
    } catch (err: any) {
      toast({
        title: "Falha ao humanizar",
        description: err?.message ?? "Erro desconhecido",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const salvarHistorico = async () => {
    if (!resultado) return;
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    const { error } = await supabase.from("humanizador_historico").insert({
      user_id: userData.user.id,
      texto_original: texto,
      texto_humanizado: resultado,
      tipo_texto: tipo,
      tom,
      nivel_alteracao: nivel,
      tamanho,
      modelo,
    });
    if (error) {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Salvo no histórico" });
      carregarHistorico();
    }
  };

  const excluirHistorico = async (id: string) => {
    await supabase.from("humanizador_historico").delete().eq("id", id);
    carregarHistorico();
  };

  return (
    <ModulePage
      title="Humanizador de Texto"
      description="Reescreva textos de forma natural, fluida e adequada ao contexto usando IA (Claude)."
      icon={Sparkles}
    >
      <Tabs defaultValue="editor" className="w-full">
        <TabsList>
          <TabsTrigger value="editor">
            <Wand2 className="w-4 h-4 mr-2" /> Editor
          </TabsTrigger>
          <TabsTrigger value="historico">
            <History className="w-4 h-4 mr-2" /> Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="editor" className="space-y-4">
          <Card className="p-4 space-y-4 border-primary/20">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Tipo de texto</label>
                <Select value={tipo} onValueChange={setTipo}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPO_OPTIONS.map((o) => (
                      <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Tom da escrita</label>
                <Select value={tom} onValueChange={setTom}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TOM_OPTIONS.map((o) => (
                      <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Nível de alteração</label>
                <Select value={nivel} onValueChange={setNivel}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {NIVEL_OPTIONS.map((o) => (
                      <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Tamanho</label>
                <Select value={tamanho} onValueChange={setTamanho}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TAMANHO_OPTIONS.map((o) => (
                      <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {tipo === "personalizado" && (
              <Input
                placeholder="Descreva o estilo desejado (opcional)"
                value={instrucoes}
                onChange={(e) => setInstrucoes(e.target.value)}
                maxLength={2000}
              />
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Texto original</h3>
                <span className="text-xs text-muted-foreground">
                  {texto.length}/{MAX_CHARS}
                </span>
              </div>
              <Textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value.slice(0, MAX_CHARS))}
                placeholder="Cole ou digite o texto aqui..."
                className="min-h-[380px] text-base"
              />
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex">
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    onChange={handleUpload}
                    className="hidden"
                    id="humanizador-upload"
                  />
                  <Button variant="outline" asChild>
                    <span>
                      <Upload className="w-4 h-4 mr-2" />
                      <label htmlFor="humanizador-upload" className="cursor-pointer">
                        Upload (PDF, DOCX, TXT)
                      </label>
                    </span>
                  </Button>
                </label>
                <Button variant="outline" onClick={() => setTexto("")}>
                  <Trash2 className="w-4 h-4 mr-2" /> Limpar
                </Button>
                <Button
                  className="ml-auto bg-primary text-primary-foreground"
                  onClick={humanizar}
                  disabled={loading || !texto.trim()}
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4 mr-2" />
                  )}
                  Humanizar texto
                </Button>
              </div>
            </Card>

            <Card className="p-4 space-y-3 border-accent/40">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Texto humanizado</h3>
                {modelo && <span className="text-xs text-muted-foreground">Modelo: {modelo}</span>}
              </div>
              <Textarea
                value={resultado}
                onChange={(e) => setResultado(e.target.value)}
                placeholder={loading ? "Processando..." : "O resultado aparecerá aqui."}
                className="min-h-[380px] text-base"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(resultado);
                    toast({ title: "Copiado" });
                  }}
                  disabled={!resultado}
                >
                  <Copy className="w-4 h-4 mr-2" /> Copiar
                </Button>
                <Button variant="outline" onClick={humanizar} disabled={!texto || loading}>
                  <RefreshCw className="w-4 h-4 mr-2" /> Nova versão
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setTexto(resultado)}
                  disabled={!resultado}
                >
                  <RotateCcw className="w-4 h-4 mr-2" /> Substituir original
                </Button>
                <Button variant="outline" onClick={salvarHistorico} disabled={!resultado}>
                  <Save className="w-4 h-4 mr-2" /> Salvar
                </Button>
                <Button
                  variant="outline"
                  onClick={() => download("texto-humanizado.txt", resultado, "text/plain")}
                  disabled={!resultado}
                >
                  <Download className="w-4 h-4 mr-2" /> Baixar TXT
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    download(
                      "texto-humanizado.doc",
                      `<html><body>${resultado
                        .split("\n")
                        .map((p) => `<p>${p.replace(/</g, "&lt;")}</p>`)
                        .join("")}</body></html>`,
                      "application/msword",
                    )
                  }
                  disabled={!resultado}
                >
                  <Download className="w-4 h-4 mr-2" /> Baixar DOC
                </Button>
                <Button variant="ghost" onClick={() => setResultado("")} disabled={!resultado}>
                  <Trash2 className="w-4 h-4 mr-2" /> Limpar
                </Button>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="space-y-3">
          {historico.length === 0 && (
            <p className="text-muted-foreground text-sm">Nenhum registro salvo ainda.</p>
          )}
          {historico.map((h) => (
            <Card key={h.id} className="p-4 space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs text-muted-foreground">
                  {new Date(h.created_at).toLocaleString("pt-BR")} · {h.tipo_texto} · {h.tom} ·{" "}
                  {h.nivel_alteracao} · {h.modelo}
                </div>
                <div className="flex gap-2">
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
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(h.texto_humanizado);
                      toast({ title: "Copiado" });
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      download(`humanizado-${h.id.slice(0, 6)}.txt`, h.texto_humanizado, "text/plain")
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => excluirHistorico(h.id)}>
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
