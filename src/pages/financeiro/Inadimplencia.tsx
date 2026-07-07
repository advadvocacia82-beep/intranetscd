// Página dedicada de Inadimplência (Financeiro > Inadimplência)
// Fonte: fin_view_unificada (tipo=receita, status atrasado/vencido, vencimento < hoje).
// Exporta PDF (jsPDF) e Excel (xlsx). Ação de cobrança via WhatsApp/e-mail.

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle, Users, Wallet, Clock, FileText, FileSpreadsheet,
  RefreshCw, Search, MessageCircle, Mail,
} from "lucide-react";
import LancamentoRowActions from "@/components/financeiro/LancamentoRowActions";
import { useLancamentoActions } from "@/hooks/useLancamentoActions";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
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

type Row = {
  id: string;
  cliente_nome: string | null;
  descricao: string | null;
  valor: number;
  data_vencimento: string | null;
  status: string;
  origem: string | null;
  asaas_charge_id: string | null;
  cpf: string | null;
  email: string | null;
  phone: string | null;
  invoice_url: string | null;
  bank_slip_url: string | null;
  diasAtraso: number;
};

type PeriodoKey = "mes" | "3m" | "6m" | "ano" | "tudo" | "custom";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function shiftMonths(base: Date, months: number) {
  const d = new Date(base);
  d.setMonth(d.getMonth() + months);
  return d;
}

function periodoRange(k: PeriodoKey, custom: { from: string; to: string }) {
  const hoje = new Date();
  const yyyy = hoje.getFullYear();
  const mm = String(hoje.getMonth() + 1).padStart(2, "0");
  const ate = hoje.toISOString().slice(0, 10);
  switch (k) {
    case "mes":
      return { from: `${yyyy}-${mm}-01`, to: ate };
    case "3m":
      return { from: shiftMonths(hoje, -3).toISOString().slice(0, 10), to: ate };
    case "6m":
      return { from: shiftMonths(hoje, -6).toISOString().slice(0, 10), to: ate };
    case "ano":
      return { from: `${yyyy}-01-01`, to: ate };
    case "tudo":
      return { from: "1970-01-01", to: ate };
    case "custom":
      return { from: custom.from || "1970-01-01", to: custom.to || ate };
  }
}

