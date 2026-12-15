// Aba "Configuração fiscal": dados fiscais no Asaas, modelo padrão de emissão e agente de envio.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { avisoSerieDps, serieDpsValida } from "../../../../supabase/functions/_shared/nfse-regras";
import { chamar, num, IMPOSTOS_ZERO, NBS_ADVOCACIA, type Impostos } from "./comum";
import AgenteEnvioCard from "./AgenteEnvioCard";

/** `parte`: "impostos" = só alíquotas e ISS retido; "nbs" = só o código NBS; sem valor = tudo. */
export function ImpostosForm({ valor, onChange, parte }: { valor: Impostos; onChange: (v: Impostos) => void; parte?: "impostos" | "nbs" }) {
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
      {parte !== "nbs" && <div className="flex items-center gap-2"><Switch checked={valor.retainIss} onCheckedChange={(c) => onChange({ ...valor, retainIss: c })} /><Label>ISS retido pelo tomador</Label></div>}
      {parte !== "nbs" && <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {campos.map((k) => (
          <div key={k}><Label className="text-xs uppercase">{k} %</Label>
            <Input inputMode="decimal" value={String(valor[k] ?? 0)} onChange={(e) => onChange({ ...valor, [k]: num(e.target.value) })} /></div>
        ))}
      </div>}
      {parte !== "impostos" && <div className="max-w-md"><Label className="text-xs">Código NBS do serviço desta nota *</Label>
        <select className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          value={valor.nbsCode ?? ""} onChange={(e) => onChange({ ...valor, nbsCode: e.target.value || undefined })}>
          <option value="">{carregandoNbs ? "Carregando códigos do Asaas…" : "Selecione o tipo de serviço…"}</option>
          {opcoesNbs.map((o) => <option key={o.codigo} value={o.codigo}>{o.rotulo}</option>)}
        </select>
        {!carregandoNbs && !(nbsAsaas?.codigos ?? []).length && (
          <p className="text-xs text-destructive mt-1">Não foi possível carregar a lista de códigos NBS do Asaas; os códigos abaixo podem ser recusados.</p>
        )}</div>}
    </div>
  );
}

/* ───────────── Configuração ───────────── */
export default function ConfiguracaoFiscal({ cfg, podeAlterar }: { cfg: any; podeAlterar: boolean }) {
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

      <AgenteEnvioCard cfg={cfg} podeAlterar={podeAlterar} />
    </div>
  );
}