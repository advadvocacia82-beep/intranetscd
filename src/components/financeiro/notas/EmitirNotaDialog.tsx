// Emissão de NFS-e em 3 passos: (1) escolher cobrança/cliente → (2) conferir (validação automática,
// nada é enviado) → (3) confirmar e emitir. A emissão em si continua na função "asaas-invoices".
// Também serve para a NOTA SUBSTITUTA: abre preenchido com os dados da nota antiga e só libera
// o botão de emitir quando a prefeitura confirmar o cancelamento dela.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { situacaoSubstituta, mensagemLegivel, type NotaLike } from "@/lib/nfse";
import { notaAtiva, PAGAMENTO_PAGO } from "../../../../supabase/functions/_shared/nfse-regras";
import { chamar, fmtBRL, fmtData, hojeISO, num, sbAny, Etiqueta, IMPOSTOS_ZERO, type Impostos } from "./comum";
import { ImpostosForm } from "./ConfiguracaoFiscal";

const PASSOS = ["Escolher", "Conferir", "Confirmar"];
const CONSULTA_MS = 15_000;
const CONSULTA_MAX_MS = 3 * 60_000;

const STATUS_COBRANCA: Record<string, string> = {
  RECEIVED: "Paga", CONFIRMED: "Paga", RECEIVED_IN_CASH: "Paga em dinheiro", PENDING: "Em aberto", OVERDUE: "Vencida",
};

function Recolhido({ titulo, resumo, children }: { titulo: string; resumo?: string; children: React.ReactNode }) {
  return (
    <details className="rounded-xl border group">
      <summary className="cursor-pointer select-none list-none px-3 py-2.5 text-sm font-medium flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5"><ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" />{titulo}</span>
        {resumo && <span className="text-xs font-normal text-muted-foreground truncate">{resumo}</span>}
      </summary>
      <div className="border-t p-3">{children}</div>
    </details>
  );
}

