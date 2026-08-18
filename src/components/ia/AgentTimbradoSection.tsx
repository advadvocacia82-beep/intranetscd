import { useRef, useState } from "react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useIdentidadeVisual } from "@/hooks/useIdentidadeVisual";
import { aplicarPlaceholders } from "@/lib/papelTimbrado";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { extractPdfText, extractDocxText } from "@/lib/fileExtract";
import { FileUp, Loader2, X, Stamp } from "lucide-react";

interface Props {
  agentId: string | null;
  usarTimbrado: boolean;
  modeloNome: string | null;
  onChange: (patch: { usar_papel_timbrado?: boolean; modelo_peticao_url?: string | null; modelo_peticao_nome?: string | null }) => void;
}

/** Seção "Papel timbrado e modelo" do formulário de agentes. */
export default function AgentTimbradoSection({ agentId, usarTimbrado, modeloNome, onChange }: Props) {
  const { data: identidade } = useIdentidadeVisual();
  const { user } = useAuth();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const cabecalho = aplicarPlaceholders(identidade?.cabecalho_html ?? "", identidade);
  const rodape = aplicarPlaceholders(identidade?.rodape_html ?? "", identidade);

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
            Aplica o cabeçalho e o rodapé configurados ao baixar as respostas em Word ou PDF.
          </p>
        </div>
        <Switch checked={usarTimbrado} onCheckedChange={(v) => onChange({ usar_papel_timbrado: v })} />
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
          <p className="text-xs font-medium text-muted-foreground">Prévia do papel timbrado aplicado</p>
          {identidade ? (
            <div className="bg-background rounded-md p-3 text-[11px] leading-relaxed">
              <div className="border-b pb-2 text-center" dangerouslySetInnerHTML={{ __html: cabecalho }} />
              <p className="py-4 text-center text-muted-foreground">[ conteúdo da resposta do agente ]</p>
              <div className="border-t pt-2 text-center" dangerouslySetInnerHTML={{ __html: rodape }} />
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Nenhuma identidade visual configurada ainda. Configure em Configurações → Identidade Visual.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
