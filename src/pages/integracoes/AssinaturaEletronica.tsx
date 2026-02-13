import { useState } from "react";
import { FileSignature, Plus, Eye, Clock, CheckCircle2, XCircle, Loader2, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAssinaturas } from "@/hooks/useIntegracoes";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusConfig: Record<string, { icon: React.ReactNode; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  enviado: { icon: <Clock className="w-3.5 h-3.5" />, variant: "outline" },
  visualizado: { icon: <Eye className="w-3.5 h-3.5" />, variant: "secondary" },
  parcialmente_assinado: { icon: <FileSignature className="w-3.5 h-3.5" />, variant: "outline" },
  assinado: { icon: <CheckCircle2 className="w-3.5 h-3.5" />, variant: "default" },
  recusado: { icon: <XCircle className="w-3.5 h-3.5" />, variant: "destructive" },
  expirado: { icon: <Clock className="w-3.5 h-3.5" />, variant: "destructive" },
};

export default function AssinaturaEletronica() {
  const { solicitacoes, criarSolicitacao } = useAssinaturas();
  const [dialog, setDialog] = useState(false);
  const [detailDialog, setDetailDialog] = useState<any>(null);
  const [form, setForm] = useState({ documento_nome: "", documento_url: "", signatariosText: "", data_expiracao: "" });

  const list = solicitacoes.data || [];

  const handleCreate = () => {
    const signatarios = form.signatariosText
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [nome, email] = line.split(",").map((s) => s.trim());
        return { nome: nome || "", email: email || "", status: "pendente", assinado_em: null };
      });

    criarSolicitacao.mutate(
      {
        documento_nome: form.documento_nome,
        documento_url: form.documento_url,
        signatarios,
        data_expiracao: form.data_expiracao || null,
      },
      {
        onSuccess: () => {
          setDialog(false);
          setForm({ documento_nome: "", documento_url: "", signatariosText: "", data_expiracao: "" });
        },
      }
    );
  };

  // Stats
  const total = list.length;
  const assinados = list.filter((s: any) => s.status === "assinado").length;
  const pendentes = list.filter((s: any) => ["enviado", "visualizado", "parcialmente_assinado"].includes(s.status)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <FileSignature className="w-7 h-7 text-primary" />
            Assinatura Eletrônica
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Envie documentos para assinatura digital e acompanhe o status</p>
        </div>
        <Button onClick={() => setDialog(true)}><Plus className="w-4 h-4 mr-2" />Nova Solicitação</Button>
      </div>

      {/* Stats */}
      <div className="grid gap-4 grid-cols-3">
        {[
          { label: "Total", value: total, icon: FileText },
          { label: "Assinados", value: assinados, icon: CheckCircle2 },
          { label: "Pendentes", value: pendentes, icon: Clock },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="pt-4 flex items-center gap-3">
              <m.icon className="w-5 h-5 text-primary" />
              <div>
                <p className="text-2xl font-bold">{m.value}</p>
                <p className="text-xs text-muted-foreground">{m.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Documento</TableHead>
                <TableHead>Signatários</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Data</TableHead>
                <TableHead>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {solicitacoes.isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
              ) : list.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nenhuma solicitação de assinatura</TableCell></TableRow>
              ) : list.map((s: any) => {
                const st = statusConfig[s.status] || statusConfig.enviado;
                const sigs = Array.isArray(s.signatarios) ? s.signatarios : [];
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.documento_nome}</TableCell>
                    <TableCell className="text-xs">{sigs.length} signatário(s)</TableCell>
                    <TableCell>
                      <Badge variant={st.variant} className="flex items-center gap-1 w-fit text-xs capitalize">
                        {st.icon}{s.status.replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{format(new Date(s.created_at), "dd/MM/yy", { locale: ptBR })}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="ghost" onClick={() => setDetailDialog(s)}>
                        <Eye className="w-3.5 h-3.5 mr-1" />Detalhes
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Dialog */}
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Solicitação de Assinatura</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome do Documento</Label>
              <Input value={form.documento_nome} onChange={(e) => setForm((p) => ({ ...p, documento_nome: e.target.value }))} placeholder="Ex: Contrato de Prestação de Serviços" />
            </div>
            <div className="space-y-2">
              <Label>URL do Documento</Label>
              <Input value={form.documento_url} onChange={(e) => setForm((p) => ({ ...p, documento_url: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="space-y-2">
              <Label>Signatários (um por linha: Nome, Email)</Label>
              <textarea
                className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={form.signatariosText}
                onChange={(e) => setForm((p) => ({ ...p, signatariosText: e.target.value }))}
                placeholder={"João Silva, joao@email.com\nMaria Santos, maria@email.com"}
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Data de Expiração (opcional)</Label>
              <Input type="datetime-local" value={form.data_expiracao} onChange={(e) => setForm((p) => ({ ...p, data_expiracao: e.target.value }))} />
            </div>
            <Button onClick={handleCreate} className="w-full" disabled={!form.documento_nome || !form.documento_url || !form.signatariosText || criarSolicitacao.isPending}>
              {criarSolicitacao.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Enviar para Assinatura
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={!!detailDialog} onOpenChange={() => setDetailDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{detailDialog?.documento_nome}</DialogTitle></DialogHeader>
          {detailDialog && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Badge variant={statusConfig[detailDialog.status]?.variant || "secondary"} className="capitalize">
                  {detailDialog.status.replace(/_/g, " ")}
                </Badge>
                <span className="text-xs text-muted-foreground">Criado em {format(new Date(detailDialog.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</span>
              </div>
              {detailDialog.data_expiracao && (
                <p className="text-xs text-muted-foreground">Expira em: {format(new Date(detailDialog.data_expiracao), "dd/MM/yyyy HH:mm", { locale: ptBR })}</p>
              )}
              <div>
                <Label className="text-sm font-medium">Signatários</Label>
                <div className="mt-2 space-y-2">
                  {(Array.isArray(detailDialog.signatarios) ? detailDialog.signatarios : []).map((sig: any, i: number) => (
                    <div key={i} className="flex items-center justify-between bg-muted/50 rounded-md p-2">
                      <div>
                        <p className="text-sm font-medium">{sig.nome}</p>
                        <p className="text-xs text-muted-foreground">{sig.email}</p>
                      </div>
                      <Badge variant={sig.status === "assinado" ? "default" : "secondary"} className="capitalize text-xs">{sig.status}</Badge>
                    </div>
                  ))}
                </div>
              </div>
              {detailDialog.documento_url && (
                <Button variant="outline" className="w-full" onClick={() => window.open(detailDialog.documento_url, "_blank")}>
                  <FileText className="w-4 h-4 mr-2" />Ver Documento
                </Button>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
