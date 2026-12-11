import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Eye, Loader2, Plus, RefreshCw, Save, Send, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";
import { useUpdateColaborador, type ColaboradorAdvbox } from "@/hooks/useColaboradoresAdvbox";
import { diaFortaleza, somarDias } from "../../../supabase/functions/_shared/tarefas-painel-core";

const TIPOS = [
  { chave: "aviso_nova", rotulo: "Nova tarefa", ajuda: "Logo após a sincronização, dentro do horário comercial." },
  { chave: "aviso_hoje", rotulo: "Vence hoje", ajuda: "No horário da manhã." },
  { chave: "aviso_atrasada", rotulo: "Atrasadas", ajuda: "Junto com a de hoje, na mesma mensagem." },
  { chave: "aviso_amanha", rotulo: "Vence amanhã", ajuda: "No horário da tarde (na sexta, até o próximo dia útil)." },
  { chave: "aviso_semanal", rotulo: "Resumo semanal", ajuda: "Segunda-feira, na mensagem da manhã." },
  { chave: "aviso_gestor", rotulo: "Relatório do gestor", ajuda: "Sexta-feira, no horário do gestor." },
] as const;

const NOME_TIPO: Record<string, string> = {
  nova: "Nova tarefa", manha: "Manhã (hoje/atrasadas)", amanha: "Vence amanhã", gestor: "Gestor", teste: "Teste", reenvio: "Reenvio",
};

async function chamarAvisos(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("tarefas-avisos", { body });
  const msg = (data as any)?.error;
  if (error || msg) {
    let texto = msg as string | undefined;
    if (!texto && (error as any)?.context?.json) texto = (await (error as any).context.json().catch(() => null))?.error;
    throw new Error(texto || (error as any)?.message || "Falha");
  }
  return data as any;
}

