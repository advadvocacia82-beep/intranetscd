/** Emissão em 3 passos: escolher → conferir (validação automática, nada é enviado) → confirmar e emitir. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronDown, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import { ASAAS_PAGOS } from "@/lib/inadimplencia";
import { notaAtiva, podeEmitirSubstituta } from "../../../../supabase/functions/_shared/nfse-regras";
import { EnderecoPendente } from "./EnderecoCliente";
import { AliquotasForm, IMPOSTOS_ZERO, NbsSelect, Selo, chamar, fmtBRL, fmtData, hojeISO, invalidarNotas, num, sbAny, type Impostos } from "./comum";

const PASSOS = ["Escolher", "Conferir", "Confirmar e emitir"];

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Collapsible className="rounded-xl border">
      <CollapsibleTrigger className="group flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium">
        {titulo}<ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t p-3">{children}</CollapsibleContent>
    </Collapsible>
  );
}

export default function EmitirDialog({ open, onClose, cfg, notas, substitui }: { open: boolean; onClose: () => void; cfg: any; notas: any[]; substitui?: any | null }) {
  const qc = useQueryClient();
  const base = substitui ?? null;
  const [passo, setPasso] = useState(1);
  const [tipo, setTipo] = useState<"cobranca" | "avulsa">(base ? (base.asaas_payment_id ? "cobranca" : "avulsa") : "cobranca");
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState<any>(() => !base ? null : base.asaas_payment_id
    ? { asaas_id: base.asaas_payment_id, asaas_customer_id: base.asaas_customer_id, customer_name: base.customer_name, value: base.valor, due_date: null, status: null }
    : { asaas_id: base.asaas_customer_id, name: base.customer_name, cpf_cnpj: null });
  const [valor, setValor] = useState(base ? String(base.valor ?? "") : "");
  const [data, setData] = useState(hojeISO());
  const [descricao, setDescricao] = useState(base?.descricao_servico ?? cfg?.descricao_padrao ?? "");
  const [obs, setObs] = useState(base?.observacoes ?? cfg?.observacoes_padrao ?? "");
  const [codigo, setCodigo] = useState(base?.municipal_service_code ?? cfg?.municipal_service_code ?? "");
  const [nomeServ, setNomeServ] = useState(base?.municipal_service_name ?? cfg?.municipal_service_name ?? "");
  const [impostos, setImpostos] = useState<Impostos>({ ...IMPOSTOS_ZERO, ...(cfg?.impostos ?? {}), ...(base?.impostos ?? {}) });
  const [enviando, setEnviando] = useState(false);
  const [validacao, setValidacao] = useState<any>(null);
  const [validando, setValidando] = useState(false);
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [confirmo, setConfirmo] = useState(false);
  const [statusAntiga, setStatusAntiga] = useState<string | null>(base?.status ?? null);
  const [esperaEsgotada, setEsperaEsgotada] = useState(false);

  const comNota = useMemo(() => new Set(notas.filter((n) => n.asaas_payment_id && notaAtiva(n.status)).map((n) => n.asaas_payment_id)), [notas]);
  const substituta = base ? podeEmitirSubstituta(statusAntiga) : { pode: true, motivo: null };

  // Nota substituta: acompanha o cancelamento da antiga a cada 15 s, por até 3 min.
  const tentativas = useRef(0);
  useEffect(() => {
    if (!base || statusAntiga !== "PROCESSING_CANCELLATION") return;
    const t = setInterval(async () => {
      tentativas.current += 1;
      if (tentativas.current > 12) { clearInterval(t); setEsperaEsgotada(true); return; }
      try {
        const r = await chamar("asaas-invoices", { action: "consultar", nota_id: base.id });
        if (r?.status && r.status !== statusAntiga) { setStatusAntiga(r.status); invalidarNotas(qc, base.id); }
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 15_000);
    return () => clearInterval(t);
  }, [base, statusAntiga, qc]);

  const { data: opcoes = [], isFetching } = useQuery({
    queryKey: ["nf-busca", tipo, busca],
    enabled: open && busca.trim().length >= 3,
    queryFn: async () => {
      const q = `%${busca.trim()}%`;
      if (tipo === "cobranca") {
        const { data } = await sbAny.from("asaas_charges").select("asaas_id, asaas_customer_id, customer_name, value, due_date, status, description")
          .ilike("customer_name", q).not("status", "in", "(DELETED,REFUNDED)").order("due_date", { ascending: false }).limit(40);
        return data ?? [];
      }
      const { data } = await sbAny.from("asaas_customers").select("asaas_id, name, cpf_cnpj").ilike("name", q).limit(20);
      return data ?? [];
    },
  });
  // Primeiro as cobranças PAGAS que ainda não têm nota.
  const lista = useMemo(() => {
    if (tipo !== "cobranca") return opcoes;
    const peso = (o: any) => (comNota.has(o.asaas_id) ? 2 : ASAAS_PAGOS.includes(o.status) ? 0 : 1);
    return [...opcoes].sort((a: any, b: any) => peso(a) - peso(b));
  }, [opcoes, tipo, comNota]);

  const escolher = (o: any) => { setSel(o); if (tipo === "cobranca") setValor(String(o.value ?? "")); };
  const passo1Ok = !!sel && num(valor) > 0 && !!descricao.trim() && !!String(codigo).trim();

  const validar = async () => {
    setValidando(true); setValidacao(null); setErroValidacao(null); setConfirmo(false);
    try {
      setValidacao(await chamar("asaas-invoices", {
        action: "validar", payment: tipo === "cobranca" ? sel.asaas_id : null,
        customer: tipo === "cobranca" ? sel.asaas_customer_id : sel.asaas_id, valor: num(valor), municipal_service_code: codigo || null,
      }));
    } catch (e: any) { setErroValidacao(e.message); } finally { setValidando(false); }
  };
  const irPara = (p: number) => { setPasso(p); if (p === 2) void validar(); };

  const enviar = async () => {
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
        ...(base ? { substitui_nota_id: base.id } : {}),
      });
      toast.success(r?.status ? "Nota enviada ao Asaas. Aguarde a autorização da prefeitura." : "Nota registrada.");
      invalidarNotas(qc);
      onClose();
    } catch (e: any) { toast.error(e.message); invalidarNotas(qc); }
    finally { setEnviando(false); }
  };

  const rotuloSel = sel && (tipo === "cobranca"
    ? [sel.customer_name ?? "Cliente", fmtBRL(sel.value), sel.due_date ? `venc. ${fmtData(sel.due_date)}` : null].filter(Boolean).join(" · ")
    : [sel.name ?? "Cliente", sel.cpf_cnpj].filter(Boolean).join(" · "));
  const t = validacao?.tomador;
  // Endereço que falta é completado sozinho na emissão (ADVBox, CPF/CNPJ igual). Só quando não dá aparece o quadro para digitar.
  const endAuto: { campo: string; para: string }[] | null = validacao?.endereco_automatico?.mudancas ?? null;
  const pendEndereco: string[] = validacao?.pendencias_endereco ?? [];
  const outrasPendencias: string[] = (validacao?.pendencias ?? []).filter((x: string) => !pendEndereco.includes(x));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{base ? "Emitir nota substituta" : "Emitir nota fiscal"}</DialogTitle>
          <DialogDescription className="sr-only">Emissão de nota fiscal em três passos</DialogDescription></DialogHeader>
        <ol className="flex items-center gap-2 text-xs">
          {PASSOS.map((p, i) => (
            <li key={p} className="flex flex-1 items-center gap-2">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-semibold",
                passo > i + 1 ? "border-primary bg-primary text-primary-foreground" : passo === i + 1 ? "border-primary text-primary" : "text-muted-foreground")}>
                {passo > i + 1 ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn("truncate", passo === i + 1 ? "font-semibold" : "text-muted-foreground")}>{p}</span>
              {i < 2 && <span className="h-px flex-1 bg-border" />}
            </li>
          ))}
        </ol>

        {base && (
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm space-y-1">
            <p className="font-medium">Esta nota substitui a NFS-e nº {base.numero ?? "—"}</p>
            {!substituta.pode && <p className="flex items-center gap-1.5">
              {statusAntiga === "PROCESSING_CANCELLATION" && !esperaEsgotada && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{substituta.motivo}
              {esperaEsgotada && statusAntiga === "PROCESSING_CANCELLATION" && " — a prefeitura ainda não respondeu. Feche e use \"Emitir a nota substituta\" na nota cancelada mais tarde."}
            </p>}
            {statusAntiga === "CANCELLATION_DENIED" && <p>Fale com a contabilidade; pode ser necessário fazer a substituição direto no Portal Nacional da NFS-e.</p>}
          </div>
        )}

        {passo === 1 && (
          <div className="space-y-4">
            <Tabs value={tipo} onValueChange={(v) => { setTipo(v as any); setSel(null); setBusca(""); }}>
              <TabsList><TabsTrigger value="cobranca">Vinculada a cobrança</TabsTrigger><TabsTrigger value="avulsa">Avulsa</TabsTrigger></TabsList>
            </Tabs>
            <div>
              <Label>{tipo === "cobranca" ? "Buscar cobrança pelo nome do cliente" : "Buscar cliente do Asaas"}</Label>
              {sel ? (
                <div className="mt-1 rounded-xl border p-3 text-sm flex items-center justify-between gap-2">
                  <span className="break-words">{rotuloSel}</span>
                  <Button size="sm" variant="ghost" onClick={() => setSel(null)}>Trocar</Button>
                </div>
              ) : (
                <>
                  <div className="relative mt-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input className="pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite ao menos 3 letras" /></div>
                  {busca.trim().length >= 3 && (
                    <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border divide-y">
                      {isFetching && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                      {!isFetching && lista.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nada encontrado.</p>}
                      {lista.map((o: any) => (
                        <button key={o.asaas_id} type="button" onClick={() => escolher(o)} className="flex w-full items-center justify-between gap-2 p-2.5 text-left text-sm hover:bg-muted">
                          {tipo === "cobranca"
                            ? <><span className="break-words">{o.customer_name} — {fmtBRL(o.value)} — venc. {fmtData(o.due_date)}</span>
                              <span className="flex shrink-0 gap-1">
                                {ASAAS_PAGOS.includes(o.status) ? <Selo cor="verde">Paga</Selo> : <span className="text-xs text-muted-foreground">({o.status})</span>}
                                {comNota.has(o.asaas_id) && <Selo cor="cinza">já tem nota</Selo>}
                              </span></>
                            : <span>{o.name} <span className="text-muted-foreground">{o.cpf_cnpj}</span></span>}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Valor (R$)</Label><Input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
              <div><Label>Data de emissão</Label><Input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
            </div>
            <div><Label>Descrição do serviço</Label><Textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
            <div><Label>Observações</Label><Textarea rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></div>
            <Secao titulo="Dados do serviço">
              <p className="text-xs text-muted-foreground">Já preenchidos pelo modelo padrão. Altere só se a contabilidade orientar.</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <div><Label>Código do serviço (municipal / Portal Nacional)</Label><Input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="ex.: 17.14" /></div>
                <div><Label>Nome do serviço</Label><Input value={nomeServ} onChange={(e) => setNomeServ(e.target.value)} /></div>
              </div>
              <NbsSelect valor={impostos.nbsCode} onChange={(c) => setImpostos({ ...impostos, nbsCode: c })} />
            </Secao>
            <Secao titulo="Impostos e retenções (avançado)">
              <p className="text-xs text-muted-foreground">Já preenchidos pelo modelo padrão.</p>
              <AliquotasForm valor={impostos} onChange={setImpostos} />
            </Secao>
            {!String(codigo).trim() && <p className="text-xs text-destructive">Informe o código do serviço em "Dados do serviço".</p>}
          </div>
        )}

        {passo === 2 && (
          <div className="space-y-3 text-sm">
            {validando && <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Conferindo os dados no Asaas… nada é enviado nesta etapa.</p>}
            {erroValidacao && <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-destructive">
              <p className="font-medium">Não foi possível conferir os dados.</p><p className="break-words">{erroValidacao}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={validar}>Tentar novamente</Button></div>}
            {validacao && (
              <div className="rounded-xl border p-3 space-y-2">
                <p className="font-medium">Prévia da nota (nada foi enviado)</p>
                {t && <div><p className="text-xs text-muted-foreground">Tomador</p><p>{t.nome ?? "—"} · CPF/CNPJ {t.cpf_cnpj ?? "—"}</p>
                  <p>{[t.endereco, t.numero, t.bairro, t.cidade, t.uf, t.cep].filter(Boolean).join(", ") || (endAuto ? "Endereço ainda não cadastrado no Asaas" : "Endereço não cadastrado")}</p></div>}
                <div><p className="text-xs text-muted-foreground">Valor e serviço</p><p>{fmtBRL(num(valor))} · {codigo || "—"} {nomeServ}</p></div>
                {validacao.conta && <p className="text-muted-foreground">Emissor no Asaas: {validacao.conta.razao ?? "—"} · {validacao.conta.cidade ?? "—"}/{validacao.conta.uf ?? "—"}</p>}
                {endAuto && <p className="rounded-lg border p-2.5" data-testid="endereco-automatico">
                  <span className="font-medium">Endereço completado sozinho na emissão, com os dados do ADVBox:</span>{" "}
                  {endAuto.map((m) => `${m.campo} ${m.para}`).join(", ") || "cidade definida pelo CEP"}. Não é preciso conferir nem aprovar.</p>}
                {pendEndereco.length > 0 && validacao.customer && <EnderecoPendente customer={validacao.customer} onSalvo={validar} />}
                {outrasPendencias.length > 0 && <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-2.5"><p className="font-medium text-destructive">Pendências que impedem a emissão:</p><ul className="list-disc pl-5">{outrasPendencias.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
                {validacao.avisos?.length > 0 && <div className="rounded-lg border border-warning/40 bg-warning/10 p-2.5"><p className="font-medium">Avisos:</p><ul className="list-disc pl-5">{validacao.avisos.map((x: string) => <li key={x}>{x}</li>)}</ul></div>}
                {validacao.ok && !validacao.avisos?.length && <p className="flex items-center gap-1.5 text-success"><Check className="h-4 w-4" />Tudo certo para emitir.</p>}
                <p className="text-muted-foreground">Notas ativas desta cliente no Asaas: {validacao.notas_existentes?.asaas?.length ?? 0}</p>
              </div>
            )}
          </div>
        )}

        {passo === 3 && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border p-3 space-y-1">
              <p className="text-xs text-muted-foreground">Você vai emitir</p>
              <p className="text-lg font-bold">{fmtBRL(num(valor))}</p>
              <p className="break-words">{t?.nome ?? (tipo === "cobranca" ? sel?.customer_name : sel?.name) ?? "—"}</p>
              <p className="text-muted-foreground">Data {fmtData(data)} · Serviço {codigo || "—"}</p>
              <p className="whitespace-pre-wrap break-words">{descricao}</p>
            </div>
            <label className="flex gap-2 items-start rounded-xl border p-3">
              <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} className="mt-1" />
              <span>Sou administrador e autorizo a emissão real</span>
            </label>
            {!substituta.pode && <p className="text-warning font-medium">{substituta.motivo}</p>}
            <p className="text-xs text-muted-foreground flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />Esta é uma emissão real enviada à prefeitura. Confira os dados e as alíquotas com a contabilidade.</p>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          {passo > 1 && <Button variant="ghost" onClick={() => setPasso(passo - 1)} disabled={enviando}>Voltar</Button>}
          {passo === 1 && <Button onClick={() => irPara(2)} disabled={!passo1Ok}>Continuar</Button>}
          {passo === 2 && <Button onClick={() => setPasso(3)} disabled={validando || !validacao?.ok}>Continuar</Button>}
          {passo === 3 && (
            <Button onClick={enviar} disabled={enviando || !validacao?.ok || !confirmo || !substituta.pode}>
              {enviando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Emitir nota
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