export default function InadimplenciaPage() {
  const [periodo, setPeriodo] = useState<PeriodoKey>("6m");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [q, setQ] = useState("");
  const [syncing, setSyncing] = useState(false);
  // RODADA 36 — Item 3: filtros de cliente + tipo de cobrança
  const [clienteFilter, setClienteFilter] = useState<string>("__all__");
  const [tipoFilter, setTipoFilter] = useState<string>("__all__");

  const range = periodoRange(periodo, custom);


  const { data: rows = [], isLoading, refetch } = useQuery({
    queryKey: ["inadimplencia", range.from, range.to],
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const today = todayStr();
      // 1) buscar lançamentos vencidos no período
      const { data: lancs, error } = await supabase
        .from("fin_view_unificada")
        .select("id, cliente_nome, descricao, valor, data_vencimento, status, origem, asaas_charge_id")
        .eq("tipo", "receita")
        .in("status", ["atrasado", "vencido", "pendente"])
        .lt("data_vencimento", today)
        .gte("data_vencimento", range.from)
        .lte("data_vencimento", range.to)
        .order("data_vencimento", { ascending: true })
        .limit(5000);
      if (error) throw error;
      const base = (lancs || []) as any[];

      // 2) enriquecer com dados do Asaas em batch
      const asaasIds = Array.from(
        new Set(base.map((r) => r.asaas_charge_id).filter(Boolean))
      );
      const asaasMap = new Map<string, any>();
      if (asaasIds.length > 0) {
        const CHUNK = 200;
        for (let i = 0; i < asaasIds.length; i += CHUNK) {
          const slice = asaasIds.slice(i, i + CHUNK);
          const { data: ch } = await supabase
            .from("asaas_charges")
            .select("asaas_id, status, customer_name, customer_cpf_cnpj, customer_email, customer_phone, invoice_url, bank_slip_url")
            .in("asaas_id", slice);
          (ch || []).forEach((c: any) => asaasMap.set(c.asaas_id, c));
        }
      }

      const enriched: Row[] = base
        .map((r) => {
          const a = r.asaas_charge_id ? asaasMap.get(r.asaas_charge_id) : null;
          // filtro extra: descartar cobrancas Asaas já quitadas
          if (a && ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"].includes(String(a.status || "").toUpperCase())) {
            return null;
          }
          const due = r.data_vencimento || today;
          const diff = Math.max(
            0,
            Math.round(
              (new Date(today + "T00:00:00").getTime() -
                new Date(due + "T00:00:00").getTime()) /
                86400000
            )
          );
          return {
            id: r.id,
            cliente_nome: r.cliente_nome || a?.customer_name || null,
            descricao: r.descricao,
            valor: Number(r.valor || 0),
            data_vencimento: r.data_vencimento,
            status: r.status,
            origem: r.origem,
            asaas_charge_id: r.asaas_charge_id,
            cpf: a?.customer_cpf_cnpj || null,
            email: a?.customer_email || null,
            phone: a?.customer_phone || null,
            invoice_url: a?.invoice_url || null,
            bank_slip_url: a?.bank_slip_url || null,
            diasAtraso: diff,
          } as Row;
        })
        .filter(Boolean) as Row[];

      enriched.sort((a, b) => b.diasAtraso - a.diasAtraso);
      return enriched;
    },
  });

  const clientesDisp = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.cliente_nome && s.add(r.cliente_nome));
    return Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [rows]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (clienteFilter !== "__all__" && r.cliente_nome !== clienteFilter) return false;
      if (tipoFilter !== "__all__") {
        const origem = String(r.origem || "").toLowerCase();
        if (tipoFilter === "asaas" && !r.asaas_charge_id && origem !== "asaas") return false;
        if (tipoFilter === "manual" && (origem !== "manual" || r.asaas_charge_id)) return false;
        if (tipoFilter === "advbox" && origem !== "advbox") return false;
      }
      if (!t) return true;
      return [r.cliente_nome, r.cpf, r.descricao, r.email, r.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(t));
    });
  }, [rows, q, clienteFilter, tipoFilter]);


  const kpis = useMemo(() => {
    const total = filtered.reduce((s, r) => s + r.valor, 0);
    const clientes = new Set(
      filtered.map((r) => (r.cpf || r.cliente_nome || r.id).toLowerCase())
    ).size;
    const media = filtered.length ? total / filtered.length : 0;
    const diasMed = filtered.length
      ? Math.round(filtered.reduce((s, r) => s + r.diasAtraso, 0) / filtered.length)
      : 0;
    return { total, qtd: filtered.length, clientes, media, diasMed };
  }, [filtered]);

  async function reconciliar() {
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("fin-reconciliar-status", { body: {} });
      if (error) throw error;
      const n = (data as any)?.updated ?? 0;
      toast.success(n > 0 ? `Reconciliado: ${n} título(s) atualizado(s).` : "Nada para reconciliar. Tudo em dia. 🎉");
      await refetch();
    } catch (e: any) {
      toast.error("Falha ao sincronizar: " + (e?.message || e));
    } finally {
      setSyncing(false);
    }
  }

  function exportPdf() {
    const doc = new jsPDF({ orientation: "landscape" });
    const titulo = `Relatório de Inadimplência — ${labelPeriodo(periodo, range)}`;
    doc.setFontSize(14);
    doc.text(titulo, 14, 14);
    doc.setFontSize(9);
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")} — ${filtered.length} título(s)`, 14, 20);
    autoTable(doc, {
      startY: 26,
      head: [["Cliente", "CPF/CNPJ", "Descrição", "Vencimento", "Dias atraso", "Valor", "Origem"]],
      body: filtered.map((r) => [
        r.cliente_nome || "—",
        fmtDoc(r.cpf),
        r.descricao || "—",
        fmtDate(r.data_vencimento),
        `${r.diasAtraso}d`,
        BRL(r.valor),
        (r.origem || "—").toUpperCase(),
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [220, 38, 38] },
      foot: [["", "", "", "", "TOTAL", BRL(kpis.total), ""]],
      footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: "bold" },
    });
    doc.save(`inadimplencia-${range.from}_a_${range.to}.pdf`);
  }

  function exportXlsx() {
    const data = filtered.map((r) => ({
      Cliente: r.cliente_nome || "",
      "CPF/CNPJ": fmtDoc(r.cpf),
      Descrição: r.descricao || "",
      Vencimento: r.data_vencimento ? new Date(r.data_vencimento + "T00:00:00") : "",
      "Dias em atraso": r.diasAtraso,
      Valor: r.valor,
      Origem: (r.origem || "").toUpperCase(),
      Contato: r.phone || r.email || "",
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    // formatação
    const range2 = XLSX.utils.decode_range(ws["!ref"] || "A1");
    for (let R = 1; R <= range2.e.r; ++R) {
      const dCell = ws[XLSX.utils.encode_cell({ c: 3, r: R })];
      if (dCell && dCell.v instanceof Date) {
        dCell.t = "d"; dCell.z = "dd/mm/yyyy";
      }
      const vCell = ws[XLSX.utils.encode_cell({ c: 5, r: R })];
      if (vCell) { vCell.t = "n"; vCell.z = 'R$ #,##0.00'; }
    }
    ws["!cols"] = [{ wch: 32 }, { wch: 18 }, { wch: 30 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inadimplência");
    XLSX.writeFile(wb, `inadimplencia-${range.from}_a_${range.to}.xlsx`);
  }

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Inadimplência</h1>
        <p className="text-sm text-muted-foreground">
          Quem está devendo. Filtre por período e exporte para PDF ou Excel.
        </p>
      </div>

      {/* Filtro de período */}
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 py-4">
          <div className="flex flex-wrap gap-2">
            {(["mes", "3m", "6m", "ano", "tudo", "custom"] as PeriodoKey[]).map((k) => (
              <Button
                key={k}
                size="sm"
                variant={periodo === k ? "default" : "outline"}
                onClick={() => setPeriodo(k)}
              >
                {({ mes: "Mês atual", "3m": "3 meses", "6m": "6 meses", ano: "Ano", tudo: "Tudo", custom: "Personalizado" } as any)[k]}
              </Button>
            ))}
          </div>
          {periodo === "custom" && (
            <div className="flex items-end gap-2">
              <div>
                <label className="text-xs text-muted-foreground">De</label>
                <Input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="h-9" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Até</label>
                <Input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="h-9" />
              </div>
            </div>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={exportPdf} disabled={!filtered.length}>
              <FileText size={14} className="mr-1" /> PDF
            </Button>
            <Button size="sm" variant="outline" onClick={exportXlsx} disabled={!filtered.length}>
              <FileSpreadsheet size={14} className="mr-1" /> Excel
            </Button>
            <Button size="sm" variant="secondary" onClick={reconciliar} disabled={syncing}>
              <RefreshCw size={14} className={cn("mr-1", syncing && "animate-spin")} />
              Sincronizar Asaas
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <KPI icon={Wallet} label="Total inadimplente" value={BRL(kpis.total)} sub={`${kpis.qtd} título(s)`} tone="danger" />
        <KPI icon={Users} label="Clientes distintos" value={String(kpis.clientes)} tone="danger" />
        <KPI icon={AlertTriangle} label="Valor médio" value={BRL(kpis.media)} tone="warning" />
        <KPI icon={Clock} label="Dias médios de atraso" value={`${kpis.diasMed}d`} tone="warning" />
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <CardTitle className="text-base">Títulos em atraso</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {/* RODADA 36 — Item 3: filtro Cliente */}
            <select
              value={clienteFilter}
              onChange={(e) => setClienteFilter(e.target.value)}
              className="h-9 rounded-md border bg-background px-2 text-sm"
              aria-label="Filtrar por cliente"
            >
              <option value="__all__">Todos os clientes</option>
              {clientesDisp.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            {/* Filtro Tipo de cobrança */}
            <select
              value={tipoFilter}
              onChange={(e) => setTipoFilter(e.target.value)}
              className="h-9 rounded-md border bg-background px-2 text-sm"
              aria-label="Filtrar por tipo de cobrança"
            >
              <option value="__all__">Todos os tipos</option>
              <option value="asaas">Asaas</option>
              <option value="manual">Manual</option>
              <option value="advbox">ADVBox</option>
            </select>
            <div className="relative w-72">
              <Search size={14} className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente, CPF, descrição…" className="h-9 pl-7" />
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
                  <TableHead>Descrição</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead>Atraso</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Carregando…</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="py-8 text-center text-sm text-muted-foreground">Nenhum inadimplente no período selecionado. 🎉</TableCell></TableRow>
                ) : filtered.map((r) => (
                  <InadRow key={r.id} r={r} />
                ))}

              </TableBody>
            </Table>
          </div>
          {filtered.length > 0 && (
            <div className="flex items-center justify-end gap-4 border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">Total do período:</span>
              <span className="font-mono text-base font-bold">{BRL(kpis.total)}</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KPI({ icon: Icon, label, value, sub, tone }: any) {
  const ring =
    tone === "danger" ? "border-red-200 dark:border-red-900/40" : "border-amber-200 dark:border-amber-900/40";
  const c = tone === "danger" ? "text-red-600" : "text-amber-600";
  return (
    <Card className={cn("border-2", ring)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <Icon size={16} className={c} />
      </CardHeader>
      <CardContent>
        <div className="font-mono text-2xl font-bold">{value}</div>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

function InadRow({ r }: { r: Row }) {
  const { remove, deletingId } = useLancamentoActions();
  const badge =
    r.diasAtraso < 30
      ? "bg-amber-100 text-amber-800"
      : r.diasAtraso <= 60
      ? "bg-orange-100 text-orange-800"
      : "bg-red-100 text-red-800";

  const link = r.bank_slip_url || r.invoice_url || "";

  function cobrarWhats() {
    const phone = (r.phone || "").replace(/\D/g, "");
    if (!phone) return toast.warning("Cliente sem telefone.");
    const num = phone.length <= 11 ? `55${phone}` : phone;
    const msg =
      `Olá, ${r.cliente_nome || "cliente"}.\n\n` +
      `Identificamos uma cobrança em aberto no valor de ${BRL(r.valor)}, vencida em ${fmtDate(r.data_vencimento)} (${r.diasAtraso} dia(s) de atraso).\n\n` +
      (link ? `Segue o link para pagamento:\n${link}\n\n` : "") +
      `Em caso de dúvidas estamos à disposição.`;
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  }
  function cobrarEmail() {
    if (!r.email) return toast.warning("Cliente sem e-mail.");
    const subject = `Cobrança em aberto — ${BRL(r.valor)}`;
    const body =
      `Olá, ${r.cliente_nome || "cliente"}.\n\n` +
      `Identificamos uma cobrança em aberto no valor de ${BRL(r.valor)}, vencida em ${fmtDate(r.data_vencimento)}.\n\n` +
      (link ? `Link: ${link}\n\n` : "") +
      `Em caso de dúvidas estamos à disposição.`;
    window.location.href = `mailto:${r.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  return (
    <TableRow>
      <TableCell className="font-medium">{r.cliente_nome || "—"}</TableCell>
      <TableCell className="font-mono text-xs">{fmtDoc(r.cpf)}</TableCell>
      <TableCell className="max-w-[280px] truncate text-xs">{r.descricao || "—"}</TableCell>
      <TableCell>{fmtDate(r.data_vencimento)}</TableCell>
      <TableCell>
        <Badge className={cn("font-normal", badge)}>
          <Clock size={10} className="mr-1" />{r.diasAtraso}d
        </Badge>
      </TableCell>
      <TableCell className="text-right font-mono">{BRL(r.valor)}</TableCell>
      <TableCell><Badge variant="outline" className="text-[10px] uppercase">{r.origem || "—"}</Badge></TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600" title="Cobrar via WhatsApp" onClick={cobrarWhats}>
            <MessageCircle size={14} />
          </Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Cobrar via e-mail" onClick={cobrarEmail}>
            <Mail size={14} />
          </Button>
          <LancamentoRowActions
            row={{ id: r.id, asaas_charge_id: (r as any).asaas_charge_id ?? null, cliente_nome: r.cliente_nome, descricao: r.descricao }}
            onEdit={() => {}}
            onDelete={(row) => remove(row)}
            deleting={deletingId === r.id}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}


function labelPeriodo(k: PeriodoKey, r: { from: string; to: string }) {
  if (k === "tudo") return "Tudo";
  const f = fmtDate(r.from);
  const t = fmtDate(r.to);
  return `${f} a ${t}`;
}
