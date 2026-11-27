import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  FileText,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { slugificar } from "@/lib/modelos/texto";
import { extrairVariaveis } from "@/lib/modelos/extrair";
import { chavesParaMarcadores } from "@/lib/modelos/campos";
import { protegerImagens, restaurarImagens } from "../../../supabase/functions/_shared/modelo-html";
import { useDocConfigGlobal } from "@/hooks/useDocConfigGlobal";
import {
  importarArquivoParaHtml,
  nomeSugerido,
  type ArquivoImportado,
} from "@/lib/modelos/importarArquivo";

type Identidade = "original" | "padrao";
type Mensagem = { role: "user" | "assistant"; content: string };

const SUGESTOES = [
  "Identifique todos os campos variáveis.",
  "Troque só os dados da pessoa por parâmetros do cliente.",
  "Coloque os dados do processo.",
  "Mantenha o negrito onde já existia.",
];

/** Extrai as URLs das faixas gráficas (<img>) do HTML do cabeçalho/rodapé global. */
const faixasDe = (html: string) =>
  [...html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]);

export default function UploadModelo() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { config: configGlobal } = useDocConfigGlobal();
  const inputRef = useRef<HTMLInputElement>(null);

  // Mesmo timbre usado nos modelos (doc_config_global): faixas oficiais do banco.
  const faixasTopo = useMemo(() => faixasDe(configGlobal?.cabecalho_html ?? ""), [configGlobal]);
  const faixasBase = useMemo(() => faixasDe(configGlobal?.rodape_html ?? ""), [configGlobal]);

  const [arquivo, setArquivo] = useState<File | null>(null);
  const [importado, setImportado] = useState<ArquivoImportado | null>(null);
  const [html, setHtml] = useState("");
  const [nome, setNome] = useState("");
  const [identidade, setIdentidade] = useState<Identidade>("padrao");
  const [variaveis, setVariaveis] = useState<string[]>([]);
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [pergunta, setPergunta] = useState("");
  const [lendo, setLendo] = useState(false);
  const [progresso, setProgresso] = useState<{ pct: number; label: string } | null>(null);
  const [processando, setProcessando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [arrastando, setArrastando] = useState(false);

  const receberArquivo = useCallback(async (file: File) => {
    if (lendo || processando || salvando) return;
    setLendo(true);
    setProgresso(null);
    try {
      const r = await importarArquivoParaHtml(file, (pct, label) =>
        setProgresso({ pct: Math.round(pct), label: label ?? "Processando" })
      );
      setArquivo(file);
      setImportado(r);
      setHtml(r.html);
      setNome(nomeSugerido(file.name));
      setVariaveis([]);
      setMensagens([]);
      setIdentidade("padrao");
      toast.success(
        r.ocrAplicado
          ? "PDF escaneado reconhecido por OCR. Confira o texto antes de gerar os parâmetros."
          : "Documento importado com a formatação preservada."
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally {
      setLendo(false);
      setProgresso(null);
    }
  }, [lendo, processando, salvando]);


  const limpar = () => {
    setArquivo(null);
    setImportado(null);
    setHtml("");
    setNome("");
    setVariaveis([]);
    setMensagens([]);
  };

  const chamarIa = async (instrucao: string, modo: "converter" | "conversar") => {
    if (!html) return;
    setProcessando(true);
    try {
      // Imagens (logo, timbre, fotos) saem do envio: um .docx de 12 MB virava ~17 MB de pedido e estourava
      // o limite da função. Elas voltam ao lugar quando a resposta chega.
      const protegido = protegerImagens(html);
      const { data, error } = await supabase.functions.invoke("modelo-importar-ia", {
        body: { html: protegido.html, instrucao, modo, historico: mensagens.slice(-6) },
      });
      if (error) {
        // Mostra o motivo real que a função devolveu (ex.: "Documento muito grande"), não o genérico "non-2xx".
        const corpo = await (error as any)?.context?.json?.().catch(() => null);
        throw new Error(corpo?.error || error.message);
      }
      if ((data as any)?.error) throw new Error((data as any).error);

      const novoHtml = restaurarImagens(String((data as any).html ?? ""), protegido.imagens);
      if (novoHtml) setHtml(novoHtml);
      setVariaveis(((data as any).variaveis ?? []) as string[]);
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
      const msg = e instanceof Error ? e.message : "A IA não respondeu. Tente novamente.";
      toast.error(msg);
      setMensagens((m) => [...m, { role: "assistant", content: `Falhou: ${msg}` }]);

    } finally {
      setProcessando(false);
    }
  };

  const salvar = async (abrirEditor: boolean) => {
    if (!html.trim() || lendo || processando || salvando) return;
    setSalvando(true);
    try {
      if (!user) throw new Error("Sessão expirada. Entre novamente antes de salvar.");
      let arquivoUrl: string | null = null;
      if (arquivo && user) {
        const caminho = `${user.id}/${Date.now()}-${arquivo.name.replace(/[^\w.-]+/g, "_")}`;
        const { error: erroUpload } = await supabase.storage
          .from("modelos-originais")
          .upload(caminho, arquivo, { upsert: false });
        if (erroUpload) {
          throw new Error(`Não foi possível guardar o arquivo original: ${erroUpload.message}`);
        }
        arquivoUrl = caminho;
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
          // Sem usar a IA a lista ficava vazia: detecta direto do texto do modelo.
          variaveis_detectadas: variaveis.length ? variaveis : extrairVariaveis(chavesParaMarcadores(html)),
          created_by: user?.id ?? null,
          updated_by: user?.id ?? null,
        })
        .select("id")
        .single();
      if (error) {
        if (arquivoUrl) await supabase.storage.from("modelos-originais").remove([arquivoUrl]);
        throw error;
      }

      toast.success("Modelo salvo em Meus modelos.");
      // Sem isso a lista voltava do cache e o modelo recém-importado não aparecia.
      await qc.invalidateQueries({ queryKey: ["doc-templates"] });
      navigate(abrirEditor ? `/modelos/editor/${data.id}` : "/modelos");
    } catch (e) {
      const mensagem = e && typeof e === "object" && "message" in e ? String(e.message) : "Não foi possível salvar o modelo.";
      toast.error(mensagem);
    } finally {
      setSalvando(false);
    }
  };

  const etiquetas = useMemo(() => {
    if (!importado) return [] as string[];
    return [
      `${importado.paragrafos} parágrafos`,
      importado.temImagem ? "imagens" : null,
      importado.temTabela ? "tabelas" : null,
      importado.temCabecalhoRodape ? "cabeçalho/rodapé" : null,
      importado.ocrAplicado ? "texto por OCR" : null,
    ].filter(Boolean) as string[];
  }, [importado]);


  /* ------------------------------------------------- estado inicial limpo */
  if (!importado) {
    return (
      <div className="mx-auto max-w-3xl py-8">
        <div className="mb-6 text-center">
          <h1 className="font-display text-xl font-semibold">Upload de modelo</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Envie um documento pronto. A IA troca só os dados por parâmetros e mantém o texto e a
            formatação originais.
          </p>
        </div>

        <Card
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
          onClick={() => { if (!lendo) inputRef.current?.click(); }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-14 text-center transition-colors",
            arrastando ? "border-primary bg-primary/5" : "hover:bg-muted/40"
          )}
        >
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10">
            {lendo ? (
              <Loader2 className="animate-spin text-primary" size={22} />
            ) : (
              <UploadCloud className="text-primary" size={22} />
            )}
          </div>
          <p className="text-sm font-medium">
            {lendo
              ? (progresso?.label ?? "Lendo o arquivo…")
              : "Arraste o arquivo aqui ou clique para escolher"}
          </p>
          {lendo && progresso ? (
            <div className="w-full max-w-xs">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.min(100, progresso.pct)}%` }}
                />
              </div>
            </div>
          ) : null}
          <p className="max-w-md text-xs text-muted-foreground">
            DOCX, PDF ou TXT — até 25 MB. O DOCX preserva negrito, tabelas, imagens, cabeçalho e
            rodapé. PDF escaneado passa por OCR automático.
          </p>

          <input
            ref={inputRef}
            type="file"
            disabled={lendo}
            accept=".docx,.pdf,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void receberArquivo(f);
              e.target.value = "";
            }}
          />
        </Card>
      </div>
    );
  }

  /* ---------------------------------------- documento carregado: 2 colunas */
  return (
    <div className="flex min-h-0 flex-col gap-3">
      {/* Faixa de ações */}
      <div className="sticky top-0 z-20 rounded-2xl border bg-card/95 px-3 py-2.5 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <FileText size={16} className="shrink-0 text-primary" />
          <div className="min-w-[180px] flex-1">
            <Input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="h-7 border-none px-0 text-base font-semibold shadow-none focus-visible:ring-0"
              aria-label="Nome do modelo"
            />
            <p className="truncate text-[11px] text-muted-foreground">
              {importado.nomeArquivo} · {etiquetas.join(" · ")}
            </p>
          </div>

          <Badge variant={variaveis.length ? "secondary" : "outline"} className="shrink-0">
            {variaveis.length} variáveis
          </Badge>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              size="sm"
              className="h-8"
              disabled={processando || salvando || lendo}
              onClick={() =>
                void chamarIa(
                  "Troque apenas os dados variáveis pelos marcadores do catálogo, sem alterar o texto nem a formatação.",
                  "converter"
                )
              }
            >
              {processando ? (
                <Loader2 size={15} className="mr-1.5 animate-spin" />
              ) : (
                <Wand2 size={15} className="mr-1.5" />
              )}
              Gerar parâmetros
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              disabled={salvando || processando}
              onClick={() => void salvar(false)}
            >
              {salvando ? (
                <Loader2 size={15} className="mr-1.5 animate-spin" />
              ) : (
                <Save size={15} className="mr-1.5" />
              )}
              Salvar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 px-2"
              disabled={salvando || processando}
              onClick={() => void salvar(true)}
              title="Salvar e abrir no editor"
            >
              <Pencil size={15} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8"
              onClick={limpar}
              title="Trocar arquivo"
              disabled={salvando || processando || lendo}
            >
              <X size={15} />
            </Button>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Label className="text-[11px] text-muted-foreground">Timbre:</Label>
          <div className="flex gap-1.5">
            <Button
              size="sm"
              variant={identidade === "padrao" ? "default" : "outline"}
              className="h-7 rounded-full px-3 text-[11px]"
              onClick={() => setIdentidade("padrao")}
            >
              Papel do escritório
            </Button>
            <Button
              size="sm"
              variant={identidade === "original" ? "default" : "outline"}
              className="h-7 rounded-full px-3 text-[11px]"
              onClick={() => setIdentidade("original")}
              title="Manter manualmente o cabeçalho/rodapé que já vem no arquivo"
            >
              Manter do arquivo (manual)
            </Button>
          </div>
        </div>

      </div>

      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start">
        {/* Folha */}
        <Card className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl p-0">
          <div className="flex items-center justify-between border-b px-4 py-2">
            <p className="text-xs font-medium text-muted-foreground">Prévia do documento</p>
            {processando && (
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Loader2 size={12} className="animate-spin" /> a IA está trabalhando…
              </span>
            )}
          </div>
          <ScrollArea className="h-[calc(100vh-260px)]">
            <div className="flex justify-center bg-muted/40 p-4">
              <div
                className="flex w-full max-w-[794px] flex-col overflow-hidden rounded-sm bg-white shadow-md"
                style={{ fontFamily: '"Times New Roman", serif', fontSize: "12pt", color: "#111" }}
              >
                {identidade === "padrao" &&
                  faixasTopo.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Cabeçalho timbrado do escritório"
                      className="block w-full"
                    />
                  ))}
                <div
                  className="px-[64px] py-[36px] [&_h1]:mb-2 [&_h1]:text-[16pt] [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-[14pt] [&_h2]:font-bold [&_img]:max-w-full [&_p]:mb-2 [&_p]:leading-relaxed [&_table]:w-full [&_td]:border [&_td]:border-neutral-300 [&_td]:p-1"
                  dangerouslySetInnerHTML={{ __html: html }}
                />
                {identidade === "padrao" &&
                  faixasBase.map((url) => (
                    <img
                      key={url}
                      src={url}
                      alt="Rodapé timbrado do escritório"
                      className="mt-auto block w-full"
                    />
                  ))}
              </div>
            </div>
          </ScrollArea>
        </Card>

        {/* Painel IA */}
        <aside className="w-full shrink-0 space-y-3 xl:w-[360px]">
          <Card className="flex flex-col rounded-2xl p-4">
            <div className="mb-3 flex items-center gap-2">
              <Sparkles size={15} className="text-primary" />
              <p className="text-sm font-medium">Assistente de Modelos</p>
            </div>

            <ScrollArea className="max-h-[240px]">
              <div className="space-y-2 pr-2">
                {mensagens.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    A IA altera o próprio documento: troca os dados por parâmetros, sem reescrever o
                    texto nem tirar o negrito.
                  </p>
                ) : (
                  mensagens.map((m, i) => (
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
                  ))
                )}
              </div>
            </ScrollArea>

            <div className="my-3 flex flex-wrap gap-1.5">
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
          </Card>

          {variaveis.length > 0 && (
            <Card className="rounded-2xl p-4">
              <p className="mb-2 text-sm font-medium">Parâmetros detectados</p>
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
    </div>
  );
}
