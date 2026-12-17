/**
 * Financeiro → Notas Fiscais (NFS-e via Asaas).
 * Leitura pelo banco; toda emissão/consulta/cancelamento/configuração/envio passa pelas funções do servidor.
 * As regras (agrupamento por cobrança, atenção, histórico, mensagem) ficam em _shared/nfse-regras.ts.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Loader2, MapPin, Plus, Printer, RefreshCw, Search, Send, Settings2, X } from "lucide-react";
import { toast } from "sonner";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useFinancialAccess } from "@/hooks/useFinancialAccess";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  podeTentarDeNovo,
  JANELA_BAIXA_MANUAL_MIN, NF_STATUS_EM_ANDAMENTO, NF_STATUS_ROTULOS, agruparPorCobranca, aguardandoLiberacao, avisoSerieDps, nomeDoCliente, paraImprimir,
  precisaDeAtencao, rotuloEnvio, rotuloStatus, serieDpsValida, type GrupoNotas,
} from "../../../supabase/functions/_shared/nfse-regras";
import { IMPOSTOS_ZERO, ImpostosForm, chamar, dataDaNota, fmtBRL, hojeISO, invalidarNotas, sbAny } from "./notas-fiscais/comum";
import { baixarZip, buscarPdfs, imprimirPdf, juntarPdfs, salvarArquivo } from "./notas-fiscais/pdf";
import AgenteEnvio from "./notas-fiscais/AgenteEnvio";
import DetalheNota from "./notas-fiscais/DetalheNota";
import EmitirDialog from "./notas-fiscais/EmitirDialog";
import ListaNotas, { type AcoesLista } from "./notas-fiscais/ListaNotas";
import { CancelarDialog, EnviarDialog } from "./notas-fiscais/Dialogos";
import { CompletarEnderecoDialog } from "./notas-fiscais/EnderecoCliente";
import EnderecosLoteDialog from "./notas-fiscais/EnderecosLoteDialog";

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
  const a = auto ?? { emissao_automatica: !!cfg?.emissao_automatica, incluir_baixas_manuais: !!cfg?.emissao_automatica && !!cfg?.incluir_baixas_manuais, descricao_padrao: cfg?.descricao_padrao ?? "", observacoes_padrao: cfg?.observacoes_padrao ?? "",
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
          <div className="flex items-center gap-2"><Switch id="nf-auto" disabled={!podeAlterar} checked={a.emissao_automatica}
            onCheckedChange={(c) => setAuto({ ...a, emissao_automatica: c, incluir_baixas_manuais: c ? a.incluir_baixas_manuais : false })} />
            <Label htmlFor="nf-auto">Emitir nota automaticamente quando o pagamento for confirmado</Label></div>
          <div className="ml-6 space-y-1 border-l pl-4">
            <div className="flex items-center gap-2"><Switch id="nf-baixas" disabled={!podeAlterar || !a.emissao_automatica} checked={a.emissao_automatica && a.incluir_baixas_manuais}
              onCheckedChange={(c) => setA("incluir_baixas_manuais", c)} />
              <Label htmlFor="nf-baixas" className={cn(!a.emissao_automatica && "text-muted-foreground")}>Incluir baixas manuais da intranet (pagamento em outro banco)</Label></div>
            <p className="text-xs text-muted-foreground">
              {a.emissao_automatica
                ? `Vale para pagamento recebido fora do Asaas (outro banco, Pix direto na conta, dinheiro) com baixa dada aqui por operador ou gestor financeiro. A nota é enviada à prefeitura ${JANELA_BAIXA_MANUAL_MIN} minutos depois da baixa; se a baixa for desfeita nesse prazo, a nota sai da fila.`
                : "Disponível só com a emissão automática ligada."}
            </p>
          </div>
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

      <AgenteEnvio cfg={cfg} podeAlterar={podeAlterar} />
    </div>
  );
}

/* ───────────── Página ───────────── */
type Cartao = "" | "autorizadas" | "andamento" | "atencao" | "imprimir" | "liberacao";
const PADROES: Record<string, string> = { aba: "notas", q: "", status: "__all__", envio: "__all__", periodo: "mes", de: "", ate: "", cartao: "", antigas: "" };

/** Primeiro e último dia do mês de hoje (Fortaleza), ou do mês anterior. */
function limitesDoMes(hoje: string, anterior: boolean): [string, string] {
  let ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7));
  if (anterior) { mes -= 1; if (mes === 0) { mes = 12; ano -= 1; } }
  const mm = String(mes).padStart(2, "0");
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return [`${ano}-${mm}-01`, `${ano}-${mm}-${String(ultimo).padStart(2, "0")}`];
}

