/**
 * Financeiro → Notas Fiscais (NFS-e via Asaas).
 * Leitura pelo banco; toda emissão/consulta/cancelamento/configuração passa pelas funções do servidor.
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, RefreshCw, Loader2, ExternalLink, Search, Settings2, Ban, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import { avisoSerieDps, serieDpsValida } from "../../../supabase/functions/_shared/nfse-regras";

const sbAny = supabase as any;
const fmtBRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtData = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const fmtDH = (d?: string | null) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" }) : "—");
const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
/** Data da nota: a efetiva; sem ela, a de criação NO FUSO DE FORTALEZA (fatiar o timestamp em UTC mudava o dia depois das 21h). */
const dataDaNota = (n: any): string =>
  n?.data_efetiva ? String(n.data_efetiva).slice(0, 10)
    : n?.created_at ? new Date(n.created_at).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" }) : "";

const STATUS: Record<string, { label: string; v: "default" | "secondary" | "destructive" | "outline" }> = {
  PENDENTE_ENVIO: { label: "Enviando", v: "secondary" },
  SCHEDULED: { label: "Agendada", v: "secondary" },
  SYNCHRONIZED: { label: "Na prefeitura", v: "secondary" },
  AUTHORIZED: { label: "Autorizada", v: "default" },
  PROCESSING_CANCELLATION: { label: "Cancelando", v: "outline" },
  CANCELED: { label: "Cancelada", v: "outline" },
  CANCELLATION_DENIED: { label: "Cancelamento negado", v: "destructive" },
  ERROR: { label: "Erro", v: "destructive" },
  FALHA_ENVIO: { label: "Falha no envio", v: "destructive" },
};
const StatusBadge = ({ s }: { s: string }) => <Badge variant={STATUS[s]?.v ?? "outline"}>{STATUS[s]?.label ?? s}</Badge>;

// Códigos NBS correlacionados ao item 17.14 (Advocacia) na tabela oficial (Anexo VIII da NFS-e Nacional).
const NBS_ADVOCACIA = [
  { codigo: "1.1301.20.00", rotulo: "1.1301.20.00 — Representação e consultoria jurídica em outras áreas do direito" },
  { codigo: "1.1301.10.00", rotulo: "1.1301.10.00 — Representação e consultoria jurídica criminal" },
];
type Impostos = { retainIss: boolean; iss: number; cofins: number; csll: number; inss: number; ir: number; pis: number; nbsCode?: string };
const IMPOSTOS_ZERO: Impostos = { retainIss: false, iss: 0, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 };

async function chamar(fn: string, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try { const j = await error.context.json(); msg = j?.erro || j?.error || msg; } catch { /* mantém */ }
    }
    console.warn(`[NotasFiscais] ${fn}:`, msg);
    throw new Error(msg);
  }
  return data;
}

function num(v: string) { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; }

function ImpostosForm({ valor, onChange }: { valor: Impostos; onChange: (v: Impostos) => void }) {
  const campos: (keyof Impostos)[] = ["iss", "pis", "cofins", "csll", "ir", "inss"];
  // Lista oficial do Asaas: o código vai exatamente no formato que ele aceita.
  const { data: nbsAsaas, isLoading: carregandoNbs } = useQuery({
    queryKey: ["nf-nbs-asaas"], queryFn: () => chamar("asaas-fiscal-info", { action: "nbs" }), staleTime: 60 * 60_000, retry: false,
  });
  const opcoesNbs: { codigo: string; rotulo: string }[] = (nbsAsaas?.codigos ?? []).length
    ? nbsAsaas.codigos.map((c: any) => ({ codigo: c.codigo, rotulo: `${c.codigo} — ${c.descricao}` }))
    : NBS_ADVOCACIA;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2"><Switch checked={valor.retainIss} onCheckedChange={(c) => onChange({ ...valor, retainIss: c })} /><Label>ISS retido pelo tomador</Label></div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {campos.map((k) => (
          <div key={k}><Label className="text-xs uppercase">{k} %</Label>
            <Input inputMode="decimal" value={String(valor[k] ?? 0)} onChange={(e) => onChange({ ...valor, [k]: num(e.target.value) })} /></div>
        ))}
      </div>
      <div className="max-w-md"><Label className="text-xs">Código NBS do serviço desta nota *</Label>
        <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={valor.nbsCode ?? ""} onChange={(e) => onChange({ ...valor, nbsCode: e.target.value || undefined })}>
          <option value="">{carregandoNbs ? "Carregando códigos do Asaas…" : "Selecione o tipo de serviço…"}</option>
          {opcoesNbs.map((o) => <option key={o.codigo} value={o.codigo}>{o.rotulo}</option>)}
        </select>
        {!carregandoNbs && !(nbsAsaas?.codigos ?? []).length && (
          <p className="text-xs text-destructive mt-1">Não foi possível carregar a lista de códigos NBS do Asaas; os códigos abaixo podem ser recusados.</p>
        )}</div>
    </div>
  );
}

