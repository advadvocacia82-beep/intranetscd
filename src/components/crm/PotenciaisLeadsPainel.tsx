import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarClock, Copy, Flame, Loader2, MessageCircle, RefreshCw, Send, Settings2, Timer, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { diaMais } from "@/lib/crm/followups";
import {
  formatarTelefone, resumoPotenciais, type PotencialLead,
} from "../../../supabase/functions/_shared/potenciais-core";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

type Periodo = "hoje" | "ontem" | "7" | "30" | "personalizado";

interface Linha extends PotencialLead {
  entrou_em: string;
  msgs_cliente_total: number;
  ultima_msg_em: string | null;
  responsavel_id: string | null;
}

function intervalo(p: Periodo, de: string, ate: string): { de: string; ate: string } {
  const hoje = diaMais(0);
  if (p === "ontem") return { de: diaMais(-1), ate: diaMais(-1) };
  if (p === "7") return { de: diaMais(-6), ate: hoje };
  if (p === "30") return { de: diaMais(-29), ate: hoje };
  if (p === "personalizado" && de && ate) return de <= ate ? { de, ate } : { de: ate, ate: de };
  return { de: hoje, ate: hoje };
}

const curto = (dia: string) => dia.split("-").reverse().slice(0, 2).join("/");
const hora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