export default function NotasFiscais() {
  const { canEdit, canDelete } = useFinancialAccess();
  const podeEditar = !!canEdit, podeGerir = !!canDelete;
  const celular = useIsMobile();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const f = (k: string) => params.get(k) ?? PADROES[k];
  const definir = (mud: Record<string, string>) => setParams((ant) => {
    const n = new URLSearchParams(ant);
    for (const [k, v] of Object.entries(mud)) { if (!v || v === PADROES[k]) n.delete(k); else n.set(k, v); }
    return n;
  }, { replace: true });
  const cartao = f("cartao") as Cartao;
  const mostrarAntigas = f("antigas") === "1";

  const [emitir, setEmitir] = useState<{ substitui: any | null } | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const [cancelar, setCancelar] = useState<{ nota: any; modo: "cancelar" | "substituir" } | null>(null);
  const [enviar, setEnviar] = useState<any>(null);
  const [enderecoDe, setEnderecoDe] = useState<any>(null);
  const [enderecosLote, setEnderecosLote] = useState(false);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [abertos, setAbertos] = useState<Set<string>>(new Set());
  const [ocupado, setOcupado] = useState<string | null>(null);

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
  // Notas sem nome (importadas do Asaas): busca o nome no cadastro de clientes do Asaas.
  const semNome = useMemo(() => [...new Set((notas as any[]).filter((n) => !String(n.customer_name ?? "").trim())
    .map((n) => n.asaas_customer_id ?? n.payload?.customer).filter(Boolean))].sort() as string[], [notas]);
  const { data: nomes = {} } = useQuery({
    queryKey: ["nf-clientes", "nomes", semNome], enabled: semNome.length > 0,
    queryFn: async () => {
      const mapa: Record<string, string> = {};
      for (let i = 0; i < semNome.length; i += 200) {
        const { data } = await sbAny.from("asaas_customers").select("asaas_id, name").in("asaas_id", semNome.slice(i, i + 200));
        for (const c of data ?? []) if (c?.asaas_id) mapa[c.asaas_id] = c.name;
      }
      return mapa;
    },
  });
  const nomeDe = (n: any) => nomeDoCliente(n, nomes);

  const hoje = hojeISO();
  const periodo = f("periodo");
  const [de, ate] = periodo === "mes" ? limitesDoMes(hoje, false) : periodo === "anterior" ? limitesDoMes(hoje, true) : periodo === "custom" ? [f("de"), f("ate")] : ["", ""];
  const noPeriodo = (n: any) => { const d = dataDaNota(n); return (!de || d >= de) && (!ate || d <= ate); };

  const grupos = useMemo(() => agruparPorCobranca(notas as any[]), [notas]);
  const autorizadas = grupos.filter((g) => g.principal.status === "AUTHORIZED" && noPeriodo(g.principal));
  const emAndamento = grupos.filter((g) => NF_STATUS_EM_ANDAMENTO.includes(g.principal.status));
  const atencao = grupos.filter(precisaDeAtencao);
  const filaImpressao = (notas as any[]).filter(paraImprimir);
  const aLiberar = (notas as any[]).filter(aguardandoLiberacao);

  const filtrados = useMemo(() => {
    const q = f("q").trim().toLowerCase(), st = f("status"), env = f("envio");
    return grupos.filter((g: GrupoNotas<any>) => {
      const p = g.principal;
      const todasDoGrupo = mostrarAntigas ? [p, ...g.falhas, ...g.anteriores] : [p];
      // Os cartões de pendência valem para qualquer data; os demais respeitam o período.
      const okCartao = cartao === "atencao" ? precisaDeAtencao(g) : cartao === "andamento" ? NF_STATUS_EM_ANDAMENTO.includes(p.status)
        : cartao === "imprimir" ? paraImprimir(p) : cartao === "liberacao" ? aguardandoLiberacao(p)
        : (cartao !== "autorizadas" || p.status === "AUTHORIZED") && noPeriodo(p);
      return okCartao
        && (st === "__all__" || todasDoGrupo.some((n) => n.status === st))
        && (env === "__all__" || p.envio_status === env)
        && (!q || `${nomeDe(p) ?? ""} ${p.numero ?? ""} ${p.descricao_servico ?? ""}`.toLowerCase().includes(q));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grupos, params, nomes, de, ate]);

  const porId = (ids: Iterable<string>) => { const s = new Set(ids); return (notas as any[]).filter((n) => s.has(n.id)); };
  const detalhe = detalheId ? (notas as any[]).find((n) => n.id === detalheId) ?? null : null;

  /* ── ações ── */
  const imprimir = async (lista: any[]) => {
    const ok = lista.filter((n) => n.status === "AUTHORIZED");
    if (!ok.length) return toast.error("Só notas autorizadas podem ser impressas.");
    setOcupado("imprimir");
    const t = toast.loading(ok.length === 1 ? "Preparando o PDF oficial…" : `Juntando ${ok.length} notas…`);
    try {
      const { arquivos, erros } = await buscarPdfs(ok.map((n) => n.id));
      if (!arquivos.length) throw new Error(erros[0]?.erro ?? "Nenhum PDF disponível.");
      imprimirPdf(await juntarPdfs(arquivos.map((a) => a.bytes)));
      await chamar("asaas-invoices", { action: "marcar_impressa", nota_ids: arquivos.map((a) => a.nota_id) });
      toast.success(erros.length ? `${arquivos.length} nota(s) enviadas para impressão; ${erros.length} sem PDF disponível.` : "Impressão aberta.", { id: t });
      invalidarNotas(qc);
    } catch (e: any) { toast.error(e.message, { id: t }); } finally { setOcupado(null); }
  };
  const baixar = async (lista: any[], nomeZip: string) => {
    const ok = lista.filter((n) => n.status === "AUTHORIZED");
    if (!ok.length) return toast.error("Não há notas autorizadas para baixar.");
    setOcupado("baixar");
    const t = toast.loading(ok.length === 1 ? "Baixando o PDF oficial…" : `Baixando ${ok.length} notas…`);
    try {
      const { arquivos, erros } = await buscarPdfs(ok.map((n) => n.id));
      if (!arquivos.length) throw new Error(erros[0]?.erro ?? "Nenhum PDF disponível.");
      if (arquivos.length === 1 && ok.length === 1) salvarArquivo(arquivos[0].bytes, arquivos[0].nome);
      else await baixarZip(arquivos, nomeZip);
      toast.success(erros.length ? `${arquivos.length} baixada(s); ${erros.length} sem PDF disponível.` : "Download concluído.", { id: t });
    } catch (e: any) { toast.error(e.message, { id: t }); } finally { setOcupado(null); }
  };
  const liberar = async (lista: any[]) => {
    const ids = lista.filter(aguardandoLiberacao).map((n) => n.id);
    if (!ids.length) return toast.error("Nenhuma das notas escolhidas está aguardando liberação.");
    setOcupado("liberar");
    try {
      const r = await chamar("asaas-invoices", { action: "liberar_envio", nota_ids: ids });
      const rec = r?.recusadas?.length ?? 0;
      toast.success(`${r?.liberadas?.length ?? 0} envio(s) liberado(s)${rec ? `; ${rec} não liberado(s): ${r.recusadas[0].motivo}` : ""}.`);
      invalidarNotas(qc); setSelecionadas(new Set());
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); }
  };
  const atualizar = async (n: any) => {
    try {
      const r = await chamar("asaas-invoices", { action: "consultar", nota_id: n.id });
      toast.success(`Status: ${rotuloStatus(r.status)}`); invalidarNotas(qc, n.id);
    } catch (e: any) { toast.error(e.message); }
  };
  const tentar = async (n: any) => {
    setOcupado("tentar");
    const t = toast.loading("Tentando emitir a nota de novo…");
    try {
      const r = await chamar("asaas-invoices", { action: "tentar_novamente", nota_id: n.id });
      toast.success(r?.status ? `Nota reenviada. Status: ${rotuloStatus(r.status)}` : "Nota enviada à prefeitura.", { id: t });
    } catch (e: any) { toast.error(e.message, { id: t, duration: 9000 }); } finally { invalidarNotas(qc, n.id); setOcupado(null); }
  };
  const acoes: AcoesLista = {
    tentar: (n) => void tentar(n), endereco: (n) => setEnderecoDe(n),
    imprimir: (n) => void imprimir([n]), baixar: (n) => void baixar([n], "nota.zip"), enviar: (n) => setEnviar(n),
    cancelar: (n, modo) => setCancelar({ nota: n, modo }), substituta: (n) => { setDetalheId(null); setEmitir({ substitui: n }); },
    abrir: (n) => setDetalheId(n.id), atualizar: (n) => void atualizar(n), liberar: (n) => void liberar([n]),
  };

  const alternar = (id: string) => setSelecionadas((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const alternarTodas = () => setSelecionadas((s) => {
    const ids = filtrados.map((g) => g.principal.id);
    return ids.every((id) => s.has(id)) ? new Set() : new Set(ids);
  });
  const alternarGrupo = (chave: string) => setAbertos((s) => { const n = new Set(s); if (n.has(chave)) n.delete(chave); else n.add(chave); return n; });
  const marcadas = porId(selecionadas);
  const rotuloPeriodo = de || ate ? `${de || "inicio"}_a_${ate || hoje}` : "todas";

  const cartoes: { id: Cartao; rotulo: string; valor: string; cor?: string }[] = [
    { id: "autorizadas", rotulo: "Autorizadas no período", valor: `${autorizadas.length} · ${fmtBRL(autorizadas.reduce((s, g) => s + Number(g.principal.valor || 0), 0))}` },
    { id: "andamento", rotulo: "Em andamento", valor: String(emAndamento.length) },
    { id: "atencao", rotulo: "Precisam de atenção", valor: String(atencao.length), cor: atencao.length ? "text-destructive" : undefined },
    { id: "imprimir", rotulo: "Para imprimir", valor: String(filaImpressao.length) },
    { id: "liberacao", rotulo: "Aguardando liberação", valor: String(aLiberar.length), cor: aLiberar.length ? "text-warning" : undefined },
  ];

  return (
    <ModulePage title="Notas Fiscais" description="Notas de serviço (NFS-e) emitidas pelo Asaas" icon={FileText}
      headerAction={canEdit ? <Button onClick={() => setEmitir({ substitui: null })}><Plus className="h-4 w-4 mr-1" />Emitir nota</Button> : undefined}>
      <Tabs value={f("aba")} onValueChange={(v) => definir({ aba: v })}>
        <TabsList><TabsTrigger value="notas">Notas</TabsTrigger><TabsTrigger value="config"><Settings2 className="h-4 w-4 mr-1" />Configuração fiscal</TabsTrigger></TabsList>
        <TabsContent value="notas" className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {cartoes.map((c) => (
              <Card key={c.id} role="button" tabIndex={0} aria-pressed={cartao === c.id}
                onClick={() => definir({ cartao: cartao === c.id ? "" : c.id })}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); definir({ cartao: cartao === c.id ? "" : c.id }); } }}
                className={cn("cursor-pointer rounded-2xl transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", cartao === c.id && "border-primary bg-primary/5")}>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{c.rotulo}</p>
                  <p className={cn("text-lg font-bold", c.cor)}>{c.valor}</p>
                  {c.id === "imprimir" && filaImpressao.length > 0 && (
                    <Button size="sm" variant="outline" className="mt-2 h-7" disabled={!!ocupado} onClick={(e) => { e.stopPropagation(); void imprimir(filaImpressao); }}>
                      <Printer className="h-3.5 w-3.5 mr-1" />Imprimir todas
                    </Button>
                  )}
                  {c.id === "liberacao" && aLiberar.length > 0 && podeGerir && (
                    <Button size="sm" variant="outline" className="mt-2 h-7" disabled={!!ocupado} onClick={(e) => { e.stopPropagation(); void liberar(aLiberar); }}>
                      <Send className="h-3.5 w-3.5 mr-1" />Liberar todas
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Cliente, número ou serviço" aria-label="Buscar notas" value={f("q")} onChange={(e) => definir({ q: e.target.value })} /></div>
            <Select value={f("status")} onValueChange={(v) => definir({ status: v })}><SelectTrigger className="w-44" aria-label="Status"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Todos os status</SelectItem>{Object.entries(NF_STATUS_ROTULOS).map(([k, r]) => <SelectItem key={k} value={k}>{k === "AGENDADA_BAIXA" ? "Agendada (baixa manual)" : r}</SelectItem>)}</SelectContent></Select>
            <Select value={f("envio")} onValueChange={(v) => definir({ envio: v })}><SelectTrigger className="w-48" aria-label="Situação do envio"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="__all__">Qualquer envio</SelectItem>
                {["aguardando_liberacao", "na_fila", "enviada", "falhou", "sem_telefone"].map((k) => <SelectItem key={k} value={k}>{rotuloEnvio(k)}</SelectItem>)}</SelectContent></Select>
            <Select value={periodo} onValueChange={(v) => definir({ periodo: v })}><SelectTrigger className="w-40" aria-label="Período"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="mes">Este mês</SelectItem><SelectItem value="anterior">Mês passado</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem><SelectItem value="tudo">Todo o período</SelectItem></SelectContent></Select>
            {periodo === "custom" && <>
              <Input type="date" aria-label="De" value={f("de")} onChange={(e) => definir({ de: e.target.value })} className="w-40" />
              <Input type="date" aria-label="Até" value={f("ate")} onChange={(e) => definir({ ate: e.target.value })} className="w-40" />
            </>}
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Checkbox checked={mostrarAntigas} onCheckedChange={(c) => definir({ antigas: c ? "1" : "" })} />Mostrar tentativas antigas
            </label>
            <Button variant="outline" size="sm" disabled={!!ocupado} onClick={() => void baixar(filtrados.map((g) => g.principal), `NFSe_${rotuloPeriodo}.zip`)}>
              <Download className="h-4 w-4 mr-1" />Baixar notas do período
            </Button>
            {podeGerir && <Button variant="outline" size="sm" onClick={() => setEnderecosLote(true)}><MapPin className="h-4 w-4 mr-1" />Puxar endereços do ADVBox</Button>}
          </div>

          {selecionadas.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-muted/40 p-2.5 text-sm">
              <span className="px-1 font-medium">{selecionadas.size} selecionada(s)</span>
              <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => void imprimir(marcadas)}>{ocupado === "imprimir" ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Printer className="h-4 w-4 mr-1" />}Imprimir selecionadas</Button>
              <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => void baixar(marcadas, "NFSe_selecionadas.zip")}><Download className="h-4 w-4 mr-1" />Baixar selecionadas</Button>
              {podeGerir && <Button size="sm" variant="outline" disabled={!!ocupado} onClick={() => void liberar(marcadas)}><Send className="h-4 w-4 mr-1" />Liberar envio</Button>}
              <Button size="sm" variant="ghost" onClick={() => setSelecionadas(new Set())}><X className="h-4 w-4 mr-1" />Limpar</Button>
            </div>
          )}

          <ListaNotas grupos={filtrados} carregando={isLoading} celular={celular} nomeDe={nomeDe}
            selecionadas={selecionadas} alternar={alternar} alternarTodas={alternarTodas}
            abertos={abertos} alternarGrupo={alternarGrupo} todosAbertos={mostrarAntigas}
            podeEditar={podeEditar} podeGerir={podeGerir} acoes={acoes} />
        </TabsContent>
        <TabsContent value="config"><Configuracao cfg={cfg} podeAlterar={podeGerir} /></TabsContent>
      </Tabs>

      {emitir && <EmitirDialog open onClose={() => setEmitir(null)} cfg={cfg} notas={notas as any[]} substitui={emitir.substitui} />}
      {detalhe && <DetalheNota nota={detalhe} nome={nomeDe(detalhe)} todas={notas as any[]} podeEditar={podeEditar} podeGerir={podeGerir} acoes={acoes} onClose={() => setDetalheId(null)} />}
      {cancelar && <CancelarDialog nota={cancelar.nota} nome={nomeDe(cancelar.nota)} modo={cancelar.modo} onClose={() => setCancelar(null)}
        onCancelada={(status) => {
          const { nota, modo } = cancelar; setCancelar(null);
          if (modo === "substituir" && status !== "CANCELLATION_DENIED") { setDetalheId(null); setEmitir({ substitui: { ...nota, status, customer_name: nomeDe(nota) } }); }
        }} />}
      {enderecoDe && <CompletarEnderecoDialog customer={enderecoDe.asaas_customer_id ?? enderecoDe.payload?.customer} notaId={enderecoDe.id} nome={nomeDe(enderecoDe)}
        onClose={() => setEnderecoDe(null)}
        onSalvo={() => {
          const n = enderecoDe; setEnderecoDe(null); invalidarNotas(qc, n.id);
          if (podeTentarDeNovo(n)) toast.success("Endereço completo. Agora tente emitir a nota de novo.", { duration: 15000, action: { label: "Tentar de novo", onClick: () => void tentar(n) } });
        }} />}
      {enderecosLote && <EnderecosLoteDialog onClose={() => setEnderecosLote(false)} />}
      {enviar && <EnviarDialog nota={enviar} nome={nomeDe(enviar)} cfg={cfg} onClose={() => setEnviar(null)} />}
    </ModulePage>
  );
}
