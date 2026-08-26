import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  FileText,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  UploadCloud,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { slugificar } from "@/lib/modelos/texto";
import {
  importarArquivoParaHtml,
  nomeSugerido,
  type ArquivoImportado,
} from "@/lib/modelos/importarArquivo";

type Identidade = "original" | "padrao";
type Mensagem = { role: "user" | "assistant"; content: string };

const SUGESTOES = [
  "Identifique todos os campos variáveis.",
  "Troque os dados dessa pessoa por parâmetros do cliente.",
  "Coloque os dados do processo automaticamente.",
  "Corrija português e formatação.",
  "Acrescente poderes para receber e dar quitação.",
];

export default function UploadModelo() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);

  const [arquivo, setArquivo] = useState<File | null>(null);
  const [importado, setImportado] = useState<ArquivoImportado | null>(null);
  const [html, setHtml] = useState("");
  const [nome, setNome] = useState("");
  const [identidade, setIdentidade] = useState<Identidade>("padrao");
  const [variaveis, setVariaveis] = useState<string[]>([]);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [pergunta, setPergunta] = useState("");
  const [lendo, setLendo] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  const receberArquivo = useCallback(async (file: File) => {
    setLendo(true);
    try {
      const r = await importarArquivoParaHtml(file);
      setArquivo(file);
      setImportado(r);
      setHtml(r.html);
      setNome(nomeSugerido(file.name));
      setVariaveis([]);
      setMensagens([]);
      setIdentidade(r.temCabecalhoRodape ? "original" : "padrao");
      toast.success("Documento importado com a formatação preservada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally {
      setLendo(false);
    }
  }, []);

  const chamarIa = async (instrucao: string, modo: "converter" | "conversar") => {
    if (!html) return;
    setProcessando(true);
    try {
      const { data, error } = await supabase.functions.invoke("modelo-importar-ia", {
        body: {
          html,
          instrucao,
          modo,
          historico: mensagens.slice(-6),
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);

      const novoHtml = String((data as any).html ?? "");
      if (novoHtml) setHtml(novoHtml);
      const vars = ((data as any).variaveis ?? []) as string[];
      setVariaveis(vars);
      const resumo = String((data as any).resumo ?? "Documento atualizado.");
      const desconhecidas = ((data as any).desconhecidas ?? []) as string[];
      setMensagens((m) => [
        ...m,
        { role: "user", content: instrucao },
        {
          role: "assistant",
          content:
            resumo +
            (desconhecidas.length
              ? `\n\nSem equivalente no catálogo: ${desconhecidas.join(", ")}`
              : ""),
        },
      ]);
      toast.success("A IA atualizou o documento.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "A IA não respondeu. Tente novamente.");
    } finally {
      setProcessando(false);
    }
  };

  const salvar = async (abrirEditor: boolean) => {
    if (!html.trim()) return;
    setSalvando(true);
    try {
      let arquivoUrl: string | null = null;
      if (arquivo && user) {
        const caminho = `${user.id}/${Date.now()}-${arquivo.name.replace(/[^\w.-]+/g, "_")}`;
        const { error: erroUpload } = await supabase.storage
          .from("modelos-originais")
          .upload(caminho, arquivo, { upsert: false });
        if (!erroUpload) arquivoUrl = caminho;
      }

      const titulo = nome.trim() || "Modelo importado";
      const { data, error } = await supabase
        .from("doc_templates")
        .insert({
          nome: titulo,
          slug: `${slugificar(titulo)}-${Date.now().toString(36)}`,
          conteudo: html,
          origem: "upload",
          usar_config_global: identidade === "padrao",
          papel_timbrado: identidade === "padrao",
          arquivo_original_nome: arquivo?.name ?? null,
          arquivo_original_url: arquivoUrl,
          variaveis_detectadas: variaveis,
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
        })
        .select("id")
        .single();
      if (error) throw error;

      toast.success("Modelo salvo em Meus modelos.");
      navigate(abrirEditor ? `/modelos/editor/${data.id}` : "/modelos");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar o modelo.");
    } finally {
      setSalvando(false);
    }
  };

  const resumoArquivo = useMemo(() => {
    if (!importado) return null;
    const itens = [
      `${importado.paragrafos} parágrafos`,
      importado.temImagem ? "imagens" : null,
      importado.temTabela ? "tabelas" : null,
      importado.temCabecalhoRodape ? "cabeçalho/rodapé" : null,
    ].filter(Boolean);
    return itens.join(" · ");
  }, [importado]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-5">
        <Card className="rounded-2xl p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void receberArquivo(f);
            }}
            onClick={() => inputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
              arrastando ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"
            )}
          >
            {lendo ? (
              <Loader2 className="animate-spin text-primary" size={22} />
            ) : (
              <UploadCloud className="text-primary" size={22} />
            )}
            <p className="text-sm font-medium">Arraste DOCX, PDF ou TXT aqui</p>
            <p className="text-xs text-muted-foreground">
              DOCX preserva formatação, tabelas, imagens, cabeçalho e rodapé.
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".docx,.pdf,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void receberArquivo(f);
                e.target.value = "";
              }}
            />
          </div>

          {importado && (
            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-2 text-sm">
                <FileText size={15} className="text-primary" />
                <span className="font-medium">{importado.nomeArquivo}</span>
                <span className="text-xs text-muted-foreground">{resumoArquivo}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Nome do modelo</Label>
                  <Input
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="h-9 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Identidade do documento</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={identidade === "original" ? "default" : "outline"}
                      className="flex-1 rounded-full"
                      onClick={() => setIdentidade("original")}
                    >
                      Manter original
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={identidade === "padrao" ? "default" : "outline"}
                      className="flex-1 rounded-full"
                      onClick={() => setIdentidade("padrao")}
                    >
                      Padrão do escritório
                    </Button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  className="rounded-full"
                  disabled={processando}
                  onClick={() =>
                    void chamarIa(
                      "Transforme esse documento em modelo, substituindo os dados variáveis pelos marcadores do catálogo.",
                      "converter"
                    )
                  }
                >
                  {processando ? (
                    <Loader2 size={15} className="mr-1.5 animate-spin" />
                  ) : (
                    <Wand2 size={15} className="mr-1.5" />
                  )}
                  Transformar em modelo com IA
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full"
                  disabled={salvando}
                  onClick={() => void salvar(true)}
                >
                  <Pencil size={15} className="mr-1.5" />
                  Editar no editor
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full"
                  disabled={salvando}
                  onClick={() => void salvar(false)}
                >
                  {salvando ? (
                    <Loader2 size={15} className="mr-1.5 animate-spin" />
                  ) : (
                    <Save size={15} className="mr-1.5" />
                  )}
                  Salvar como modelo
                </Button>
              </div>
            </div>
          )}
        </Card>

        {importado && (
          <Card className="rounded-2xl p-0">
            <div className="flex items-center justify-between border-b px-5 py-3">
              <p className="text-sm font-medium">Prévia do modelo</p>
              <span className="text-xs text-muted-foreground">
                {variaveis.length} variáveis detectadas
              </span>
            </div>
            <ScrollArea className="h-[560px]">
              <div className="mx-auto my-6 w-full max-w-[794px] bg-card px-[60px] py-[48px] shadow-sm">
                <div
                  className="prose prose-sm max-w-none dark:prose-invert [&_img]:max-w-full [&_table]:w-full [&_td]:border [&_td]:p-1"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
              </div>
            </ScrollArea>
          </Card>
        )}
      </div>

      <aside className="space-y-4">
        <Card className="rounded-2xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <Sparkles size={15} className="text-primary" />
            <p className="text-sm font-medium">Assistente de Modelos</p>
          </div>

          {!importado ? (
            <p className="text-xs text-muted-foreground">
              Envie um documento para conversar com a IA sobre ele.
            </p>
          ) : (
            <>
              <ScrollArea className="max-h-[260px]">
                <div className="space-y-2 pr-2">
                  {mensagens.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      Peça alterações reais no documento: a IA altera o arquivo, não só explica.
                    </p>
                  )}
                  {mensagens.map((m, i) => (
                    <div
                      key={i}
                      className={cn(
                        "whitespace-pre-wrap rounded-xl px-3 py-2 text-xs",
                        m.role === "user"
                          ? "bg-primary/10 text-foreground"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {m.content}
                    </div>
                  ))}
                </div>
              </ScrollArea>

              <Separator className="my-3" />

              <div className="mb-2 flex flex-wrap gap-1.5">
                {SUGESTOES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={processando}
                    onClick={() => void chamarIa(s, "conversar")}
                    className="rounded-full border px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>

              <Textarea
                value={pergunta}
                onChange={(e) => setPergunta(e.target.value)}
                rows={3}
                placeholder="Converse com a IA sobre este modelo…"
                className="text-xs"
              />
              <Button
                size="sm"
                className="mt-2 w-full rounded-full"
                disabled={processando || !pergunta.trim()}
                onClick={() => {
                  const texto = pergunta.trim();
                  setPergunta("");
                  void chamarIa(texto, "conversar");
                }}
              >
                {processando ? (
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                ) : (
                  <Sparkles size={14} className="mr-1.5" />
                )}
                Enviar para a IA
              </Button>
            </>
          )}
        </Card>

        {variaveis.length > 0 && (
          <Card className="rounded-2xl p-4">
            <p className="mb-2 text-sm font-medium">Variáveis detectadas</p>
            <div className="flex flex-wrap gap-1.5">
              {variaveis.map((v) => (
                <Badge key={v} variant="secondary" className="gap-1 rounded-full text-[11px]">
                  <CheckCircle2 size={11} className="text-emerald-500" />
                  {v}
                </Badge>
              ))}
            </div>
          </Card>
        )}
      </aside>
    </div>
  );
}
