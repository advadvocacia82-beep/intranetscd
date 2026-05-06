// Aba "Pagamentos / PIX / TED" do módulo Cobranças e Pagamentos Asaas.
// Consome as edge functions: asaas-balance, asaas-create-transfer,
// asaas-list-transfers e asaas-payment-logs.

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Loader2, RefreshCw, Plus, Send, Wallet, ArrowDownToLine, Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

const fmtMoney = (v: number | null | undefined) =>
  `R$ ${(Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

type Transfer = {
  id: string;
  asaas_transfer_id: string | null;
  transfer_type: "PIX" | "TED" | "INTERNAL";
  pix_subtype: string | null;
  recipient_name: string | null;
  recipient_cpf_cnpj: string | null;
  bank_name: string | null;
  bank_code: string | null;
  agency: string | null;
  account: string | null;
  pix_key: string | null;
  pix_key_type: string | null;
  value: number;
  description: string | null;
  status: string;
  effective_date: string | null;
  receipt_url: string | null;
  error_message: string | null;
  created_at: string;
};

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  PENDING:          { label: "Pendente",     className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300" },
  BANK_PROCESSING:  { label: "Processando",  className: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300" },
  DONE:             { label: "Concluído",    className: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" },
  FAILED:           { label: "Falhou",       className: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300" },
  CANCELLED:        { label: "Cancelado",    className: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
};

async function callFn(path: string, opts: { method?: string; body?: any; query?: Record<string, string> } = {}) {
  const session = (await supabase.auth.getSession()).data.session;
  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
  const qs = opts.query ? "?" + new URLSearchParams(opts.query) : "";
  const res = await fetch(`https://${projectId}.supabase.co/functions/v1/${path}${qs}`, {
    method: opts.method || "GET",
    headers: {
      Authorization: `Bearer ${session?.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || "Erro");
  return data;
}

export default function PaymentsTab() {
  const [balance, setBalance] = useState<number | null>(null);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [openPix, setOpenPix] = useState(false);
  const [openTed, setOpenTed] = useState(false);

  async function loadAll(sync = false) {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (statusFilter !== "ALL") params.status = statusFilter;
      if (typeFilter !== "ALL") params.type = typeFilter;
      if (search) params.search = search;
      if (sync) params.sync = "1";
      const [b, t] = await Promise.all([
        callFn("asaas-balance").catch((e) => ({ balance: null, error: e.message })),
        callFn("asaas-list-transfers", { query: params }),
      ]);
      if (b.balance != null) setBalance(b.balance);
      setTransfers(t.transfers || []);
    } catch (e: any) {
      toast.error("Erro ao carregar pagamentos: " + e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(false); /* eslint-disable-next-line */ }, [statusFilter, typeFilter]);

  const stats = useMemo(() => {
    let sent = 0, pending = 0, failed = 0;
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    transfers.forEach((t) => {
      const v = Number(t.value) || 0;
      const created = new Date(t.created_at);
      if (t.status === "DONE" && created >= monthStart) sent += v;
      if (t.status === "PENDING" || t.status === "BANK_PROCESSING") pending += v;
      if (t.status === "FAILED") failed += v;
    });
    return { sent, pending, failed };
  }, [transfers]);

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Wallet className="w-3 h-3" /> Saldo Asaas</p>
            <p className="text-xl font-bold">{balance == null ? "—" : fmtMoney(balance)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Enviado este mês</p>
            <p className="text-xl font-bold text-green-600">{fmtMoney(stats.sent)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Pendentes</p>
            <p className="text-xl font-bold text-yellow-600">{fmtMoney(stats.pending)}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl shadow-sm">
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Falhas</p>
            <p className="text-xl font-bold text-red-600">{fmtMoney(stats.failed)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Ações */}
      <div className="flex flex-col md:flex-row gap-2">
        <Input
          placeholder="Buscar por nome, CPF/CNPJ, descrição..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && loadAll()}
          className="md:max-w-md"
        />
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos os tipos</SelectItem>
            <SelectItem value="PIX">PIX</SelectItem>
            <SelectItem value="TED">TED</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">Todos os status</SelectItem>
            <SelectItem value="PENDING">Pendente</SelectItem>
            <SelectItem value="BANK_PROCESSING">Processando</SelectItem>
            <SelectItem value="DONE">Concluído</SelectItem>
            <SelectItem value="FAILED">Falhou</SelectItem>
            <SelectItem value="CANCELLED">Cancelado</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => loadAll(true)} disabled={loading} className="gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Atualizar
        </Button>
        <Button onClick={() => setOpenPix(true)} className="gap-2">
          <Send className="w-4 h-4" /> Novo PIX
        </Button>
        <Button onClick={() => setOpenTed(true)} variant="secondary" className="gap-2">
          <ArrowDownToLine className="w-4 h-4" /> Nova TED
        </Button>
      </div>

      {/* Tabela */}
      <Card className="rounded-2xl shadow-sm">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Destinatário</TableHead>
                <TableHead>Banco / Chave</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transfers.length === 0 && !loading && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    Nenhuma transferência registrada.
                  </TableCell>
                </TableRow>
              )}
              {transfers.map((t) => {
                const st = STATUS_LABEL[t.status] || { label: t.status, className: "" };
                return (
                  <TableRow key={t.id}>
                    <TableCell className="text-sm whitespace-nowrap">
                      {format(new Date(t.created_at), "dd/MM/yyyy HH:mm")}
                    </TableCell>
                    <TableCell><Badge variant="outline">{t.transfer_type}</Badge></TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{t.recipient_name || "—"}</p>
                      {t.recipient_cpf_cnpj && <p className="text-xs text-muted-foreground">{t.recipient_cpf_cnpj}</p>}
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.transfer_type === "PIX"
                        ? (t.pix_key || (t.pix_subtype === "QRCODE" ? "QR Code" : "—"))
                        : `${t.bank_name || t.bank_code || "—"} • Ag ${t.agency} / Cc ${t.account}`}
                    </TableCell>
                    <TableCell className="text-right font-mono">{fmtMoney(t.value)}</TableCell>
                    <TableCell>
                      <Badge className={st.className}>{st.label}</Badge>
                      {t.error_message && <p className="text-[10px] text-red-600 mt-1 truncate max-w-[200px]" title={t.error_message}>{t.error_message}</p>}
                    </TableCell>
                    <TableCell className="text-right">
                      {t.receipt_url && (
                        <Button size="sm" variant="ghost" onClick={() => window.open(t.receipt_url!, "_blank")}>
                          <ExternalLink className="w-3 h-3" />
                        </Button>
                      )}
                      {t.asaas_transfer_id && (
                        <Button size="sm" variant="ghost" onClick={() => {
                          navigator.clipboard.writeText(t.asaas_transfer_id!);
                          toast.success("ID copiado!");
                        }}>
                          <Copy className="w-3 h-3" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <NewPixDialog open={openPix} onOpenChange={setOpenPix} onSent={() => loadAll(true)} />
      <NewTedDialog open={openTed} onOpenChange={setOpenTed} onSent={() => loadAll(true)} />
    </div>
  );
}

// -----------------------------------------------------------------------------
function NewPixDialog({ open, onOpenChange, onSent }: { open: boolean; onOpenChange: (v: boolean) => void; onSent: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    pix_subtype: "KEY" as "KEY" | "QRCODE" | "CPF" | "EMAIL" | "PHONE" | "EVP",
    pix_key: "",
    pix_qrcode_payload: "",
    recipient_name: "",
    recipient_cpf_cnpj: "",
    value: "",
    description: "",
  });

  function pixKeyType(): string {
    switch (form.pix_subtype) {
      case "CPF": return "CPF";
      case "EMAIL": return "EMAIL";
      case "PHONE": return "PHONE";
      case "EVP": return "EVP";
      default: return "CPF";
    }
  }

  async function submit() {
    if (!form.value || parseFloat(form.value) <= 0) {
      toast.error("Informe um valor válido"); return;
    }
    if (form.pix_subtype === "QRCODE" && !form.pix_qrcode_payload) {
      toast.error("Cole o código copia-e-cola do QR"); return;
    }
    if (form.pix_subtype !== "QRCODE" && !form.pix_key) {
      toast.error("Informe a chave PIX"); return;
    }
    if (!confirm(`Confirmar envio de PIX no valor de R$ ${form.value}?`)) return;

    setSubmitting(true);
    try {
      await callFn("asaas-create-transfer", {
        method: "POST",
        body: {
          transfer_type: "PIX",
          pix_subtype: form.pix_subtype,
          pix_key: form.pix_subtype === "QRCODE" ? undefined : form.pix_key,
          pix_key_type: form.pix_subtype === "QRCODE" ? undefined : pixKeyType(),
          pix_qrcode_payload: form.pix_subtype === "QRCODE" ? form.pix_qrcode_payload : undefined,
          recipient_name: form.recipient_name || undefined,
          recipient_cpf_cnpj: form.recipient_cpf_cnpj || undefined,
          value: parseFloat(form.value),
          description: form.description || undefined,
        },
      });
      toast.success("PIX enviado!");
      onOpenChange(false);
      onSent();
      setForm({ pix_subtype: "KEY", pix_key: "", pix_qrcode_payload: "", recipient_name: "", recipient_cpf_cnpj: "", value: "", description: "" });
    } catch (e: any) {
      toast.error("Falha: " + e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Novo PIX</DialogTitle>
          <DialogDescription>Envia transferência PIX pela conta Asaas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Tipo de PIX</Label>
            <Select value={form.pix_subtype} onValueChange={(v: any) => setForm({ ...form, pix_subtype: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="CPF">Chave CPF/CNPJ</SelectItem>
                <SelectItem value="EMAIL">Chave E-mail</SelectItem>
                <SelectItem value="PHONE">Chave Telefone</SelectItem>
                <SelectItem value="EVP">Chave aleatória (EVP)</SelectItem>
                <SelectItem value="QRCODE">QR Code (copia e cola)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {form.pix_subtype === "QRCODE" ? (
            <div>
              <Label>Código copia-e-cola *</Label>
              <Textarea rows={3} value={form.pix_qrcode_payload} onChange={(e) => setForm({ ...form, pix_qrcode_payload: e.target.value })} />
            </div>
          ) : (
            <div>
              <Label>Chave PIX *</Label>
              <Input value={form.pix_key} onChange={(e) => setForm({ ...form, pix_key: e.target.value })} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Nome do destinatário</Label>
              <Input value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} />
            </div>
            <div>
              <Label>CPF/CNPJ</Label>
              <Input value={form.recipient_cpf_cnpj} onChange={(e) => setForm({ ...form, recipient_cpf_cnpj: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Valor (R$) *</Label>
            <Input type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          </div>
          <div>
            <Label>Descrição</Label>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancelar</Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Enviar PIX
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewTedDialog({ open, onOpenChange, onSent }: { open: boolean; onOpenChange: (v: boolean) => void; onSent: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    recipient_name: "",
    recipient_cpf_cnpj: "",
    bank_code: "",
    bank_name: "",
    agency: "",
    account: "",
    account_digit: "",
    account_type: "CHECKING" as "CHECKING" | "SAVINGS",
    value: "",
    description: "",
  });

  async function submit() {
    if (!form.recipient_name || !form.recipient_cpf_cnpj || !form.bank_code || !form.agency || !form.account) {
      toast.error("Preencha todos os dados bancários"); return;
    }
    if (!form.value || parseFloat(form.value) <= 0) {
      toast.error("Informe um valor válido"); return;
    }
    if (!confirm(`Confirmar TED de R$ ${form.value} para ${form.recipient_name}?`)) return;

    setSubmitting(true);
    try {
      await callFn("asaas-create-transfer", {
        method: "POST",
        body: {
          transfer_type: "TED",
          ...form,
          value: parseFloat(form.value),
        },
      });
      toast.success("TED enviada!");
      onOpenChange(false);
      onSent();
      setForm({ recipient_name: "", recipient_cpf_cnpj: "", bank_code: "", bank_name: "", agency: "", account: "", account_digit: "", account_type: "CHECKING", value: "", description: "" });
    } catch (e: any) {
      toast.error("Falha: " + e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova TED</DialogTitle>
          <DialogDescription>Transferência para outra conta bancária via Asaas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Nome do titular *</Label>
              <Input value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} />
            </div>
            <div>
              <Label>CPF/CNPJ *</Label>
              <Input value={form.recipient_cpf_cnpj} onChange={(e) => setForm({ ...form, recipient_cpf_cnpj: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Código do banco (3 dígitos) *</Label>
              <Input value={form.bank_code} onChange={(e) => setForm({ ...form, bank_code: e.target.value })} placeholder="ex: 001, 341, 260" />
            </div>
            <div>
              <Label>Nome do banco</Label>
              <Input value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Agência *</Label>
              <Input value={form.agency} onChange={(e) => setForm({ ...form, agency: e.target.value })} />
            </div>
            <div>
              <Label>Conta *</Label>
              <Input value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} />
            </div>
            <div>
              <Label>Dígito</Label>
              <Input value={form.account_digit} onChange={(e) => setForm({ ...form, account_digit: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Tipo de conta</Label>
              <Select value={form.account_type} onValueChange={(v: any) => setForm({ ...form, account_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="CHECKING">Corrente</SelectItem>
                  <SelectItem value="SAVINGS">Poupança</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Valor (R$) *</Label>
              <Input type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </div>
          </div>
          <div>
            <Label>Descrição</Label>
            <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancelar</Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
            Enviar TED
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
export function PaymentLogsTab() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");

  async function load() {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (statusFilter !== "ALL") params.status = statusFilter;
      const data = await callFn("asaas-payment-logs", { query: params });
      setLogs(data.logs || []);
    } catch (e: any) {
      toast.error("Erro: " + e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [statusFilter]);

  return (
    <Card className="rounded-2xl shadow-sm">
      <CardContent className="pt-5">
        <div className="flex gap-2 mb-4">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos os status</SelectItem>
              <SelectItem value="DONE">Concluído</SelectItem>
              <SelectItem value="PENDING">Pendente</SelectItem>
              <SelectItem value="FAILED">Falhou</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={load} disabled={loading} className="gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Atualizar
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data/Hora</TableHead>
              <TableHead>Evento</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Destinatário</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Erro</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.length === 0 && !loading && (
              <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground">Nenhum log.</TableCell></TableRow>
            )}
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-sm whitespace-nowrap">{format(new Date(l.created_at), "dd/MM/yyyy HH:mm")}</TableCell>
                <TableCell><Badge variant="outline">{l.event_type}</Badge></TableCell>
                <TableCell className="text-sm">{l.transfer?.transfer_type || "—"}</TableCell>
                <TableCell className="text-sm">{l.transfer?.recipient_name || "—"}</TableCell>
                <TableCell className="text-right font-mono text-sm">{l.transfer?.value ? fmtMoney(l.transfer.value) : "—"}</TableCell>
                <TableCell>
                  {l.status && <Badge className={STATUS_LABEL[l.status]?.className}>{STATUS_LABEL[l.status]?.label || l.status}</Badge>}
                </TableCell>
                <TableCell className="text-xs text-red-600 max-w-[260px] truncate" title={l.error_message || ""}>{l.error_message || "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
