// Central de Inadimplência — Painel ADVBOX
// Consome diretamente `asaas_charges` (Asaas) sem depender das tabelas locais.
// Sub-abas: Inadimplentes | Próximos vencimentos (7d) | Resumo executivo

import { hojeFortaleza } from "@/lib/inadimplencia";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle, CalendarClock, BarChart3, ExternalLink, Copy, MessageCircle,
  Mail, Search, Wallet, Users, Clock, TrendingUp,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { obterCobrancaParaImpressao } from "@/lib/asaas-cobranca";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import GerarPixButton from "@/components/financeiro/GerarPixButton";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import { useCustomerNameMaps } from "@/hooks/useCustomerNameMaps";
import { resolveCustomerNameDetailed } from "@/lib/customer-name";
import { cn } from "@/lib/utils";

const BRL = (v: number) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const fmtDate = (s: string | null | undefined) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
};

const fmtDoc = (d: string | null | undefined) => {
  if (!d) return "—";
  const n = String(d).replace(/\D/g, "");
  if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return d;
};

type Charge = {
  id: string;
  asaas_id: string;
  asaas_customer_id: string | null;
  customer_name: string | null;
  customer_cpf_cnpj: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  billing_type: string | null;
  value: number;
  due_date: string | null;
  description: string | null;
  status: string;
  payment_date: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  pix_payload: string | null;
  pix_qr_code: string | null;
};

const OPEN_STATUSES = ["OVERDUE", "PENDING", "AWAITING_PAYMENT", "AWAITING_RISK_ANALYSIS"];

function todayStr() {
  return hojeFortaleza();
}

function diasEntre(a: string, b: string) {
  const da = new Date(a + "T00:00:00").getTime();
  const db = new Date(b + "T00:00:00").getTime();
  return Math.round((db - da) / 86400000);
}

function isOverdue(c: Charge) {
  if (c.status === "OVERDUE") return true;
  if (!c.due_date) return false;
  return c.due_date < todayStr() && OPEN_STATUSES.includes(c.status);
}

function isOpen(c: Charge) {
  return OPEN_STATUSES.includes(c.status);
}

