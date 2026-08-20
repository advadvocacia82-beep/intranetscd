import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { extractPdfText, extractDocxText } from "@/lib/fileExtract";
import { FileUp, Loader2, X, Stamp, Download } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  enviarTimbre,
  removerTimbre,
  timbrePathDoAgente,
  resolverTimbrePath,
  baixarTimbre,
  extrairTimbreVisual,
  urlAssinadaTimbre,
  type TimbreVisual,
} from "@/lib/timbreDocx";

interface Props {
  agentId: string | null;
  usarTimbrado: boolean;
  modeloNome: string | null;
  timbrePath?: string | null;
  tituloDocumento?: string | null;
  exibirTitulo?: boolean;
  onChange: (patch: {
    usar_papel_timbrado?: boolean;
    modelo_peticao_url?: string | null;
    modelo_peticao_nome?: string | null;
    peticao_timbre_path?: string | null;
    peticao_titulo?: string | null;
    peticao_exibir_titulo?: boolean;
  }) => void;
}

/** Seção "Papel timbrado e modelo" do formulário de agentes. */
export default function AgentTimbradoSection({
  agentId,
  usarTimbrado,
  modeloNome,
  timbrePath,
  tituloDocumento,
  exibirTitulo = false,
  onChange,
}: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [enviandoTimbre, setEnviandoTimbre] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timbreRef = useRef<HTMLInputElement>(null);

  // Resolve timbre efetivo (agente → padrão do escritório) e lê o visual real do .docx
  const previa = useQuery<{ path: string | null; origem: string; visual: TimbreVisual | null }>({
    queryKey: ["agent-timbre-previa", agentId ?? "novo", timbrePath ?? null],
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { path, origem } = await resolverTimbrePath(timbrePath);
      if (!path) return { path: null, origem, visual: null };
      try {
        const visual = await extrairTimbreVisual(await baixarTimbre(path));
        return { path, origem, visual };
      } catch (e) {
        console.error("[AgentTimbrado] prévia do timbre", e);
        return { path, origem, visual: null };
      }
    },
  });

  const enviarTimbreDocx = async (file: File) => {
    if (!agentId) {
      toast.error("Salve o agente antes de enviar o timbre");
      return;
    }
    if (!/\.docx$/i.test(file.name)) {
      toast.error("Envie o papel timbrado em .docx");
      return;
    }
    setEnviandoTimbre(true);
    try {
      const path = timbrePathDoAgente(agentId);
      await enviarTimbre(path, file);
      await supabase.from("intranet_agents").update({ peticao_timbre_path: path } as any).eq("id", agentId);
      onChange({ peticao_timbre_path: path });
      qc.invalidateQueries({ queryKey: ["agent-timbre-previa"] });
      toast.success("Papel timbrado (.docx) aplicado a este agente");
    } catch (e: any) {
      console.error("[AgentTimbrado] timbre", e);
      toast.error(e?.message || "Falha ao enviar o timbre");
    } finally {
      setEnviandoTimbre(false);
    }
  };

  const removerTimbreAgente = async () => {
    if (!agentId || !timbrePath) return;
    try {
      await removerTimbre(timbrePath);
    } catch (e) {
      console.warn("[AgentTimbrado] remoção do arquivo", e);
    }
    await supabase.from("intranet_agents").update({ peticao_timbre_path: null } as any).eq("id", agentId);
    onChange({ peticao_timbre_path: null });
    qc.invalidateQueries({ queryKey: ["agent-timbre-previa"] });
    toast.success("Timbre do agente removido — passará a usar o padrão do escritório");
  };

  const baixarParaConferencia = async () => {
    const path = previa.data?.path;
    if (!path) return;
    try {
      window.open(await urlAssinadaTimbre(path), "_blank");
    } catch (e: any) {
      toast.error(e?.message || "Falha ao gerar o link");
    }
  };

  const enviarModelo = async (file: File) => {
    if (!agentId) {
      toast.error("Salve o agente antes de enviar o modelo de petição");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("O modelo deve ter no máximo 20 MB");
      return;
    }
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "docx").toLowerCase();
      const path = `modelos-peticao/${agentId}/modelo.${ext}`;
      const { error } = await supabase.storage
        .from("identidade-visual")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (error) throw error;
      await supabase
        .from("intranet_agents")
        .update({ modelo_peticao_url: path, modelo_peticao_nome: file.name } as any)
        .eq("id", agentId);
      onChange({ modelo_peticao_url: path, modelo_peticao_nome: file.name });

      // Extrai o texto do modelo e registra como MODELO PRINCIPAL do agente,
      // para que a estrutura entre no contexto do prompt em toda geração.
      try {
        const texto = /\.pdf$/i.test(file.name) ? await extractPdfText(file) : await extractDocxText(file);
        if (texto?.trim() && user?.id) {
          await supabase
            .from("ai_training_documents")
            .update({ is_primary: false })
            .eq("agent_id", agentId)
            .eq("is_primary", true);
          await supabase.from("ai_training_documents").insert({
            agent_id: agentId,
            user_id: user.id,
            title: `MODELO DE PETIÇÃO — ${file.name}`,
            file_name: file.name,
            file_url: path,
            content_type: file.type || null,
            file_size_bytes: file.size,
            status: "ready",
            content: texto.slice(0, 200000),
            is_primary: true,
          } as any);
        }
      } catch (err) {
        console.error("[AgentTimbrado] extração do modelo", err);
      }

      toast.success("Modelo de petição enviado");
    } catch (e: any) {
      console.error("[AgentTimbrado] upload", e);
      toast.error(e?.message || "Falha ao enviar o modelo");
    } finally {
      setUploading(false);
    }
  };

  const removerModelo = async () => {
    if (!agentId) return;
    await supabase
      .from("intranet_agents")
      .update({ modelo_peticao_url: null, modelo_peticao_nome: null } as any)
      .eq("id", agentId);
    onChange({ modelo_peticao_url: null, modelo_peticao_nome: null });
    toast.success("Modelo removido");
  };

  const visual = previa.data?.visual ?? null;

  return (
    <div className="col-span-2 space-y-3 border rounded-lg p-4">
      <div className="flex items-center gap-2">
        <Stamp className="h-4 w-4 text-primary" />
        <h4 className="font-semibold text-sm">Papel timbrado e modelo</h4>
      </div>

      <div className="flex items-center justify-between border rounded-lg p-3">
        <div>
          <Label>Usar papel timbrado do escritório</Label>
          <p className="text-xs text-muted-foreground">
            Aplica o arquivo .docx timbrado (cabeçalho gráfico, logomarca e rodapé) ao baixar as respostas em Word ou PDF.
          </p>
        </div>
        <Switch checked={usarTimbrado} onCheckedChange={(v) => onChange({ usar_papel_timbrado: v })} />
      </div>

      <div className="space-y-2">
        <Label>Papel timbrado deste agente (.docx)</Label>
        <p className="text-xs text-muted-foreground">
          Envie o papel timbrado real do escritório em .docx. Se este agente não tiver um, será usado o timbre padrão
          configurado em Configurações → Identidade Visual.
        </p>
        <input
          ref={timbreRef}
          type="file"
          accept=".docx"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && enviarTimbreDocx(e.target.files[0])}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={enviandoTimbre}
            onClick={() => (agentId ? timbreRef.current?.click() : toast.error("Salve o agente antes de enviar o timbre"))}
          >
            {enviandoTimbre ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <FileUp className="h-3.5 w-3.5 mr-1.5" />
            )}
            {timbrePath ? "Substituir timbre" : "Enviar timbre .docx"}
          </Button>
          {previa.data?.path && (
            <Button type="button" variant="ghost" size="sm" onClick={baixarParaConferencia}>
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Baixar para conferência
            </Button>
          )}
          {timbrePath && (
            <button
              type="button"
              onClick={removerTimbreAgente}
              className="inline-flex items-center gap-1 text-xs bg-muted rounded-md px-2 py-1"
            >
              Timbre próprio <X className="h-3 w-3" />
            </button>
          )}
          {!timbrePath && previa.data?.origem === "padrao" && (
            <span className="text-xs text-muted-foreground">Usando o timbre padrão do escritório</span>
          )}
          {!agentId && <span className="text-xs text-amber-500">Salve o agente antes de enviar o timbre</span>}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Label>Título do documento</Label>
          <Input
            value={tituloDocumento ?? ""}
            placeholder="Ex.: Petição Inicial"
            onChange={(e) => onChange({ peticao_titulo: e.target.value })}
          />
        </div>
        <div className="flex items-center justify-between border rounded-lg p-3">
          <Label className="text-xs">Exibir o título no topo do documento</Label>
          <Switch checked={exibirTitulo} onCheckedChange={(v) => onChange({ peticao_exibir_titulo: v })} />
        </div>
      </div>

      <div className="space-y-2">
        <Label>Modelo de petição base (opcional)</Label>
        <p className="text-xs text-muted-foreground">
          Envie um .docx ou .pdf. O agente vai seguir a mesma estrutura, ordem de seções e formatação ao gerar a peça.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".docx,.pdf"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && enviarModelo(e.target.files[0])}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5 mr-1.5" />}
            {modeloNome ? "Substituir modelo" : "Enviar modelo"}
          </Button>
          {modeloNome && (
            <span className="inline-flex items-center gap-1.5 text-xs bg-muted rounded-md px-2 py-1">
              {modeloNome}
              <button type="button" onClick={removerModelo} aria-label="Remover modelo">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      </div>

      {usarTimbrado && (
        <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Prévia real do papel timbrado (extraída do .docx)</p>
          {previa.isLoading ? (
            <Skeleton className="h-64 w-full" />
          ) : visual ? (
            (() => {
              const m = visual.margens;
              const pctEsq = (m.esquerda / 210) * 100;
              const pctDir = (m.direita / 210) * 100;
              const utilPct = Math.max(10, 100 - pctEsq - pctDir);
              const razao = (f: typeof visual.header) =>
                f.razao ?? (f.larguraMm && f.alturaMm ? f.alturaMm / f.larguraMm : null);
              const faixa = (f: typeof visual.header, alt: string, tipo: "header" | "footer") => {
                const r = razao(f);
                return (
                  <div className="shrink-0" style={{ marginLeft: `${pctEsq}%`, width: `${utilPct}%` }}>
                    <img
                      src={f.imagemDataUrl!}
                      alt={alt}
                      data-timbre-faixa={tipo}
                      style={{ aspectRatio: r ? String(1 / r) : undefined, height: "auto", width: "100%" }}
                      className="block shrink-0"
                    />
                  </div>
                );
              };
              return (
                <div className="mx-auto w-full max-w-[380px] aspect-[210/297] bg-white text-black rounded-md border shadow-sm flex flex-col overflow-hidden">
                  <div className="shrink-0" style={{ paddingTop: `${(m.header / 297) * 100}%` }}>
                    {visual.header.imagemDataUrl ? (
                      faixa(visual.header, "Cabeçalho do papel timbrado", "header")
                    ) : visual.header.linhas.length ? (
                      <div className="px-6 text-center text-[7px] text-gray-600 space-y-0.5">
                        {visual.header.linhas.map((l, i) => (
                          <p key={i}>{l}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center text-[9px] text-gray-400">(sem cabeçalho no arquivo)</p>
                    )}
                  </div>
                  <div className="flex-1 basis-auto min-h-0 px-6 py-4 text-[8px] leading-relaxed text-justify text-gray-700 space-y-2 overflow-hidden">
                    {exibirTitulo && tituloDocumento?.trim() && (
                      <p className="text-center font-bold uppercase">{tituloDocumento}</p>
                    )}
                    <p className="font-semibold">EXCELENTÍSSIMO(A) SENHOR(A) DOUTOR(A) JUIZ(A)…</p>
                    <p>
                      Corpo de exemplo para conferir como o texto da peça fica posicionado entre o cabeçalho e o rodapé
                      do papel timbrado real do escritório.
                    </p>
                  </div>
                  <div className="shrink-0" style={{ paddingBottom: `${(m.footer / 297) * 100}%` }}>
                    {visual.footer.imagemDataUrl ? (
                      faixa(visual.footer, "Rodapé do papel timbrado", "footer")
                    ) : visual.footer.linhas.length ? (
                      <div className="px-4 text-center text-[7px] text-gray-500 space-y-0.5">
                        {visual.footer.linhas.map((l, i) => (
                          <p key={i}>{l}</p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center text-[7px] text-gray-400">(sem rodapé no arquivo)</p>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <p className="text-xs text-muted-foreground">
              Nenhum papel timbrado .docx configurado. Envie um acima ou defina o timbre padrão em Configurações →
              Identidade Visual. Sem timbre, a exportação sai limpa (sem cabeçalho/rodapé).
            </p>
          )}
        </div>
      )}

    </div>
  );
}