export function AvisosTarefasConfig({ colaboradores }: { colaboradores: ColaboradorAdvbox[] }) {
  const qc = useQueryClient();
  const updateColab = useUpdateColaborador();
  const [cfg, setCfg] = useState<any | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [grupos, setGrupos] = useState<{ id: string; name: string }[]>([]);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [previa, setPrevia] = useState<any | null>(null);
  const [testeTipo, setTesteTipo] = useState("manha");
  const [testeColab, setTesteColab] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [telefones, setTelefones] = useState<Record<string, string>>({});
  const [novoFeriado, setNovoFeriado] = useState({ data: "", descricao: "" });
  const [filtro, setFiltro] = useState({ tipo: "all", status: "all", colab: "all", dias: "7" });

  const { data: cfgDb, refetch: recarregarCfg } = useQuery({
    queryKey: ["tarefas-avisos-config"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase.from("tarefas_avisos_config" as any) as any).select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  useEffect(() => { if (cfgDb) setCfg(cfgDb); }, [cfgDb]);

  const { data: feriados = [], refetch: recarregarFeriados } = useQuery({
    queryKey: ["tarefas-feriados"],
    refetchOnMount: "always",
    queryFn: async () => {
      const { data } = await (supabase.from("tarefas_feriados" as any) as any).select("*").gte("data", diaFortaleza()).order("data");
      return (data || []) as Array<{ data: string; descricao: string }>;
    },
  });

  const { data: historico = [], isFetching: carregandoHist, refetch: recarregarHist } = useQuery({
    queryKey: ["tarefas-avisos-historico", filtro],
    refetchOnMount: "always",
    queryFn: async () => {
      let q = (supabase.from("notificacoes_tarefas" as any) as any)
        .select("id, tipo, colaborador_id, destino, modo_teste, mensagem, status_envio, erro, criado_em, enviado_em, tarefa_ids")
        .gte("data_ref", somarDias(diaFortaleza(), -(Number(filtro.dias) - 1)))
        .order("criado_em", { ascending: false })
        .limit(300);
      if (filtro.tipo !== "all") q = q.eq("tipo", filtro.tipo);
      if (filtro.status !== "all") q = q.eq("status_envio", filtro.status);
      if (filtro.colab !== "all") q = q.eq("colaborador_id", filtro.colab);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const ativos = useMemo(
    () => colaboradores.filter((c) => c.ativo && c.advbox_ativo && c.intranet_ativo && c.advbox_user_id)
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR")),
    [colaboradores],
  );
  const nomeColab = (id: string | null) => colaboradores.find((c) => c.id === id)?.nome || "—";

  if (!cfg) {
    return <Card><CardContent className="p-4 text-sm text-muted-foreground">Carregando avisos… (se não carregar, a migration dos avisos ainda não foi aplicada)</CardContent></Card>;
  }

  const set = (patch: Record<string, unknown>) => setCfg((c: any) => ({ ...c, ...patch }));

  const salvar = async () => {
    if (cfg.modo_teste && !(cfg.telefone_teste || "").replace(/\D/g, "")) {
      toast.error("No modo teste, informe o telefone de teste.");
      return;
    }
    if (cfg.gestor_destino === "grupo" && !cfg.gestor_grupo_id) {
      toast.error("Escolha o grupo do relatório do gestor.");
      return;
    }
    setSalvando(true);
    try {
      const { id, atualizado_em, atualizado_por, novas_desde, ...campos } = cfg;
      const tipos = String(Array.isArray(campos.tipos_ignorados) ? campos.tipos_ignorados.join(",") : campos.tipos_ignorados || "")
        .split(",").map((s: string) => s.trim()).filter(Boolean);
      const { error } = await (supabase.from("tarefas_avisos_config" as any) as any)
        .update({ ...campos, tipos_ignorados: tipos }).eq("id", 1);
      if (error) throw error;
      toast.success("Configuração dos avisos salva");
      await recarregarCfg();
    } catch (e: any) {
      toast.error(e?.message || String(e));
    } finally {
      setSalvando(false);
    }
  };

  const carregarGrupos = async () => {
    setCarregandoGrupos(true);
    try {
      const { data, error } = await supabase.functions.invoke("zapi-list-groups", { body: { sector: "comercial" } });
      if (error) throw error;
      const lista = ((data as any)?.groups ?? []) as any[];
      setGrupos(lista.map((g: any) => ({ id: String(g.group_id), name: String(g.group_name || g.group_id) })));
      if ((data as any)?.connected === false) toast.warning("WhatsApp Comercial desconectado — conecte pelo QR Code.");
    } catch (e: any) {
      toast.error(`Não consegui listar os grupos: ${e?.message || e}`);
    } finally {
      setCarregandoGrupos(false);
    }
  };

  const verPrevia = async () => {
    setOcupado("previa");
    try {
      setPrevia(await chamarAvisos({ acao: "previa", tipo: testeTipo, colaborador_id: testeColab || null }));
    } catch (e: any) { toast.error(e?.message || String(e)); } finally { setOcupado(null); }
  };
  const enviarTeste = async () => {
    setOcupado("teste");
    try {
      const r = await chamarAvisos({ acao: "testar", tipo: testeTipo, colaborador_id: testeColab || null });
      if (r?.ok) toast.success("Teste enviado para o telefone de teste");
      else toast.warning(r?.motivo || r?.erro || "Nada enviado");
      recarregarHist();
    } catch (e: any) { toast.error(e?.message || String(e)); } finally { setOcupado(null); }
  };
  const executarAgora = async () => {
    setOcupado("executar");
    try {
      const r = await chamarAvisos({ acao: "executar" });
      toast.info(r?.pulado ? `Nada enviado: ${r.pulado}` : r?.erro ? r.erro : `Execução concluída: ${JSON.stringify(r?.resultado || {})}`);
      recarregarHist();
    } catch (e: any) { toast.error(e?.message || String(e)); } finally { setOcupado(null); }
  };
  const reenviar = async (id: string) => {
    setOcupado(id);
    try {
      const r = await chamarAvisos({ acao: "reenviar", id });
      if (r?.ok) toast.success(cfg.modo_teste ? "Reenviado para o telefone de teste" : "Reenviado");
      else toast.error(r?.erro || "Falha no reenvio");
      recarregarHist();
    } catch (e: any) { toast.error(e?.message || String(e)); } finally { setOcupado(null); }
  };

  const addFeriado = async () => {
    if (!novoFeriado.data) return;
    const { error } = await (supabase.from("tarefas_feriados" as any) as any)
      .upsert({ data: novoFeriado.data, descricao: novoFeriado.descricao || "Feriado" });
    if (error) return toast.error(error.message);
    setNovoFeriado({ data: "", descricao: "" });
    recarregarFeriados();
  };
  const removerFeriado = async (data: string) => {
    const { error } = await (supabase.from("tarefas_feriados" as any) as any).delete().eq("data", data);
    if (error) return toast.error(error.message);
    recarregarFeriados();
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BellRing className="h-4 w-4 text-primary" /> Avisos automáticos por WhatsApp
            {cfg.ativo ? <Badge>Ligado</Badge> : <Badge variant="outline">Desligado</Badge>}
            {cfg.ativo && cfg.modo_teste && <Badge variant="secondary">Modo teste</Badge>}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Enviados pelo WhatsApp do Escritório, em dias úteis (fuso de Fortaleza). No máximo uma mensagem por pessoa em cada
            horário, com até 10 tarefas listadas. Nenhum aviso é enviado duas vezes.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <Linha rotulo="Avisos ligados" ajuda="Desligado, nada é enviado.">
              <Switch checked={!!cfg.ativo} onCheckedChange={(v) => set({ ativo: v })} />
            </Linha>
            <Linha rotulo="Modo teste" ajuda="Tudo vai só para o telefone de teste.">
              <Switch checked={!!cfg.modo_teste} onCheckedChange={(v) => set({ modo_teste: v })} />
            </Linha>
            <div>
              <Label className="text-xs">Telefone de teste (administrador)</Label>
              <Input className="h-9 mt-1" placeholder="(85) 99999-9999" value={cfg.telefone_teste || ""} onChange={(e) => set({ telefone_teste: e.target.value })} />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {TIPOS.map((t) => (
              <Linha key={t.chave} rotulo={t.rotulo} ajuda={t.ajuda}>
                <Switch checked={!!cfg[t.chave]} onCheckedChange={(v) => set({ [t.chave]: v })} />
              </Linha>
            ))}
          </div>

          <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
            <Hora rotulo="Manhã (hoje/atrasadas)" valor={cfg.hora_manha} onChange={(v) => set({ hora_manha: v })} />
            <Hora rotulo="Tarde (amanhã)" valor={cfg.hora_tarde} onChange={(v) => set({ hora_tarde: v })} />
            <Hora rotulo="Gestor (sexta)" valor={cfg.hora_gestor} onChange={(v) => set({ hora_gestor: v })} />
            <Hora rotulo="Novas: a partir de" valor={cfg.novas_inicio} onChange={(v) => set({ novas_inicio: v })} />
            <Hora rotulo="Novas: até" valor={cfg.novas_fim} onChange={(v) => set({ novas_fim: v })} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label className="text-xs">Tipos de tarefa que NÃO geram aviso (separados por vírgula)</Label>
              <Input
                className="h-9 mt-1"
                value={Array.isArray(cfg.tipos_ignorados) ? cfg.tipos_ignorados.join(", ") : cfg.tipos_ignorados || ""}
                onChange={(e) => set({ tipos_ignorados: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Linha rotulo="Ignorar tarefas sem prazo">
                <Switch checked={!!cfg.ignorar_sem_prazo} onCheckedChange={(v) => set({ ignorar_sem_prazo: v })} />
              </Linha>
              <Linha rotulo="Resumo da IA na mensagem da manhã" ajuda="Até 3 linhas.">
                <Switch checked={!!cfg.ia_no_resumo} onCheckedChange={(v) => set({ ia_no_resumo: v })} />
              </Linha>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <Label className="text-xs">Relatório do gestor vai para</Label>
              <Select value={cfg.gestor_destino} onValueChange={(v) => set({ gestor_destino: v })}>
                <SelectTrigger className="h-9 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admins">Administradores (individual)</SelectItem>
                  <SelectItem value="grupo">Um grupo de WhatsApp (Comercial)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {cfg.gestor_destino === "grupo" && (
              <div className="md:col-span-2">
                <Label className="text-xs">Grupo</Label>
                <div className="flex gap-2 mt-1">
                  <Select
                    value={cfg.gestor_grupo_id || ""}
                    onValueChange={(v) => set({ gestor_grupo_id: v, gestor_grupo_nome: grupos.find((g) => g.id === v)?.name || v })}
                  >
                    <SelectTrigger className="h-9"><SelectValue placeholder={cfg.gestor_grupo_nome || "Carregue os grupos"} /></SelectTrigger>
                    <SelectContent>
                      {cfg.gestor_grupo_id && !grupos.some((g) => g.id === cfg.gestor_grupo_id) && (
                        <SelectItem value={cfg.gestor_grupo_id}>{cfg.gestor_grupo_nome || cfg.gestor_grupo_id}</SelectItem>
                      )}
                      {grupos.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" className="h-9" onClick={carregarGrupos} disabled={carregandoGrupos}>
                    {carregandoGrupos ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div>
            <Label className="text-xs">Link da intranet usado nas mensagens</Label>
            <Input className="h-9 mt-1" value={cfg.link_intranet || ""} onChange={(e) => set({ link_intranet: e.target.value })} />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}<span className="ml-1.5">Salvar</span>
            </Button>
            <Button variant="outline" onClick={executarAgora} disabled={!!ocupado || !cfg.ativo} title="Roda agora a verificação que o agendamento faz a cada 15 minutos">
              {ocupado === "executar" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}<span className="ml-1.5">Executar verificação agora</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Prévia e teste */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Prévia e teste</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-end gap-2">
          <div>
            <Label className="text-xs">Aviso</Label>
            <Select value={testeTipo} onValueChange={setTesteTipo}>
              <SelectTrigger className="h-9 w-[210px] mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="manha">Manhã (hoje/atrasadas)</SelectItem>
                <SelectItem value="amanha">Vence amanhã</SelectItem>
                <SelectItem value="nova">Nova tarefa</SelectItem>
                <SelectItem value="gestor">Relatório do gestor</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Colaborador</Label>
            <Select value={testeColab || "todos"} onValueChange={(v) => setTesteColab(v === "todos" ? "" : v)}>
              <SelectTrigger className="h-9 w-[230px] mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {ativos.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={verPrevia} disabled={!!ocupado}>
            {ocupado === "previa" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}<span className="ml-1.5">Ver prévia</span>
          </Button>
          <Button variant="outline" onClick={enviarTeste} disabled={!!ocupado || !testeColab && testeTipo !== "gestor"}>
            {ocupado === "teste" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}<span className="ml-1.5">Enviar teste para mim</span>
          </Button>
          <p className="text-[11px] text-muted-foreground w-full">
            A prévia não envia nada. O teste manda a mensagem só para o telefone de teste (salve-o antes).
          </p>
        </CardContent>
      </Card>

      {/* Telefones */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">WhatsApp dos colaboradores</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Colaborador</TableHead><TableHead>WhatsApp</TableHead><TableHead>Recebe avisos</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {ativos.map((c) => {
                const valor = telefones[c.id] ?? c.whatsapp ?? "";
                const mudou = valor !== (c.whatsapp ?? "");
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.nome}</TableCell>
                    <TableCell>
                      <Input className="h-8 w-[180px]" value={valor} placeholder="(85) 99999-9999"
                        onChange={(e) => setTelefones((t) => ({ ...t, [c.id]: e.target.value }))} />
                    </TableCell>
                    <TableCell>
                      <Switch checked={c.receber_alertas !== false}
                        onCheckedChange={(v) => updateColab.mutate({ id: c.id, receber_alertas: v })} />
                    </TableCell>
                    <TableCell>
                      {mudou && (
                        <Button size="sm" variant="outline" className="h-7"
                          onClick={() => updateColab.mutate({ id: c.id, whatsapp: valor }, {
                            onSuccess: () => setTelefones((t) => { const n = { ...t }; delete n[c.id]; return n; }),
                          })}>
                          Salvar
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

      {/* Feriados */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Feriados (sem avisos)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Input type="date" className="h-9 w-[160px]" value={novoFeriado.data} onChange={(e) => setNovoFeriado((f) => ({ ...f, data: e.target.value }))} />
            <Input className="h-9 w-[260px]" placeholder="Descrição" value={novoFeriado.descricao} onChange={(e) => setNovoFeriado((f) => ({ ...f, descricao: e.target.value }))} />
            <Button variant="outline" className="h-9" onClick={addFeriado} disabled={!novoFeriado.data}><Plus className="h-4 w-4" /><span className="ml-1">Adicionar</span></Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {feriados.map((f) => (
              <Badge key={f.data} variant="outline" className="gap-1.5 py-1">
                {f.data.split("-").reverse().join("/")} · {f.descricao}
                <button type="button" aria-label="Remover feriado" onClick={() => removerFeriado(f.data)}><Trash2 className="h-3 w-3" /></button>
              </Badge>
            ))}
            {!feriados.length && <span className="text-xs text-muted-foreground">Nenhum feriado futuro cadastrado.</span>}
          </div>
        </CardContent>
      </Card>

      {/* Histórico */}
      <Card>
        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Histórico dos avisos</CardTitle>
          <Button size="sm" variant="ghost" onClick={() => { recarregarHist(); qc.invalidateQueries({ queryKey: ["tarefas-avisos-historico"] }); }}>
            {carregandoHist ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Select value={filtro.tipo} onValueChange={(v) => setFiltro((f) => ({ ...f, tipo: v }))}>
              <SelectTrigger className="h-8 w-[190px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                {Object.entries(NOME_TIPO).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filtro.status} onValueChange={(v) => setFiltro((f) => ({ ...f, status: v }))}>
              <SelectTrigger className="h-8 w-[150px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos status</SelectItem>
                <SelectItem value="enviado">Enviado</SelectItem>
                <SelectItem value="erro">Erro</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filtro.colab} onValueChange={(v) => setFiltro((f) => ({ ...f, colab: v }))}>
              <SelectTrigger className="h-8 w-[220px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os colaboradores</SelectItem>
                {ativos.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filtro.dias} onValueChange={(v) => setFiltro((f) => ({ ...f, dias: v }))}>
              <SelectTrigger className="h-8 w-[160px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">Hoje</SelectItem>
                <SelectItem value="7">Últimos 7 dias</SelectItem>
                <SelectItem value="30">Últimos 30 dias</SelectItem>
                <SelectItem value="90">Últimos 90 dias</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead><TableHead>Tipo</TableHead><TableHead>Para</TableHead>
                  <TableHead>Status</TableHead><TableHead>Mensagem</TableHead><TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {historico.map((n) => (
                  <TableRow key={n.id}>
                    <TableCell className="text-xs whitespace-nowrap">
                      {new Date(n.criado_em).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" })}
                    </TableCell>
                    <TableCell className="text-xs">{NOME_TIPO[n.tipo] || n.tipo}{n.modo_teste && <Badge variant="secondary" className="ml-1 text-[10px]">teste</Badge>}</TableCell>
                    <TableCell className="text-xs">{n.colaborador_id ? nomeColab(n.colaborador_id) : "Grupo"}</TableCell>
                    <TableCell>
                      <Badge variant={n.status_envio === "enviado" ? "secondary" : n.status_envio === "erro" ? "destructive" : "outline"} title={n.erro || ""}>
                        {n.status_envio}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[360px]"><div className="text-xs truncate" title={n.mensagem}>{n.mensagem}</div></TableCell>
                    <TableCell>
                      <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={ocupado === n.id} onClick={() => reenviar(n.id)}>
                        {ocupado === n.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}<span className="ml-1">Reenviar</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {!historico.length && (
                  <TableRow><TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-6">Nenhum aviso no período.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!previa} onOpenChange={(o) => !o && setPrevia(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Prévia ({previa?.envios?.length ?? 0} mensagem(ns)){previa && !previa.dia_util && " · hoje não é dia útil"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {(previa?.envios || []).map((e: any, i: number) => (
              <div key={i} className="rounded-lg border p-3">
                <div className="text-xs text-muted-foreground mb-1">
                  {e.colaborador || "—"} · {e.destino || <span className="text-destructive">sem WhatsApp cadastrado</span>}
                </div>
                <pre className="whitespace-pre-wrap text-sm font-sans">{e.mensagem}</pre>
              </div>
            ))}
            {previa && !previa.envios?.length && <p className="text-sm text-muted-foreground">Nada a avisar agora.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Linha({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
      <div>
        <div className="text-sm font-medium">{rotulo}</div>
        {ajuda && <div className="text-[11px] text-muted-foreground">{ajuda}</div>}
      </div>
      {children}
    </div>
  );
}

function Hora({ rotulo, valor, onChange }: { rotulo: string; valor: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label className="text-xs">{rotulo}</Label>
      <Input type="time" className="h-9 mt-1" value={valor || ""} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
