import { dataBrDeIso } from "@/lib/prazos-processuais";
import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { useDecisaoById } from "@/hooks/useDecisoesFavoraveis";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Pencil, Share2, FileText, Gavel } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";

export default function DecisaoDetalhes() {
  const { id } = useParams<{ id: string }>();
  const { data: decisao, isLoading } = useDecisaoById(id);
  const { user } = useAuth();
  const [shareOpen, setShareOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [shareMsg, setShareMsg] = useState("");

  const handleShare = async () => {
    if (!shareEmail.trim()) {
      toast.error("Informe o e-mail do destinatário");
      return;
    }
    // Store the share intent (simplified — no user lookup)
    const { error } = await supabase.from("decisao_compartilhamentos").insert({
      decisao_id: id!,
      remetente_id: user!.id,
      destinatario_id: user!.id, // placeholder
      mensagem: `Compartilhado com ${shareEmail}: ${shareMsg}`,
    });
    if (error) {
      toast.error("Erro ao compartilhar");
    } else {
      toast.success(`Estratégia compartilhada com ${shareEmail}`);
      setShareOpen(false);
      setShareEmail("");
      setShareMsg("");
    }
  };

  if (isLoading) {
    return <ModulePage title="Carregando..." description="" icon={Gavel}><p className="text-muted-foreground">Carregando detalhes da decisão...</p></ModulePage>;
  }

  if (!decisao) {
    return <ModulePage title="Não encontrada" description="" icon={Gavel}><p className="text-muted-foreground">Decisão não encontrada.</p></ModulePage>;
  }

  return (
    <ModulePage title="Detalhes da Decisão" description={decisao.titulo} icon={Gavel}>
      <div className="space-y-6">
        {/* Header actions */}
        <div className="flex flex-wrap gap-2">
          <Link to="/juridico/decisoes-favoraveis">
            <Button variant="outline"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar</Button>
          </Link>
          <Link to={`/juridico/decisoes-favoraveis/${id}/editar`}>
            <Button variant="outline"><Pencil className="mr-2 h-4 w-4" /> Editar</Button>
          </Link>
          <Button variant="outline" onClick={() => setShareOpen(true)}>
            <Share2 className="mr-2 h-4 w-4" /> Compartilhar Estratégia
          </Button>
        </div>

        {/* Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Título/Assunto</label>
              <p className="text-sm mt-1">{decisao.titulo}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground uppercase">Número do Processo</label>
              <p className="text-sm font-mono mt-1">{decisao.numero_processo}</p>
            </div>
            <div className="flex gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Área do Direito</label>
                <div className="mt-1"><Badge variant="secondary">{decisao.area_direito}</Badge></div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Tipo de Ação</label>
                <div className="mt-1"><Badge variant="outline">{decisao.tipo_acao}</Badge></div>
              </div>
            </div>
            <div className="flex gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Tribunal</label>
                <p className="text-sm mt-1">{decisao.tribunal}</p>
              </div>
              {decisao.instancia && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground uppercase">Instância</label>
                  <p className="text-sm mt-1">{decisao.instancia}</p>
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-muted-foreground uppercase">Data da Decisão</label>
                <p className="text-sm mt-1">{dataBrDeIso(decisao.data_decisao)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Ementa */}
        <div>
          <label className="text-xs font-medium text-muted-foreground uppercase">Ementa</label>
          <div className="mt-2 p-4 rounded-md border bg-muted/30 text-sm whitespace-pre-wrap">{decisao.ementa}</div>
        </div>

        {/* Estratégias */}
        <div>
          <label className="text-xs font-medium text-muted-foreground uppercase">Estratégias Utilizadas</label>
          <div className="mt-2 p-4 rounded-md border bg-muted/30 text-sm whitespace-pre-wrap">{decisao.estrategias}</div>
        </div>
      </div>

      {/* Share Dialog */}
      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Compartilhar Estratégia</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">Para (e-mail)</label>
              <Input value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} placeholder="email@exemplo.com" />
            </div>
            <div>
              <label className="text-sm font-medium">Mensagem (opcional)</label>
              <Textarea value={shareMsg} onChange={(e) => setShareMsg(e.target.value)} placeholder="Escreva uma mensagem..." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShareOpen(false)}>Cancelar</Button>
            <Button onClick={handleShare}>Enviar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