/* ───────────── Emissão ───────────── */
function EmitirDialog({ open, onClose, cfg }: { open: boolean; onClose: () => void; cfg: any }) {
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<"cobranca" | "avulsa">("cobranca");
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<any>(null);
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState(cfg?.descricao_padrao ?? "");
  const [obs, setObs] = useState(cfg?.observacoes_padrao ?? "");
  const [codigo, setCodigo] = useState(cfg?.municipal_service_code ?? "");
  const [nomeServ, setNomeServ] = useState(cfg?.municipal_service_name ?? "");
  const [impostos, setImpostos] = useState<Impostos>({ ...IMPOSTOS_ZERO, ...(cfg?.impostos ?? {}) });
  const [enviando, setEnviando] = useState(false);
  const [validacao, setValidacao] = useState<any>(null);
  const [validando, setValidando] = useState(false);
  const [confirmo, setConfirmo] = useState(false);
  const resetVal = () => { setValidacao(null); setConfirmo(false); };
  const validar = async () => {
    if (!sel) return toast.error("Escolha a cobrança ou o cliente.");
    setValidando(true); resetVal();
    try {
      setValidacao(await chamar("asaas-invoices", {
        action: "validar", payment: tipo === "cobranca" ? sel.asaas_id : null,
        customer: tipo === "cobranca" ? sel.asaas_customer_id : sel.asaas_id, valor: num(valor), municipal_service_code: codigo || null,
      }));
    } catch (e: any) { toast.error(e.message); } finally { setValidando(false); }
  };

  const { data: opcoes = [], isFetching } = useQuery({
    queryKey: ["nf-busca", tipo, busca],
    enabled: open && busca.trim().length >= 3,
    queryFn: async () => {
      const q = `%${busca.trim()}%`;
      if (tipo === "cobranca") {
        const { data } = await sbAny.from("asaas_charges").select("asaas_id, asaas_customer_id, customer_name, value, due_date, status, description")
          .ilike("customer_name", q).not("status", "in", "(DELETED,REFUNDED)").order("due_date", { ascending: false }).limit(20);
        return data ?? [];
      }
      const { data } = await sbAny.from("asaas_customers").select("asaas_id, name, cpf_cnpj").ilike("name", q).limit(20);
      return data ?? [];
    },
  });

  const escolher = (o: any) => { setSel(o); if (tipo === "cobranca") setValor(String(o.value ?? "")); };

  const enviar = async () => {
    if (!sel) return toast.error(tipo === "cobranca" ? "Escolha a cobrança." : "Escolha o cliente.");
    setEnviando(true);
    try {
      const r = await chamar("asaas-invoices", {
        action: "emitir",
        payment: tipo === "cobranca" ? sel.asaas_id : null,
        customer: tipo === "cobranca" ? sel.asaas_customer_id : sel.asaas_id,
        customer_name: tipo === "cobranca" ? sel.customer_name : sel.name,
        valor: num(valor), data_efetiva: data, descricao, observacoes: obs || null,
        municipal_service_code: cfg?.municipal_service_id ? null : codigo || null,
        municipal_service_id: cfg?.municipal_service_id && codigo === cfg?.municipal_service_code ? cfg.municipal_service_id : null,
        municipal_service_name: nomeServ || null, impostos, confirmacao_producao: true,
      });
      toast.success(r?.status ? "Nota enviada ao Asaas. Aguarde a autorização da prefeitura." : "Nota registrada.");
      qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
      onClose();
    } catch (e: any) { toast.error(e.message); qc.invalidateQueries({ queryKey: ["notas-fiscais"] }); }
    finally { setEnviando(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Emitir nota fiscal</DialogTitle></DialogHeader>
        <Tabs value={tipo} onValueChange={(v) => { setTipo(v as any); setSel(null); setBusca(""); }}>
          <TabsList><TabsTrigger value="cobranca">Vinculada a cobrança</TabsTrigger><TabsTrigger value="avulsa">Avulsa</TabsTrigger></TabsList>
        </Tabs>
        <div className="space-y-4">
          <div>
            <Label>{tipo === "cobranca" ? "Buscar cobrança pelo nome do cliente" : "Buscar cliente do Asaas"}</Label>
            <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" value={busca} onChange={(e) => { setBusca(e.target.value); setSel(null); resetVal(); }} placeholder="Digite ao menos 3 letras" /></div>
            {sel ? (
              <div className="mt-2 rounded-xl border p-3 text-sm flex justify-between gap-2">
                <span>{tipo === "cobranca" ? `${sel.customer_name} · ${fmtBRL(sel.value)} · venc. ${fmtData(sel.due_date)} · ${sel.status}` : `${sel.name} · ${sel.cpf_cnpj ?? ""}`}</span>
                <Button size="sm" variant="ghost" onClick={() => setSel(null)}>Trocar</Button>
              </div>
            ) : busca.trim().length >= 3 && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border divide-y">
                {isFetching && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                {!isFetching && opcoes.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nada encontrado.</p>}
                {opcoes.map((o: any) => (
                  <button key={o.asaas_id} type="button" onClick={() => escolher(o)} className="w-full text-left p-2.5 text-sm hover:bg-muted">
                    {tipo === "cobranca" ? <>{o.customer_name} — {fmtBRL(o.value)} — venc. {fmtData(o.due_date)} <span className="text-muted-foreground">({o.status})</span></> : <>{o.name} <span className="text-muted-foreground">{o.cpf_cnpj}</span></>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Valor (R$)</Label><Input inputMode="decimal" value={valor} onChange={(e) => { setValor(e.target.value); resetVal(); }} /></div>
            <div><Label>Data de emissão</Label><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
          </div>
          <div><Label>Descrição do serviço</Label><Textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
          <div><Label>Observações</Label><Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Código do serviço (municipal / Portal Nacional)</Label><Input value={codigo} onChange={(e) => { setCodigo(e.target.value); resetVal(); }} placeholder="ex.: 17.14" /></div>
            <div><Label>Nome do serviço</Label><Input value={nomeServ} onChange={(e) => setNomeServ(e.target.value)} /></div>
          </div>
          <ImpostosForm valor={impostos} onChange={setImpostos} />
          {validacao && (
            <div className="rounded-xl border p-3 text-sm space-y-2">
              <p className="font-medium">Prévia da nota (nada foi enviado)</p>
              {validacao.tomador && <p>Tomador: {validacao.tomador.nome} · CPF/CNPJ {validacao.tomador.cpf_cnpj ?? "—"}<br />
                {[validacao.tomador.endereco, validacao.tomador.numero, validacao.tomador.bairro, validacao.tomador.cidade, validacao.tomador.uf, validacao.tomador.cep].filter(Boolean).join(", ") || "Endereço não cadastrado"}</p>}
              <p>Valor: {fmtBRL(num(valor))} · Serviço: {codigo || "—"} {nomeServ}</p>
              {validacao.conta && <p className="text-muted-foreground">Emissor no Asaas: {validacao.conta.razao ?? "—"} · {validacao.conta.cidade ?? "—"}/{validacao.conta.uf ?? "—"}</p>}
              {validacao.pendencias?.length > 0 && <div><p className="font-medium text-destructive">Pendências que impedem a emissão:</p><ul className="list-disc pl-5">{validacao.pendencias.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
              {validacao.avisos?.length > 0 && <div><p className="font-medium">Avisos:</p><ul className="list-disc pl-5">{validacao.avisos.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
              <p className="text-muted-foreground">Notas ativas desta cliente no Asaas: {validacao.notas_existentes?.asaas?.length ?? 0}</p>
              {validacao.ok && <label className="flex gap-2 items-start"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} className="mt-1" />Sou administrador e autorizo a emissão real (produção) desta nota.</label>}
            </div>
          )}
          <p className="text-xs text-muted-foreground flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />Esta é uma emissão real enviada à prefeitura. Confira os dados e as alíquotas com a contabilidade.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="secondary" onClick={validar} disabled={validando || !sel || num(valor) <= 0}>
            {validando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Validar dados
          </Button>
          <Button onClick={enviar} disabled={enviando || !validacao?.ok || !confirmo || !sel || !descricao.trim() || !codigo.trim() || num(valor) <= 0}>
            {enviando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Emitir nota
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────── Detalhe ───────────── */
function DetalheDialog({ nota, onClose, podeEditar, podeCancelar }: { nota: any; onClose: () => void; podeEditar: boolean; podeCancelar: boolean }) {
  const qc = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const { data: eventos = [] } = useQuery({
    queryKey: ["nf-eventos", nota?.id], enabled: !!nota,
    queryFn: async () => (await sbAny.from("fin_notas_fiscais_eventos").select("*").eq("nota_id", nota.id).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const acao = async (action: "consultar" | "cancelar" | "emitir_agora") => {
    setOcupado(true);
    try {
      const r = await chamar("asaas-invoices", { action, nota_id: nota.id });
      toast.success(action === "cancelar" ? "Cancelamento solicitado." : action === "emitir_agora" ? `Emissão enviada à prefeitura. Status: ${STATUS[r.status]?.label ?? r.status}` : `Status: ${STATUS[r.status]?.label ?? r.status}`);
      qc.invalidateQueries({ queryKey: ["notas-fiscais"] }); qc.invalidateQueries({ queryKey: ["nf-eventos", nota.id] });
      onClose();
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(false); setConfirmar(false); }
  };
  if (!nota) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Nota fiscal {nota.numero ? `nº ${nota.numero}` : ""}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-muted-foreground text-xs">Cliente</p><p>{nota.customer_name ?? "—"}</p></div>
          <div><p className="text-muted-foreground text-xs">Status</p><StatusBadge s={nota.status} /></div>
          <div><p className="text-muted-foreground text-xs">Valor</p><p>{fmtBRL(nota.valor)}</p></div>
          <div><p className="text-muted-foreground text-xs">Data</p><p>{fmtData(dataDaNota(nota))}</p></div>
          <div><p className="text-muted-foreground text-xs">Vínculo</p><p>{nota.asaas_payment_id ? `Cobrança ${nota.asaas_payment_id}` : "Avulsa"}</p></div>
          <div><p className="text-muted-foreground text-xs">Origem</p><p className="capitalize">{nota.origem}</p></div>
          <div className="col-span-2"><p className="text-muted-foreground text-xs">Serviço</p><p className="whitespace-pre-wrap">{nota.descricao_servico ?? "—"}</p></div>
          {nota.erro && <div className="col-span-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-destructive">{nota.erro}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          {nota.pdf_url && <Button asChild size="sm" variant="outline"><a href={nota.pdf_url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 mr-1" />PDF</a></Button>}
          {nota.xml_url && <Button asChild size="sm" variant="outline"><a href={nota.xml_url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4 mr-1" />XML</a></Button>}
          {podeEditar && nota.asaas_invoice_id && <Button size="sm" variant="outline" disabled={ocupado} onClick={() => acao("consultar")}><RefreshCw className="h-4 w-4 mr-1" />Atualizar status</Button>}
          {podeCancelar && nota.asaas_invoice_id && (nota.status === "SCHEDULED" || nota.status === "ERROR") && <Button size="sm" disabled={ocupado} onClick={() => acao("emitir_agora")}><FileText className="h-4 w-4 mr-1" />{nota.status === "ERROR" ? "Reenviar à prefeitura" : "Emitir agora"}</Button>}
          {podeCancelar && nota.asaas_invoice_id && ["AUTHORIZED", "SCHEDULED", "SYNCHRONIZED", "CANCELLATION_DENIED"].includes(nota.status) &&
            <Button size="sm" variant="destructive" disabled={ocupado} onClick={() => setConfirmar(true)}><Ban className="h-4 w-4 mr-1" />Cancelar nota</Button>}
        </div>
        <div>
          <p className="text-sm font-medium mb-2">Histórico</p>
          <div className="space-y-1.5 text-xs">
            {eventos.length === 0 && <p className="text-muted-foreground">Sem registros.</p>}
            {eventos.map((e: any) => (
              <div key={e.id} className="rounded-lg border p-2">
                <span className="text-muted-foreground">{fmtDH(e.created_at)}</span> · <b>{e.tipo}</b>
                {e.status_novo && <> → {STATUS[e.status_novo]?.label ?? e.status_novo}</>}
                {e.mensagem && <p className="mt-0.5 break-words">{e.mensagem}</p>}
              </div>
            ))}
          </div>
        </div>
        <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Cancelar esta nota fiscal?</AlertDialogTitle>
              <AlertDialogDescription>O pedido vai para a prefeitura e não pode ser desfeito. A cobrança não é alterada.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Voltar</AlertDialogCancel><AlertDialogAction onClick={() => acao("cancelar")}>Cancelar nota</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

/* ───────────── Configuração ───────────── */
function Configuracao({ cfg, podeAlterar }: { cfg: any; podeAlterar: boolean }) {
  const qc = useQueryClient();
  const { data: fiscal, isLoading, isFetching, error: fiscalErro, refetch } = useQuery({
    queryKey: ["nf-fiscal-info"], queryFn: () => chamar("asaas-fiscal-info", { action: "consultar" }), staleTime: 5 * 60_000, retry: false,
  });
  const info = fiscal?.info ?? {};
  const [f, setF] = useState<any>(null);
  const form = f ?? {
    email: info.email ?? "", simplesNacional: !!info.simplesNacional, municipalInscription: info.municipalInscription ?? "",
    cnae: info.cnae ?? "", specialTaxRegime: info.specialTaxRegime ?? "", serviceListItem: info.serviceListItem ?? "", nbsCode: info.nbsCode ?? "",
    rpsSerie: info.rpsSerie ?? "", rpsNumber: info.rpsNumber ?? "", loteNumber: info.loteNumber ?? "",
    nationalPortalTaxCalculationRegime: info.nationalPortalTaxCalculationRegime ?? "", serviceProvisionCityDefaultType: info.serviceProvisionCityDefaultType ?? "",
    // O Asaas devolve o usuário do Portal, mas nunca a senha. Preenche só o que pode ser lido com segurança.
    username: info.username ?? "", password: "",
  };
  const set = (k: string, v: any) => setF({ ...form, [k]: v });
  const [salvando, setSalvando] = useState(false);

  const [auto, setAuto] = useState<any>(null);
  const a = auto ?? { emissao_automatica: !!cfg?.emissao_automatica, descricao_padrao: cfg?.descricao_padrao ?? "", observacoes_padrao: cfg?.observacoes_padrao ?? "",
    municipal_service_code: cfg?.municipal_service_code ?? "", municipal_service_id: cfg?.municipal_service_id ?? "", municipal_service_name: cfg?.municipal_service_name ?? "",
    impostos: { ...IMPOSTOS_ZERO, ...(cfg?.impostos ?? {}) } };
  const setA = (k: string, v: any) => setAuto({ ...a, [k]: v });

  const salvarFiscal = async () => {
    setSalvando(true);
    try {
      const n = (v: any) => (v === "" || v === null ? null : Number(v));
      await chamar("asaas-fiscal-info", { action: "salvar", ...form, rpsNumber: n(form.rpsNumber), loteNumber: n(form.loteNumber),
        serviceProvisionCityDefaultType: form.serviceProvisionCityDefaultType || null });
      toast.success("Dados fiscais salvos no Asaas."); setF(null); refetch();
    } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
  };
  const salvarAuto = async () => {
    setSalvando(true);
    try {
      await chamar("asaas-invoices", { action: "salvar_config", ...a,
        descricao_padrao: a.descricao_padrao || null, observacoes_padrao: a.observacoes_padrao || null,
        municipal_service_code: a.municipal_service_code || null, municipal_service_id: a.municipal_service_id || null, municipal_service_name: a.municipal_service_name || null });
      toast.success("Configuração de emissão salva."); setAuto(null); qc.invalidateQueries({ queryKey: ["nf-config"] });
    } catch (e: any) { toast.error(e.message); } finally { setSalvando(false); }
  };

  const servicos: any[] = fiscal?.servicos ?? [];
  const vz = (v: any) => v === null || v === undefined || String(v).trim() === "";
  const usaPortal = !vz(form.username) || !vz(form.password) || !!info.username;
  const comCertificado = !!info.certificateSent;
  const pendentes: string[] = [
    vz(form.email) && "E-mail para notas",
    vz(form.municipalInscription) && "Inscrição municipal",
    vz(form.rpsSerie) && "Série da DPS",
    vz(form.rpsNumber) && "Número inicial do RPS/DPS",
    vz(form.specialTaxRegime) && "Regime de tributação especial",
    (usaPortal || comCertificado) && !vz(form.rpsSerie) && !serieDpsValida(form.rpsSerie, comCertificado) && avisoSerieDps(comCertificado),
    vz(form.username) && !info.username && "CNPJ do Portal Nacional",
    vz(form.password) && !info.username && "Senha do Portal Nacional",
  ].filter(Boolean) as string[];
  const campo = (k: string, label: string, props: any = {}) => (
    <div><Label>{label}</Label><Input disabled={!podeAlterar} value={form[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} /></div>
  );

  return (
    <div className="space-y-4">
      {!podeAlterar && <p className="text-sm text-muted-foreground">Somente o gestor financeiro pode alterar estas configurações.</p>}
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-base">Dados fiscais da empresa (Asaas)</CardTitle>
            {fiscal?.info && <p className="mt-1 text-xs text-muted-foreground">Preenchidos automaticamente com a consulta ao Asaas.</p>}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => { setF(null); refetch(); }} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? "animate-spin" : ""}`} />Atualizar do Asaas
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? <p className="text-sm text-muted-foreground">Consultando o Asaas…</p> : fiscalErro ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm space-y-2">
              <p className="font-medium text-destructive">Não foi possível consultar a configuração fiscal no Asaas.</p>
              <p className="break-words">{fiscalErro.message}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>Tentar novamente</Button>
            </div>
          ) : (
            <>
              {fiscal && !fiscal.info && <p className="text-sm text-muted-foreground">Ainda não há dados fiscais cadastrados no Asaas.</p>}
              {fiscal?.opcoes && (
                <div className="rounded-xl bg-muted/50 p-3 text-xs space-y-0.5">
                  <p><b>Exigências do município:</b> autenticação {fiscal.opcoes.authenticationType ?? "—"}
                    {fiscal.opcoes.supportsCancellation === false && " · prefeitura não permite cancelamento pela API"}
                    {fiscal.opcoes.usesSpecialTaxRegimes && " · exige regime especial"}
                    {fiscal.opcoes.usesServiceListItem && " · exige item da lista de serviço"}</p>
                  {fiscal.opcoes.authenticationType === "CERTIFICATE" && <p>A prefeitura pede certificado digital A1. Com certificado, use a série da DPS entre 00001 e 49999; sem certificado (só CNPJ e senha do Portal Nacional), entre 80000 e 89999.</p>}
                  {fiscal.opcoes.municipalInscriptionHelp && <p>{fiscal.opcoes.municipalInscriptionHelp}</p>}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                {campo("email", "E-mail para notas")}
                {campo("municipalInscription", "Inscrição municipal *")}
                {campo("cnae", "CNAE")}
                {campo("nbsCode", "Código NBS")}
                {fiscal?.opcoes?.usesSpecialTaxRegimes ? (
                  <div><Label>Regime de tributação especial *</Label>
                    <Select disabled={!podeAlterar} value={form.specialTaxRegime || "__none__"} onValueChange={(v) => set("specialTaxRegime", v === "__none__" ? "" : v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="__none__">Selecione</SelectItem>
                        {(fiscal.opcoes.specialTaxRegimesList ?? []).map((r: any) => <SelectItem key={r.value} value={String(r.value)}>{r.label}</SelectItem>)}</SelectContent>
                    </Select></div>
                ) : campo("specialTaxRegime", "Regime de tributação especial *")}
                {campo("serviceListItem", "Item da lista de serviço")}
                {campo("rpsSerie", `Série da DPS * (${comCertificado ? "com certificado: 00001 a 49999" : "sem certificado: 80000 a 89999"})`, { inputMode: "numeric" })}
                {campo("rpsNumber", "Número inicial do RPS/DPS *", { inputMode: "numeric" })}
                {campo("loteNumber", "Número do lote", { inputMode: "numeric" })}
                {fiscal?.opcoes?.nationalPortalTaxCalculationRegimeList?.length ? (
                  <div><Label>Regime de apuração (Simples Nacional, Portal Nacional)</Label>
                    <Select disabled={!podeAlterar} value={form.nationalPortalTaxCalculationRegime || "__none__"} onValueChange={(v) => set("nationalPortalTaxCalculationRegime", v === "__none__" ? "" : v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="__none__">Não informar</SelectItem>
                        {fiscal.opcoes.nationalPortalTaxCalculationRegimeList.map((r: any) => <SelectItem key={r.value} value={String(r.value)}>{r.label}</SelectItem>)}</SelectContent>
                    </Select></div>
                ) : campo("nationalPortalTaxCalculationRegime", "Regime de apuração (Simples Nacional, Portal Nacional)")}
                <div><Label>Cidade padrão da prestação</Label>
                  <Select disabled={!podeAlterar} value={form.serviceProvisionCityDefaultType || "__none__"} onValueChange={(v) => set("serviceProvisionCityDefaultType", v === "__none__" ? "" : v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">Padrão do Asaas</SelectItem>
                      <SelectItem value="MY_ACCOUNT_CITY">Cidade do escritório</SelectItem>
                      <SelectItem value="CUSTOMER_CITY">Cidade do cliente</SelectItem>
                      <SelectItem value="CUSTOMER_CITY_WHEN_ISS_IS_RETAINED">Cidade do cliente quando o ISS for retido</SelectItem>
                    </SelectContent>
                  </Select></div>
                <div className="flex items-center gap-2 pt-6"><Switch disabled={!podeAlterar} checked={!!form.simplesNacional} onCheckedChange={(c) => set("simplesNacional", c)} /><Label>Optante pelo Simples Nacional</Label></div>
              </div>
              <div className="rounded-xl border p-3 space-y-3">
                <p className="text-sm font-medium">Portal Nacional da NFS-e</p>
                <p className="text-xs text-muted-foreground">O CNPJ é preenchido pela consulta ao Asaas. A senha nunca é exibida nem fica guardada na intranet; deixe-a em branco para manter a atual.</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {campo("username", "CNPJ (usuário)", { placeholder: info.username ? "já cadastrado" : "" })}
                  {campo("password", "Senha", { type: "password", autoComplete: "new-password" })}
                </div>
              </div>
              {pendentes.length > 0 ? (
                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <p className="font-medium">Dados que ainda precisam ser preenchidos (informe conforme a contabilidade):</p>
                  <ul className="list-disc pl-5 mt-1">{pendentes.map((x) => <li key={x}>{x}</li>)}</ul>
                </div>
              ) : <p className="text-sm text-muted-foreground">Todos os campos obrigatórios estão preenchidos.</p>}
              <div className="space-y-1 text-xs text-muted-foreground">
                {info.username && <p>CNPJ do Portal Nacional preenchido pelo Asaas.</p>}
                {info.passwordSent && <p>Senha já cadastrada no Asaas; por segurança, ela não é exibida.</p>}
                {info.certificateSent && <p>Certificado A1 já cadastrado no Asaas.</p>}
              </div>
              {podeAlterar && <Button onClick={salvarFiscal} disabled={salvando || pendentes.length > 0}>{salvando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Salvar no Asaas</Button>}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader><CardTitle className="text-base">Modelo padrão e emissão automática</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2"><Switch disabled={!podeAlterar} checked={a.emissao_automatica} onCheckedChange={(c) => setA("emissao_automatica", c)} />
            <Label>Emitir nota automaticamente quando o pagamento for confirmado</Label></div>
          <div><Label>Descrição padrão do serviço</Label><Textarea disabled={!podeAlterar} rows={3} value={a.descricao_padrao} onChange={(e) => setA("descricao_padrao", e.target.value)} /></div>
          <div><Label>Observações padrão</Label><Textarea disabled={!podeAlterar} rows={2} value={a.observacoes_padrao} onChange={(e) => setA("observacoes_padrao", e.target.value)} /></div>
          {servicos.length > 0 && (
            <div><Label>Serviço da prefeitura</Label>
              <Select disabled={!podeAlterar} value={a.municipal_service_id || "__none__"} onValueChange={(v) => {
                const s = servicos.find((x) => String(x.id) === v);
                setAuto({ ...a, municipal_service_id: s ? String(s.id) : "", municipal_service_name: s?.description ?? a.municipal_service_name });
              }}>
                <SelectTrigger><SelectValue placeholder="Escolher" /></SelectTrigger>
                <SelectContent><SelectItem value="__none__">Informar código manualmente</SelectItem>
                  {servicos.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.description}</SelectItem>)}</SelectContent>
              </Select></div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Código do serviço (Portal Nacional usa este campo)</Label><Input disabled={!podeAlterar} value={a.municipal_service_code} onChange={(e) => setA("municipal_service_code", e.target.value)} placeholder="ex.: 17.14" /></div>
            <div><Label>Nome do serviço</Label><Input disabled={!podeAlterar} value={a.municipal_service_name} onChange={(e) => setA("municipal_service_name", e.target.value)} /></div>
          </div>
          <ImpostosForm valor={a.impostos} onChange={(v) => setA("impostos", v)} />
          {podeAlterar && <Button onClick={salvarAuto} disabled={salvando}>{salvando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Salvar modelo</Button>}
        </CardContent>
      </Card>
    </div>
  );
}

/* ───────────── Página ───────────── */
export default function NotasFiscais() {
  const { canEdit, canDelete } = useFinancialAccess();
  const [emitir, setEmitir] = useState(false);
  const [detalhe, setDetalhe] = useState<any>(null);
  const [statusF, setStatusF] = useState("__all__");
  const [vinculoF, setVinculoF] = useState("__all__");
  const [busca, setBusca] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const { data: notas = [], isLoading } = useQuery({
    queryKey: ["notas-fiscais"],
    queryFn: async () => {
      const { data, error } = await sbAny.from("fin_notas_fiscais").select("*").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error; return data ?? [];
    },
    staleTime: 60_000,
  });
  const { data: cfg } = useQuery({
    queryKey: ["nf-config"], queryFn: async () => (await sbAny.from("fin_notas_config").select("*").eq("id", 1).maybeSingle()).data,
  });

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return notas.filter((n: any) => {
      const d = dataDaNota(n);
      return (statusF === "__all__" || n.status === statusF)
        && (vinculoF === "__all__" || (vinculoF === "cobranca" ? !!n.asaas_payment_id : !n.asaas_payment_id))
        && (!de || d >= de) && (!ate || d <= ate)
        && (!q || `${n.customer_name ?? ""} ${n.numero ?? ""} ${n.descricao_servico ?? ""}`.toLowerCase().includes(q));
    });
  }, [notas, statusF, vinculoF, busca, de, ate]);

  const autorizadas = filtradas.filter((n: any) => n.status === "AUTHORIZED");
  const comErro = filtradas.filter((n: any) => ["ERROR", "FALHA_ENVIO", "CANCELLATION_DENIED"].includes(n.status)).length;
  const andamento = filtradas.filter((n: any) => ["PENDENTE_ENVIO", "SCHEDULED", "SYNCHRONIZED", "PROCESSING_CANCELLATION"].includes(n.status)).length;

  return (
    <ModulePage title="Notas Fiscais" description="Notas de serviço (NFS-e) emitidas pelo Asaas" icon={FileText}
      headerAction={canEdit ? <Button onClick={() => setEmitir(true)}><Plus className="h-4 w-4 mr-1" />Emitir nota</Button> : undefined}>
      <Tabs defaultValue="notas">
        <TabsList><TabsTrigger value="notas">Notas</TabsTrigger><TabsTrigger value="config"><Settings2 className="h-4 w-4 mr-1" />Configuração fiscal</TabsTrigger></TabsList>
        <TabsContent value="notas" className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[["Notas no filtro", String(filtradas.length)], ["Autorizadas", `${autorizadas.length} · ${fmtBRL(autorizadas.reduce((s: number, n: any) => s + Number(n.valor), 0))}`], ["Em andamento", String(andamento)], ["Com erro", String(comErro)]].map(([l, v]) => (
              <Card key={l} className="rounded-2xl"><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-lg font-bold">{v}</p></CardContent></Card>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <div className="relative flex-1 min-w-[200px]"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Cliente, número ou serviço" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
            <Select value={statusF} onValueChange={setStatusF}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Todos os status</SelectItem>{Object.entries(STATUS).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}</SelectContent></Select>
            <Select value={vinculoF} onValueChange={setVinculoF}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Todas</SelectItem><SelectItem value="cobranca">Com cobrança</SelectItem><SelectItem value="avulsa">Avulsas</SelectItem></SelectContent></Select>
            <div><Label className="text-xs">De</Label><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} className="w-40" /></div>
            <div><Label className="text-xs">Até</Label><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} className="w-40" /></div>
          </div>
          <Card className="rounded-2xl overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Cliente</TableHead><TableHead>Nº</TableHead><TableHead>Valor</TableHead><TableHead>Vínculo</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Carregando…</TableCell></TableRow>}
                {!isLoading && filtradas.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhuma nota fiscal ainda.</TableCell></TableRow>}
                {filtradas.map((n: any) => (
                  <TableRow key={n.id} className="cursor-pointer" onClick={() => setDetalhe(n)}>
                    <TableCell>{fmtData(dataDaNota(n))}</TableCell>
                    <TableCell className="max-w-[240px] truncate">{n.customer_name ?? "—"}</TableCell>
                    <TableCell>{n.numero ?? "—"}</TableCell>
                    <TableCell>{fmtBRL(n.valor)}</TableCell>
                    <TableCell>{n.asaas_payment_id ? "Cobrança" : "Avulsa"}{n.origem === "automatica" && <span className="text-muted-foreground"> · auto</span>}</TableCell>
                    <TableCell><StatusBadge s={n.status} /></TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {n.pdf_url && <a onClick={(e) => e.stopPropagation()} href={n.pdf_url} target="_blank" rel="noreferrer" className="text-primary text-sm mr-3">PDF</a>}
                      {n.xml_url && <a onClick={(e) => e.stopPropagation()} href={n.xml_url} target="_blank" rel="noreferrer" className="text-primary text-sm">XML</a>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
        <TabsContent value="config"><Configuracao cfg={cfg} podeAlterar={!!canDelete} /></TabsContent>
      </Tabs>
      {emitir && <EmitirDialog open={emitir} onClose={() => setEmitir(false)} cfg={cfg} />}
      {detalhe && <DetalheDialog nota={detalhe} onClose={() => setDetalhe(null)} podeEditar={!!canEdit} podeCancelar={!!canDelete} />}
    </ModulePage>
  );
}