/** Painel de potenciais leads: quem chegou no período e mandou muitas mensagens no dia. */
export function PotenciaisLeadsPainel({
  stageLabels, onAgendarFollowup,
}: { stageLabels: Record<string, string>; onAgendarFollowup: (lead: { id: string; nome: string | null }) => void }) {
  const { isAdmin } = useUserRole();
  const [periodo, setPeriodo] = useState<Periodo>("hoje");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [minimo, setMinimo] = useState<number | null>(null);
  const [configAberta, setConfigAberta] = useState(false);
  const faixa = intervalo(periodo, de, ate);

  const { data: cfg } = useQuery({
    queryKey: ["crm-potenciais-config"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data } = await (supabase.from("crm_potenciais_config" as any) as any).select("*").eq("id", 1).maybeSingle();
      return data as any;
    },
  });
  useEffect(() => { if (cfg && minimo === null) setMinimo(cfg.min_mensagens); }, [cfg, minimo]);

  const { data: lista = [], isFetching, refetch, error } = useQuery({
    queryKey: ["crm-potenciais", faixa.de, faixa.ate, minimo],
    enabled: minimo !== null,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as any)("crm_potenciais_leads", { p_de: faixa.de, p_ate: faixa.ate, p_min: minimo });
      if (error) throw error;
      return (data || []) as Linha[];
    },
  });
  const r = useMemo(() => resumoPotenciais(lista), [lista]);

  const copiarTelefones = () => {
    const txt = lista.map((p) => `${p.nome || ""}\t${formatarTelefone(p.telefone)}`).join("\n");
    navigator.clipboard?.writeText(txt).then(() => toast.success(`${lista.length} contato(s) copiados`), () => toast.error("Não foi possível copiar"));
  };

  const cards = [
    { rotulo: "Potenciais leads", valor: r.total, icone: Flame, cor: "text-orange-500" },
    { rotulo: "Aguardando nossa resposta", valor: r.aguardando, icone: Timer, cor: "text-destructive" },
    { rotulo: "Já no CRM", valor: r.noCrm, icone: Users, cor: "text-primary" },
    { rotulo: "Média de mensagens do cliente", valor: r.media, icone: MessageCircle, cor: "text-emerald-600" },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-3 flex flex-wrap items-center gap-2">
          <Select value={periodo} onValueChange={(v) => setPeriodo(v as Periodo)}>
            <SelectTrigger className="w-[170px] h-9"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="hoje">Hoje</SelectItem>
              <SelectItem value="ontem">Ontem</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="personalizado">Personalizado</SelectItem>
            </SelectContent>
          </Select>
          {periodo === "personalizado" && (
            <>
              <Input type="date" className="h-9 w-[150px]" value={de} onChange={(e) => setDe(e.target.value)} aria-label="De" />
              <Input type="date" className="h-9 w-[150px]" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
            </>
          )}
          <div className="flex items-center gap-1.5">
            <Label className="text-xs whitespace-nowrap">Mín. de mensagens do cliente</Label>
            <Input type="number" min={1} className="h-9 w-[72px]" value={minimo ?? ""} onChange={(e) => setMinimo(Math.max(1, Number(e.target.value) || 1))} />
          </div>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} />Atualizar
            </Button>
            <Button variant="outline" size="sm" onClick={copiarTelefones} disabled={!lista.length}>
              <Copy className="h-3.5 w-3.5 mr-1" />Copiar contatos
            </Button>
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setConfigAberta(true)}>
                <Settings2 className="h-3.5 w-3.5 mr-1" />Relatório diário
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      {error && <p className="text-sm text-destructive">Não foi possível carregar: {(error as any)?.message}</p>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <Card key={c.rotulo}><CardContent className="p-4">
            <c.icone className={`h-4 w-4 ${c.cor}`} />
            <div className="text-2xl font-semibold mt-1">{c.valor}</div>
            <div className="text-xs text-muted-foreground">{c.rotulo}</div>
          </CardContent></Card>
        ))}
      </div>

      {faixa.de !== faixa.ate && (
        <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Potenciais leads por dia</CardTitle></CardHeader>
            <CardContent className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={r.porDia.map((x) => ({ ...x, rotulo: curto(x.dia) }))} margin={{ left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="rotulo" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                  <Bar dataKey="n" name="Potenciais" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Por origem / campanha</CardTitle></CardHeader>
            <CardContent className="space-y-1.5">
              {r.porOrigem.length === 0 && <p className="text-xs text-muted-foreground">Sem dados.</p>}
              {r.porOrigem.slice(0, 10).map((o) => (
                <div key={o.origem} className="flex items-center justify-between text-sm">
                  <span className="truncate">{o.origem}</span><Badge variant="secondary">{o.n}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Lista ({lista.length})</CardTitle>
          <p className="text-xs text-muted-foreground">
            Conversas do WhatsApp Comercial que chegaram no período e em que o cliente mandou {minimo ?? "…"}+ mensagens no dia da chegada.
          </p>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {isFetching && !lista.length ? (
            <p className="p-4 text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>
          ) : !lista.length ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nenhum potencial lead no período.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead><TableHead>Telefone</TableHead><TableHead>Chegou</TableHead>
                  <TableHead className="text-right">Msgs cliente</TableHead><TableHead>Etapa</TableHead>
                  <TableHead>Última mensagem</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((p) => (
                  <TableRow key={p.conversation_id}>
                    <TableCell className="font-medium max-w-[180px] truncate">{p.nome || "Sem nome"}</TableCell>
                    <TableCell className="whitespace-nowrap">{formatarTelefone(p.telefone)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs">{hora(p.entrou_em)}</TableCell>
                    <TableCell className="text-right font-semibold">{p.msgs_cliente_dia}</TableCell>
                    <TableCell>
                      {p.etapa ? <Badge variant="outline" className="text-[10px]">{stageLabels[p.etapa] || p.etapa}</Badge>
                        : <Badge variant="secondary" className="text-[10px]">fora do CRM</Badge>}
                    </TableCell>
                    <TableCell className="max-w-[260px]">
                      <div className="text-xs truncate" title={p.ultima_msg || ""}>
                        {p.ultima_msg_do_cliente ? <span className="text-destructive font-medium">Cliente: </span> : <span className="text-muted-foreground">Nós: </span>}
                        {p.ultima_msg || "—"}
                      </div>
                      <div className="text-[10px] text-muted-foreground">{hora(p.ultima_msg_em)}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex gap-1">
                        <Link to="/comercial/whatsapp"><Button size="sm" variant="ghost" className="h-7 px-2" title="Abrir o WhatsApp Comercial"><MessageCircle className="h-3.5 w-3.5" /></Button></Link>
                        {p.lead_id && (
                          <Button size="sm" variant="ghost" className="h-7 px-2" title="Agendar follow-up"
                            onClick={() => onAgendarFollowup({ id: p.lead_id!, nome: p.nome })}>
                            <CalendarClock className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {configAberta && <RelatorioPotenciaisConfig onClose={() => setConfigAberta(false)} />}
    </div>
  );
}

async function chamar(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("crm-potenciais-relatorio", { body });
  const msg = (data as any)?.error || (data as any)?.erro;
  if (error || msg) {
    let texto = msg as string | undefined;
    if (!texto && (error as any)?.context?.json) texto = (await (error as any).context.json().catch(() => null))?.error;
    throw new Error(texto || (error as any)?.message || "Falha");
  }
  return data as any;
}

/** Configuração do relatório diário para o grupo (somente administrador). */
function RelatorioPotenciaisConfig({ onClose }: { onClose: () => void }) {
  const [cfg, setCfg] = useState<any | null>(null);
  const [grupos, setGrupos] = useState<{ id: string; name: string }[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [previa, setPrevia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  useEffect(() => {
    (supabase.from("crm_potenciais_config" as any) as any).select("*").eq("id", 1).maybeSingle()
      .then(({ data }: any) => setCfg(data));
  }, []);
  const set = (p: Record<string, unknown>) => setCfg((c: any) => ({ ...c, ...p }));

  const carregarGrupos = async () => {
    setCarregandoGrupos(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", { body: { sector: "comercial" } });
      if (error) throw error;
      setGrupos(((data as any)?.groups ?? []).map((g: any) => ({ id: String(g.group_id), name: String(g.group_name || g.group_id) })));
      if ((data as any)?.connected === false) toast.warning("WhatsApp Comercial desconectado.");
    } catch (e: any) { toast.error(`Não consegui listar os grupos: ${e?.message || e}`); }
    finally { setCarregandoGrupos(false); }
  };

  const salvar = async () => {
    if (cfg.relatorio_ativo && !cfg.grupo_id) return toast.error("Escolha o grupo antes de ligar o relatório.");
    setOcupado("salvar");
    const { id, atualizado_em, ...campos } = cfg;
    const { error } = await (supabase.from("crm_potenciais_config" as any) as any).update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1);
    setOcupado(null);
    if (error) return toast.error(error.message);
    toast.success("Configuração salva");
    onClose();
  };
  const verPrevia = async () => {
    setOcupado("previa");
    try { setPrevia((await chamar({ acao: "previa" })).mensagem); } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); }
  };
  const enviarAgora = async () => {
    if (!confirm(`Enviar agora o relatório de hoje para o grupo "${cfg.grupo_nome || cfg.grupo_id}"?`)) return;
    setOcupado("enviar");
    try {
      // grava o grupo/mínimo escolhidos antes (o envio usa a configuração salva)
      const { id, atualizado_em, ...campos } = cfg;
      const { error } = await (supabase.from("crm_potenciais_config" as any) as any).update(campos).eq("id", 1);
      if (error) throw error;
      const r = await chamar({ acao: "enviar" }); toast.success(`Relatório enviado (${r.total} potenciais)`);
    } catch (e: any) { toast.error(e.message); } finally { setOcupado(null); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Relatório diário de potenciais leads</DialogTitle></DialogHeader>
        {!cfg ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">Enviar todo dia para o grupo</div>
                <div className="text-xs text-muted-foreground">Uma vez por dia, a partir do horário escolhido (WhatsApp Comercial).</div>
              </div>
              <Switch checked={!!cfg.relatorio_ativo} onCheckedChange={(v) => set({ relatorio_ativo: v })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label className="text-xs">Horário</Label>
                <Input type="time" className="h-9 mt-1" value={cfg.hora_envio} onChange={(e) => set({ hora_envio: e.target.value })} /></div>
              <div><Label className="text-xs">Mínimo de mensagens do cliente</Label>
                <Input type="number" min={1} className="h-9 mt-1" value={cfg.min_mensagens} onChange={(e) => set({ min_mensagens: Math.max(1, Number(e.target.value) || 1) })} /></div>
            </div>
            <div>
              <Label className="text-xs">Grupo</Label>
              <div className="flex gap-2 mt-1">
                <Select value={cfg.grupo_id || ""} onValueChange={(v) => set({ grupo_id: v, grupo_nome: grupos.find((g) => g.id === v)?.name || v })}>
                  <SelectTrigger className="h-9"><SelectValue placeholder={cfg.grupo_nome || "Carregue os grupos"} /></SelectTrigger>
                  <SelectContent>
                    {cfg.grupo_id && !grupos.some((g) => g.id === cfg.grupo_id) && <SelectItem value={cfg.grupo_id}>{cfg.grupo_nome || cfg.grupo_id}</SelectItem>}
                    {grupos.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" className="h-9" onClick={carregarGrupos} disabled={carregandoGrupos}>
                  {carregandoGrupos ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={verPrevia} disabled={!!ocupado}>
                {ocupado === "previa" && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Ver prévia de hoje
              </Button>
              <Button variant="outline" size="sm" onClick={enviarAgora} disabled={!!ocupado || !cfg.grupo_id}>
                {ocupado === "enviar" ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Send className="h-3.5 w-3.5 mr-1" />}Enviar agora
              </Button>
            </div>
            {previa && <pre className="whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-xs font-sans max-h-72 overflow-y-auto">{previa}</pre>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <Button onClick={salvar} disabled={!cfg || ocupado === "salvar"}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