export default function InadimplenciaTab() {
  const { data: charges = [], isLoading } = useQuery({
    queryKey: ["asaas_charges_inadimplencia"],
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("asaas_charges")
        .select(
          "id, asaas_id, asaas_customer_id, customer_name, customer_cpf_cnpj, customer_email, customer_phone, billing_type, value, due_date, description, status, payment_date, invoice_url, bank_slip_url, pix_payload, pix_qr_code"
        )
        .in("status", OPEN_STATUSES)
        .order("due_date", { ascending: true })
        .limit(5000);
      if (error) throw error;
      return (data as Charge[]) || [];
    },
  });

  const maps = useCustomerNameMaps();

  const enriched = useMemo(() => {
    return charges.map((c) => {
      const det = resolveCustomerNameDetailed({
        saved: c.customer_name,
        asaasCustomerId: c.asaas_customer_id ?? null,
        asaasChargeId: c.asaas_id ?? null,
        descricao: c.description,
        tipo: "receita",
        asaasCustomerNames: maps.asaasMap,
        asaasChargeNames: maps.asaasChargeMap,
        advboxCustomerNames: maps.advboxMap,
        advboxTransactionNames: maps.advboxTransactionMap,
        advboxLawsuitNames: maps.advboxLawsuitMap,
        processosLocaisNames: maps.processosLocaisMap,
      });
      const today = todayStr();
      const due = c.due_date || today;
      const diasAtraso = isOverdue(c) ? Math.max(0, diasEntre(due, today)) : 0;
      const diasParaVencer = !isOverdue(c) ? diasEntre(today, due) : 0;
      return {
        ...c,
        cliente_nome_resolved: det.name || "Cliente",
        diasAtraso,
        diasParaVencer,
      };
    });
  }, [charges, maps]);

  const vencidas = useMemo(
    () => enriched.filter(isOverdue).sort((a, b) => b.diasAtraso - a.diasAtraso),
    [enriched]
  );

  const proximas7 = useMemo(
    () =>
      enriched
        .filter((c) => !isOverdue(c) && c.diasParaVencer >= 0 && c.diasParaVencer <= 7)
        .sort((a, b) => a.diasParaVencer - b.diasParaVencer),
    [enriched]
  );

  // ====== Resumo ======
  const totalAtraso = vencidas.reduce((s, c) => s + Number(c.value || 0), 0);
  const clientesInad = new Set(
    vencidas.map((c) => c.asaas_customer_id || c.customer_cpf_cnpj || c.cliente_nome_resolved)
  ).size;
  const totalProximos = proximas7.reduce((s, c) => s + Number(c.value || 0), 0);
  const criticas30 = vencidas.filter((c) => c.diasAtraso >= 30);

  return (
    <div className="space-y-4">
      {/* Cards executivos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <ExecCard icon={Users} label="Clientes inadimplentes" value={String(clientesInad)} tone="destructive" />
        <ExecCard icon={Wallet} label="Valor total em atraso" value={BRL(totalAtraso)} tone="destructive" />
        <ExecCard icon={AlertTriangle} label="Cobranças vencidas" value={String(vencidas.length)} tone="warning" sub={`${criticas30.length} crítica(s) +30d`} />
        <ExecCard icon={TrendingUp} label="Vence em 7 dias" value={BRL(totalProximos)} tone="primary" sub={`${proximas7.length} cobrança(s)`} />
      </div>

      <Tabs defaultValue="vencidas" className="space-y-4">
        <TabsList>
          <TabsTrigger value="vencidas" className="gap-2">
            <AlertTriangle size={14} /> Inadimplentes ({vencidas.length})
          </TabsTrigger>
          <TabsTrigger value="proximas" className="gap-2">
            <CalendarClock size={14} /> Vence em 7 dias ({proximas7.length})
          </TabsTrigger>
          <TabsTrigger value="resumo" className="gap-2">
            <BarChart3 size={14} /> Resumo
          </TabsTrigger>
        </TabsList>

        <TabsContent value="vencidas">
          <ChargesTable rows={vencidas} kind="vencidas" isLoading={isLoading} />
        </TabsContent>

        <TabsContent value="proximas">
          <ChargesTable rows={proximas7} kind="proximas" isLoading={isLoading} />
        </TabsContent>

        <TabsContent value="resumo">
          <ResumoExecutivo
            totalAtraso={totalAtraso}
            qtdVencidas={vencidas.length}
            qtdClientes={clientesInad}
            totalProximos={totalProximos}
            qtdProximos={proximas7.length}
            criticas30={criticas30.length}
            valorCriticas30={criticas30.reduce((s, c) => s + Number(c.value || 0), 0)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ExecCard({
  icon: Icon, label, value, sub, tone,
}: {
  icon: any; label: string; value: string; sub?: string;
  tone: "destructive" | "warning" | "primary" | "success";
}) {
  const ring =
    tone === "destructive" ? "border-red-200 dark:border-red-900/50" :
    tone === "warning"     ? "border-amber-200 dark:border-amber-900/50" :
    tone === "success"     ? "border-emerald-200 dark:border-emerald-900/50" :
                             "border-blue-200 dark:border-blue-900/50";
  const ic =
    tone === "destructive" ? "text-red-600" :
    tone === "warning"     ? "text-amber-600" :
    tone === "success"     ? "text-emerald-600" : "text-blue-600";
  return (
    <Card className={cn("border-2", ring)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <Icon size={16} className={ic} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-mono">{value}</div>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

type FilterKey = "todos" | "vencidos" | "hoje" | "7d" | "15d" | "30d";

function ChargesTable({
  rows, kind, isLoading,
}: {
  rows: Array<Charge & { cliente_nome_resolved: string; diasAtraso: number; diasParaVencer: number }>;
  kind: "vencidas" | "proximas";
  isLoading: boolean;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("todos");
  const [filter, setFilter] = useState<FilterKey>("todos");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const today = todayStr();
    return rows.filter((r) => {
      if (status !== "todos" && r.status !== status) return false;
      if (filter === "vencidos" && !isOverdue(r)) return false;
      if (filter === "hoje" && r.due_date !== today) return false;
      if (filter === "7d" && !(r.diasParaVencer >= 0 && r.diasParaVencer <= 7)) return false;
      if (filter === "15d" && !(r.diasParaVencer >= 0 && r.diasParaVencer <= 15)) return false;
      if (filter === "30d" && !(r.diasParaVencer >= 0 && r.diasParaVencer <= 30)) return false;
      if (!term) return true;
      const haystack = [
        r.cliente_nome_resolved, r.customer_cpf_cnpj, r.customer_email,
        r.customer_phone, r.description, String(r.value),
      ].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(term);
    });
  }, [rows, q, status, filter]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <CardTitle className="text-base">
            {kind === "vencidas" ? "Cobranças vencidas" : "Próximos vencimentos (7 dias)"}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cliente, CPF, e-mail, valor…"
                className="pl-7 h-9 w-64"
              />
            </div>
            {kind === "proximas" && (
              <Select value={filter} onValueChange={(v) => setFilter(v as FilterKey)}>
                <SelectTrigger className="h-9 w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos (7 dias)</SelectItem>
                  <SelectItem value="hoje">Vence hoje</SelectItem>
                  <SelectItem value="7d">Vence em 7 dias</SelectItem>
                  <SelectItem value="15d">Vence em 15 dias</SelectItem>
                  <SelectItem value="30d">Vence em 30 dias</SelectItem>
                </SelectContent>
              </Select>
            )}
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="h-9 w-40"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos status</SelectItem>
                <SelectItem value="OVERDUE">Vencida</SelectItem>
                <SelectItem value="PENDING">Pendente</SelectItem>
                <SelectItem value="AWAITING_PAYMENT">Aguardando pagamento</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>CPF/CNPJ</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>{kind === "vencidas" ? "Atraso" : "Faltam"}</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Carregando cobranças…</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Nenhuma cobrança encontrada.</TableCell></TableRow>
              ) : filtered.map((r) => (
                <ChargeRow key={r.id} c={r} kind={kind} />
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function ChargeRow({
  c, kind,
}: {
  c: Charge & { cliente_nome_resolved: string; diasAtraso: number; diasParaVencer: number };
  kind: "vencidas" | "proximas";
}) {
  const statusBadge =
    c.status === "OVERDUE"
      ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
      : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";

  const diasBadge =
    kind === "vencidas"
      ? "bg-red-100 text-red-700"
      : c.diasParaVencer <= 1
      ? "bg-amber-100 text-amber-700"
      : "bg-blue-100 text-blue-700";

  // Regra de ouro: nada de link salvo. Confirmamos a cobrança no Asaas na hora
  // e usamos o endereço oficial devolvido para esta parcela.
  async function obterLinkAtual(): Promise<string | null> {
    if (!c.asaas_id) {
      toast.warning("Esta cobrança não possui identificação no Asaas.");
      return null;
    }
    try {
      const { url } = await obterCobrancaParaImpressao(String(c.asaas_id));
      return url;
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível confirmar esta cobrança no Asaas.", {
        duration: 9000,
      });
      return null;
    }
  }

  async function copyLink() {
    const link = await obterLinkAtual();
    if (!link) return;
    await navigator.clipboard.writeText(link);
    toast.success("Link confirmado no Asaas e copiado");
  }

  async function openLink() {
    const link = await obterLinkAtual();
    if (!link) return;
    window.open(link, "_blank", "noopener,noreferrer");
  }

  async function sendWhatsApp() {
    const phone = (c.customer_phone || "").replace(/\D/g, "");
    if (!phone) return toast.warning("Cliente sem telefone cadastrado.");
    const link = await obterLinkAtual();
    if (!link) return;
    const num = phone.length <= 11 ? `55${phone}` : phone;
    const msg =
      `Olá, ${c.cliente_nome_resolved}.\n\n` +
      `Identificamos uma cobrança em aberto no valor de ${BRL(Number(c.value || 0))}, ` +
      `${isOverdue(c) ? "vencida" : "com vencimento"} em ${fmtDate(c.due_date)}.\n\n` +
      `Segue o link para pagamento:\n${link}\n\n` +
      `Em caso de dúvidas estamos à disposição.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }

  async function sendEmail() {
    if (!c.customer_email) return toast.warning("Cliente sem e-mail.");
    const link = await obterLinkAtual();
    if (!link) return;
    const subject = `Cobrança em aberto — ${BRL(Number(c.value || 0))}`;
    const body =
      `Olá, ${c.cliente_nome_resolved}.\n\n` +
      `Identificamos uma cobrança em aberto no valor de ${BRL(Number(c.value || 0))}, ` +
      `${isOverdue(c) ? "vencida" : "com vencimento"} em ${fmtDate(c.due_date)}.\n\n` +
      `Link para pagamento: ${link}\n\n` +
      `Em caso de dúvidas estamos à disposição.`;
    window.location.href = `mailto:${c.customer_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <TableRow>
      <TableCell className="font-medium">{c.cliente_nome_resolved}</TableCell>
      <TableCell className="font-mono text-xs">{fmtDoc(c.customer_cpf_cnpj)}</TableCell>
      <TableCell className="text-xs">
        <div>{c.customer_phone || "—"}</div>
        <div className="text-muted-foreground">{c.customer_email || ""}</div>
      </TableCell>
      <TableCell className="text-right font-mono">{BRL(Number(c.value || 0))}</TableCell>
      <TableCell>{fmtDate(c.due_date)}</TableCell>
      <TableCell>
        <Badge className={cn("font-normal", diasBadge)}>
          <Clock size={10} className="mr-1" />
          {kind === "vencidas" ? `${c.diasAtraso}d` : `${c.diasParaVencer}d`}
        </Badge>
      </TableCell>
      <TableCell>
        <Badge className={cn("font-normal", statusBadge)}>{c.status}</Badge>
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <GerarPixButton asaasId={c.asaas_id} status={c.status} clienteNome={c.cliente_nome_resolved ?? c.customer_name} formato="icone" />
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Abrir boleto" onClick={openLink}>
            <ExternalLink size={14} />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Copiar link" onClick={copyLink}>
            <Copy size={14} />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600" title="Enviar WhatsApp" onClick={sendWhatsApp}>
            <MessageCircle size={14} />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Enviar e-mail" onClick={sendEmail}>
            <Mail size={14} />
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ResumoExecutivo(props: {
  totalAtraso: number; qtdVencidas: number; qtdClientes: number;
  totalProximos: number; qtdProximos: number;
  criticas30: number; valorCriticas30: number;
}) {
  const recuperavel = props.totalAtraso - props.valorCriticas30;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      <ExecCard icon={Wallet} label="Total em aberto (vencido)" value={BRL(props.totalAtraso)} sub={`${props.qtdVencidas} cobrança(s)`} tone="destructive" />
      <ExecCard icon={Users} label="Clientes inadimplentes" value={String(props.qtdClientes)} tone="destructive" />
      <ExecCard icon={TrendingUp} label="Valor recuperável (≤30d)" value={BRL(recuperavel)} tone="warning" />
      <ExecCard icon={AlertTriangle} label="Cobranças críticas (+30d)" value={String(props.criticas30)} sub={BRL(props.valorCriticas30)} tone="destructive" />
      <ExecCard icon={CalendarClock} label="Recebimento previsto 7d" value={BRL(props.totalProximos)} sub={`${props.qtdProximos} cobrança(s)`} tone="primary" />
    </div>
  );
}