export default function EmitirNotaDialog({
  open, onClose, cfg, notas, substituir,
}: { open: boolean; onClose: () => void; cfg: any; notas: NotaLike[]; substituir?: NotaLike | null }) {
  const qc = useQueryClient();
  const s = substituir ?? null;
  const [passo, setPasso] = useState(0);
  const [tipo, setTipo] = useState<"cobranca" | "avulsa">(s && !s.asaas_payment_id ? "avulsa" : "cobranca");
  const [busca, setBusca] = useState("");
  // Nota substituta: a cobrança/cliente já vem escolhida a partir da nota antiga.
  const [sel, setSel] = useState<any>(() => !s ? null : s.asaas_payment_id
    ? { asaas_id: s.asaas_payment_id, asaas_customer_id: s.asaas_customer_id, customer_name: s.customer_name, value: s.valor, due_date: null, status: null }
    : { asaas_id: s.asaas_customer_id, name: s.customer_name, cpf_cnpj: null });
  const [valor, setValor] = useState(s ? String(s.valor ?? "") : "");
  const [data, setData] = useState(s?.data_efetiva ? String(s.data_efetiva).slice(0, 10) : hojeISO());
  const [descricao, setDescricao] = useState(s?.descricao_servico ?? cfg?.descricao_padrao ?? "");
  const [obs, setObs] = useState(s?.observacoes ?? cfg?.observacoes_padrao ?? "");
  const [codigo, setCodigo] = useState(s?.municipal_service_code ?? cfg?.municipal_service_code ?? "");
  const [nomeServ, setNomeServ] = useState(s?.municipal_service_name ?? cfg?.municipal_service_name ?? "");
  const [impostos, setImpostos] = useState<Impostos>({ ...IMPOSTOS_ZERO, ...(cfg?.impostos ?? {}), ...((s?.impostos as any) ?? {}) });
  const [enviando, setEnviando] = useState(false);
  const [validacao, setValidacao] = useState<any>(null);
  const [validando, setValidando] = useState(false);
  const [erroValidacao, setErroValidacao] = useState<string | null>(null);
  const [confirmo, setConfirmo] = useState(false);

  /* ── Nota substituta: acompanha o cancelamento da antiga ── */
  const [statusAntiga, setStatusAntiga] = useState<string | null>(s?.status ?? null);
  const [motivoNegado, setMotivoNegado] = useState<string | null>(s?.status === "CANCELLATION_DENIED" ? mensagemLegivel(s?.erro) : null);
  const [esperaEsgotada, setEsperaEsgotada] = useState(false);
  const situacao = s ? situacaoSubstituta(statusAntiga) : "liberada";
  const inicioEspera = useRef(Date.now());
  useEffect(() => {
    if (!open || !s || situacao !== "aguardando") return;
    let vivo = true;
    const consultar = async () => {
      if (Date.now() - inicioEspera.current > CONSULTA_MAX_MS) { setEsperaEsgotada(true); return; }
      try {
        const r = await chamar("asaas-invoices", { action: "consultar", nota_id: s.id });
        if (!vivo) return;
        if (r?.status) setStatusAntiga(r.status);
        if (r?.status === "CANCELLATION_DENIED") {
          const { data: n } = await sbAny.from("fin_notas_fiscais").select("erro").eq("id", s.id).maybeSingle();
          if (vivo) setMotivoNegado(mensagemLegivel(n?.erro));
        }
        if (r?.status && r.status !== "PROCESSING_CANCELLATION") qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
      } catch { /* tenta de novo no próximo ciclo */ }
    };
    const t = setInterval(consultar, CONSULTA_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [open, s, situacao, qc]);

  const resetVal = () => { setValidacao(null); setConfirmo(false); setErroValidacao(null); };

  /* ── Passo 1: busca ── */
  const { data: opcoes = [], isFetching } = useQuery({
    queryKey: ["nf-busca", tipo, busca],
    enabled: open && !s && busca.trim().length >= 3,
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
  const comNota = useMemo(() => new Set(notas.filter((n) => n.asaas_payment_id && notaAtiva(n.status)).map((n) => String(n.asaas_payment_id))), [notas]);
  // Primeiro as cobranças PAGAS que ainda não têm nota; depois as demais (mantendo o vencimento mais recente antes).
  const opcoesOrdenadas = useMemo(() => {
    if (tipo !== "cobranca") return opcoes;
    const peso = (o: any) => (comNota.has(String(o.asaas_id)) ? 2 : PAGAMENTO_PAGO.includes(o.status) ? 0 : 1);
    return [...opcoes].sort((a: any, b: any) => peso(a) - peso(b) || String(b.due_date ?? "").localeCompare(String(a.due_date ?? "")));
  }, [opcoes, comNota, tipo]);

  const escolher = (o: any) => { setSel(o); resetVal(); if (tipo === "cobranca") setValor(String(o.value ?? "")); };

  const payment = tipo === "cobranca" ? sel?.asaas_id ?? null : null;
  const customer = tipo === "cobranca" ? sel?.asaas_customer_id ?? null : sel?.asaas_id ?? null;
  const passo1Ok = !!sel && num(valor) > 0 && !!data && descricao.trim().length >= 3 && String(codigo).trim().length > 0;

  /* ── Passo 2: a validação roda sozinha ao entrar ── */
  const validar = async () => {
    setValidando(true); resetVal();
    try {
      setValidacao(await chamar("asaas-invoices", { action: "validar", payment, customer, valor: num(valor), municipal_service_code: codigo || null }));
    } catch (e: any) { setErroValidacao(e.message); } finally { setValidando(false); }
  };
  useEffect(() => {
    // Na substituta, a cobrança só fica livre depois do cancelamento confirmado: espera para validar.
    if (open && passo === 1 && !validacao && !validando && !erroValidacao && situacao === "liberada") void validar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, passo, situacao]);

  const enviar = async () => {
    setEnviando(true);
    try {
      const r = await chamar("asaas-invoices", {
        action: "emitir", payment, customer,
        customer_name: tipo === "cobranca" ? sel.customer_name : sel.name,
        valor: num(valor), data_efetiva: data, descricao, observacoes: obs || null,
        municipal_service_code: cfg?.municipal_service_id ? null : codigo || null,
        municipal_service_id: cfg?.municipal_service_id && codigo === cfg?.municipal_service_code ? cfg.municipal_service_id : null,
        municipal_service_name: nomeServ || null, impostos, confirmacao_producao: true,
        ...(s ? { substitui_nota_id: s.id } : {}),
      });
      toast.success(r?.status ? "Nota enviada ao Asaas. Aguarde a autorização da prefeitura." : "Nota registrada.");
      qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
      onClose();
    } catch (e: any) { toast.error(e.message); qc.invalidateQueries({ queryKey: ["notas-fiscais"] }); }
    finally { setEnviando(false); }
  };

  const podeEmitir = situacao === "liberada" && !!validacao?.ok && confirmo && passo1Ok;
  const tomador = validacao?.tomador;
  const nomeSel = sel ? (tipo === "cobranca" ? sel.customer_name : sel.name) : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{s ? "Emitir a nota substituta" : "Emitir nota fiscal"}</DialogTitle>
          <DialogDescription>Nada é enviado à prefeitura antes do último passo.</DialogDescription>
        </DialogHeader>

        <ol className="flex items-center gap-2" aria-label="Etapas da emissão">
          {PASSOS.map((p, i) => (
            <li key={p} className="flex items-center gap-2 flex-1" aria-current={i === passo ? "step" : undefined}>
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                i < passo ? "bg-primary text-primary-foreground" : i === passo ? "bg-primary/15 text-primary ring-1 ring-primary" : "bg-muted text-muted-foreground")}>
                {i < passo ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={cn("text-sm", i === passo ? "font-medium" : "text-muted-foreground")}>{p}</span>
              {i < PASSOS.length - 1 && <span className="h-px flex-1 bg-border" />}
            </li>
          ))}
        </ol>

        {s && (
          <div className={cn("rounded-xl border p-3 text-sm", situacao === "negada" ? "border-destructive/40 bg-destructive/5" : "border-amber-300/60 bg-amber-50 dark:bg-amber-950/20")}>
            <p className="font-medium">Esta nota substitui a NFS-e nº {s.numero ?? "sem número"}.</p>
            {situacao === "aguardando" && (
              <p className="mt-1 flex items-start gap-1.5">
                {!esperaEsgotada && <Loader2 className="h-4 w-4 animate-spin shrink-0 mt-0.5" />}
                {esperaEsgotada
                  ? "A prefeitura ainda não confirmou o cancelamento. Você pode fechar: a nota cancelada ganha o botão “Emitir a nota substituta” quando o cancelamento for confirmado."
                  : "Aguardando a prefeitura confirmar o cancelamento. Esta janela confere sozinha a cada 15 segundos."}
              </p>
            )}
            {situacao === "negada" && (
              <p className="mt-1 text-destructive">
                A prefeitura não aceitou o cancelamento{motivoNegado ? `: ${motivoNegado}` : "."} A nota substituta não pode ser emitida.
                Fale com a contabilidade; pode ser necessário fazer a substituição direto no Portal Nacional da NFS-e.
              </p>
            )}
            {situacao === "bloqueada" && <p className="mt-1">A nota anterior ainda não foi cancelada.</p>}
            {situacao === "liberada" && <p className="mt-1 text-muted-foreground">Cancelamento confirmado. Confira os dados e emita.</p>}
          </div>
        )}

        {/* ───── Passo 1 ───── */}
        {passo === 0 && (
          <div className="space-y-4">
            {!s && (
              <Tabs value={tipo} onValueChange={(v) => { setTipo(v as any); setSel(null); setBusca(""); resetVal(); }}>
                <TabsList><TabsTrigger value="cobranca">Vinculada a cobrança</TabsTrigger><TabsTrigger value="avulsa">Avulsa</TabsTrigger></TabsList>
              </Tabs>
            )}
            <div>
              <Label htmlFor="nf-busca">{tipo === "cobranca" ? "Cobrança" : "Cliente"}</Label>
              {sel ? (
                <div className="mt-1 rounded-xl border p-3 text-sm flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{nomeSel ?? "Cliente"}</span>
                    {tipo === "cobranca"
                      ? <span className="text-muted-foreground"> · {fmtBRL(sel.value)}{sel.due_date ? ` · venc. ${fmtData(sel.due_date)}` : ""}{sel.status ? ` · ${STATUS_COBRANCA[sel.status] ?? sel.status}` : ""}</span>
                      : sel.cpf_cnpj ? <span className="text-muted-foreground"> · {sel.cpf_cnpj}</span> : null}
                  </span>
                  {!s && <Button size="sm" variant="ghost" onClick={() => { setSel(null); resetVal(); }}>Trocar</Button>}
                </div>
              ) : (
                <>
                  <div className="relative mt-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input id="nf-busca" className="pl-8" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Digite ao menos 3 letras do nome do cliente" /></div>
                  {busca.trim().length >= 3 && (
                    <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border divide-y">
                      {isFetching && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                      {!isFetching && opcoesOrdenadas.length === 0 && <p className="p-3 text-sm text-muted-foreground">Nada encontrado.</p>}
                      {opcoesOrdenadas.map((o: any) => {
                        const jaTem = tipo === "cobranca" && comNota.has(String(o.asaas_id));
                        return (
                          <button key={o.asaas_id} type="button" onClick={() => escolher(o)} className="w-full text-left p-2.5 text-sm hover:bg-muted flex items-center justify-between gap-2">
                            {tipo === "cobranca" ? (
                              <>
                                <span>{o.customer_name} — {fmtBRL(o.value)} — venc. {fmtData(o.due_date)}</span>
                                <span className="flex shrink-0 gap-1">
                                  {jaTem && <Etiqueta tom="cinza">já tem nota</Etiqueta>}
                                  <Etiqueta tom={PAGAMENTO_PAGO.includes(o.status) ? "verde" : "amarelo"}>{STATUS_COBRANCA[o.status] ?? o.status}</Etiqueta>
                                </span>
                              </>
                            ) : <span>{o.name} <span className="text-muted-foreground">{o.cpf_cnpj}</span></span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label htmlFor="nf-valor">Valor (R$)</Label><Input id="nf-valor" inputMode="decimal" value={valor} onChange={(e) => { setValor(e.target.value); resetVal(); }} /></div>
              <div><Label htmlFor="nf-data">Data de emissão</Label><Input id="nf-data" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
            </div>
            <div><Label htmlFor="nf-desc">Descrição do serviço</Label><Textarea id="nf-desc" rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
            <div><Label htmlFor="nf-obs">Observações</Label><Textarea id="nf-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} /></div>

            <Recolhido titulo="Dados do serviço" resumo={[codigo, nomeServ, impostos.nbsCode && `NBS ${impostos.nbsCode}`].filter(Boolean).join(" · ") || "não preenchido"}>
              <div className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div><Label htmlFor="nf-cod">Código do serviço (municipal / Portal Nacional)</Label><Input id="nf-cod" value={codigo} onChange={(e) => { setCodigo(e.target.value); resetVal(); }} placeholder="ex.: 17.14" /></div>
                  <div><Label htmlFor="nf-nome">Nome do serviço</Label><Input id="nf-nome" value={nomeServ} onChange={(e) => setNomeServ(e.target.value)} /></div>
                </div>
                <ImpostosForm valor={impostos} onChange={setImpostos} parte="nbs" />
              </div>
            </Recolhido>
            <Recolhido titulo="Impostos e retenções (avançado)" resumo={impostos.retainIss ? "ISS retido pelo tomador" : "conforme o modelo padrão"}>
              <ImpostosForm valor={impostos} onChange={setImpostos} parte="impostos" />
            </Recolhido>
            {!String(codigo).trim() && <p className="text-xs text-destructive">Informe o código do serviço em “Dados do serviço” (ou salve o modelo padrão na Configuração fiscal).</p>}
          </div>
        )}

        {/* ───── Passo 2 ───── */}
        {passo === 1 && (
          <div className="space-y-3 text-sm">
            {situacao !== "liberada" ? (
              <p className="rounded-xl border p-3 text-muted-foreground">A conferência dos dados roda assim que o cancelamento da nota anterior for confirmado.</p>
            ) : validando ? (
              <p className="flex items-center gap-2 text-muted-foreground p-3"><Loader2 className="h-4 w-4 animate-spin" />Conferindo os dados no Asaas… nada está sendo enviado.</p>
            ) : erroValidacao ? (
              <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 space-y-2">
                <p className="font-medium text-destructive">Não foi possível conferir os dados.</p>
                <p className="break-words">{erroValidacao}</p>
                <Button size="sm" variant="outline" onClick={validar}>Tentar novamente</Button>
              </div>
            ) : validacao && (
              <>
                <div className="rounded-xl border p-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Tomador</p>
                  <p className="font-medium">{tomador?.nome ?? nomeSel ?? "—"}</p>
                  <p>CPF/CNPJ {tomador?.cpf_cnpj ?? "—"}</p>
                  <p className="text-muted-foreground">{[tomador?.endereco, tomador?.numero, tomador?.bairro, tomador?.cidade, tomador?.uf, tomador?.cep].filter(Boolean).join(", ") || "Endereço não cadastrado"}</p>
                </div>
                <div className="rounded-xl border p-3 grid grid-cols-2 gap-2">
                  <div><p className="text-xs text-muted-foreground">Valor</p><p className="font-semibold text-base">{fmtBRL(num(valor))}</p></div>
                  <div><p className="text-xs text-muted-foreground">Data de emissão</p><p>{fmtData(data)}</p></div>
                  <div className="col-span-2"><p className="text-xs text-muted-foreground">Serviço</p><p>{[codigo, nomeServ].filter(Boolean).join(" — ") || "—"}</p><p className="whitespace-pre-wrap text-muted-foreground">{descricao}</p></div>
                  {validacao.conta && <p className="col-span-2 text-xs text-muted-foreground">Emissor no Asaas: {validacao.conta.razao ?? "—"} · {validacao.conta.cidade ?? "—"}/{validacao.conta.uf ?? "—"}</p>}
                </div>
                {validacao.pendencias?.length > 0 && (
                  <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3">
                    <p className="font-medium text-destructive">Pendências que impedem a emissão</p>
                    <ul className="list-disc pl-5 mt-1">{validacao.pendencias.map((x: string) => <li key={x}>{x}</li>)}</ul>
                  </div>
                )}
                {validacao.avisos?.length > 0 && (
                  <div className="rounded-xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/20 p-3">
                    <p className="font-medium">Avisos</p>
                    <ul className="list-disc pl-5 mt-1">{validacao.avisos.map((x: string) => <li key={x}>{x}</li>)}</ul>
                  </div>
                )}
                {validacao.ok && !validacao.avisos?.length && <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400"><Check className="h-4 w-4" />Tudo certo para emitir.</p>}
              </>
            )}
          </div>
        )}

        {/* ───── Passo 3 ───── */}
        {passo === 2 && (
          <div className="space-y-3 text-sm">
            <div className="rounded-xl border p-3">
              <p className="font-medium">{tomador?.nome ?? nomeSel ?? "—"}</p>
              <p className="text-2xl font-bold tracking-tight">{fmtBRL(num(valor))}</p>
              <p className="text-muted-foreground">{fmtData(data)} · {[codigo, nomeServ].filter(Boolean).join(" — ")}</p>
            </div>
            <label className="flex gap-2 items-start rounded-xl border p-3 cursor-pointer">
              <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} className="mt-1" />
              <span>Sou administrador e autorizo a emissão real (produção) desta nota.</span>
            </label>
            <p className="text-xs text-muted-foreground flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />Esta é uma emissão real enviada à prefeitura. Confira os dados e as alíquotas com a contabilidade.</p>
            {situacao !== "liberada" && <p className="text-xs text-amber-700 dark:text-amber-400">Aguardando a prefeitura confirmar o cancelamento.</p>}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <div className="flex gap-2">
            {passo > 0 && <Button variant="outline" onClick={() => setPasso(passo - 1)} disabled={enviando}><ChevronLeft className="h-4 w-4 mr-1" />Voltar</Button>}
            {passo === 0 && <Button onClick={() => setPasso(1)} disabled={!passo1Ok}>Conferir<ChevronRight className="h-4 w-4 ml-1" /></Button>}
            {passo === 1 && <Button onClick={() => setPasso(2)} disabled={!validacao?.ok || validando || situacao !== "liberada"}>Continuar<ChevronRight className="h-4 w-4 ml-1" /></Button>}
            {passo === 2 && (
              <Button onClick={enviar} disabled={enviando || !podeEmitir} title={situacao !== "liberada" ? "Aguardando a prefeitura confirmar o cancelamento" : undefined}>
                {enviando && <Loader2 className="h-4 w-4 animate-spin mr-1" />}Emitir nota
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
