import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { usePrecatorioClienteBusca, mascararDoc } from "@/hooks/usePrecatorioClienteBusca";
import { criarAtaDeTranscricao, hashTexto, ataJaExiste } from "@/lib/atasCriar";
import { getEdgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { toast } from "sonner";
import {
  Link2, Loader2, RefreshCw, Sparkles, Eye, FileText, CalendarDays, Users, Upload, Unplug, Search, UserRound, AlertTriangle,
} from "lucide-react";
import type { AtaVinculada } from "./CentralReunioes";

interface Reuniao {
  id: string;
  tactiq_id: string;
  titulo: string;
  data_reuniao: string | null;
  participantes: string[] | null;
  resumo: string | null;
  transcricao_original: string | null;
  tem_transcricao: boolean;
  cliente_advbox_id: number | null;
  cliente_nome: string | null;
  processo: string | null;
  duracao_segundos: number | null;
}

async function oauth(action: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await supabase.functions.invoke("tactiq-oauth", { body: { action, ...extra } });
  if (error) throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao falar com o Tactiq"));
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

export default function TactiqReunioes({
  atas,
  onVerAta,
}: {
  atas: (AtaVinculada & { tactiq_meeting_id?: string | null })[];
  onVerAta: (ata: AtaVinculada) => void;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [sincronizando, setSincronizando] = useState(false);
  const [gerando, setGerando] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [vendoTexto, setVendoTexto] = useState<Reuniao | null>(null);
  const [vinculando, setVinculando] = useState<Reuniao | null>(null);
  const [termoCliente, setTermoCliente] = useState("");
  const [importando, setImportando] = useState(false);
  const { clientes, isFetching: buscandoCli } = usePrecatorioClienteBusca(termoCliente, !!vinculando);

  const { data: status, isLoading: carregandoStatus, refetch: refetchStatus } = useQuery({
    queryKey: ["tactiq", "status"],
    queryFn: () => oauth("status"),
    staleTime: 60_000,
  });

  const { data: reunioes, isLoading } = useQuery({
    queryKey: ["tactiq", "meetings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tactiq_meetings")
        .select("id,tactiq_id,titulo,data_reuniao,participantes,resumo,transcricao_original,tem_transcricao,cliente_advbox_id,cliente_nome,processo,duracao_segundos")
        .order("data_reuniao", { ascending: false, nullsFirst: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as unknown as Reuniao[];
    },
  });

  const porTactiq = useMemo(() => {
    const m = new Map<string, AtaVinculada>();
    for (const a of atas) if (a.tactiq_meeting_id) m.set(a.tactiq_meeting_id, a);
    return m;
  }, [atas]);

  const filtradas = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (reunioes ?? []).filter((r) => {
      const d = (r.data_reuniao ?? "").slice(0, 10);
      if (de && d < de) return false;
      if (ate && d > ate) return false;
      if (!t) return true;
      return (
        r.titulo.toLowerCase().includes(t) ||
        (r.cliente_nome ?? "").toLowerCase().includes(t) ||
        (r.processo ?? "").toLowerCase().includes(t) ||
        (r.participantes ?? []).some((p) => p.toLowerCase().includes(t)) ||
        (r.transcricao_original ?? "").toLowerCase().includes(t)
      );
    });
  }, [reunioes, busca, de, ate]);

  const conectar = async () => {
    try {
      // O Tactiq não abre dentro de molduras (prévia), então usamos uma janela própria.
      const janela = window.open("about:blank", "tactiq-login", "width=520,height=720");
      const { url } = await oauth("start", { redirect_uri: `${window.location.origin}/integracoes/tactiq/callback` });
      if (janela) janela.location.href = url; else window.open(url, "_blank");
      const ouvir = (ev: MessageEvent) => {
        if (ev.origin !== window.location.origin || ev.data?.tipo !== "tactiq-conectado") return;
        window.removeEventListener("message", ouvir);
        toast.success("Tactiq conectado. Importando o histórico...");
        refetchStatus();
        setTimeout(() => qc.invalidateQueries({ queryKey: ["tactiq"] }), 20000);
      };
      window.addEventListener("message", ouvir);
    } catch (e: any) { toast.error(e.message); }
  };

  const desconectar = async () => {
    if (!confirm("Desconectar o Tactiq do escritório? As reuniões já importadas continuam salvas.")) return;
    try { await oauth("disconnect"); toast.success("Tactiq desconectado"); refetchStatus(); }
    catch (e: any) { toast.error(e.message); }
  };

  const sincronizar = async () => {
    setSincronizando(true);
    try {
      const { data, error } = await supabase.functions.invoke("tactiq-sync", { body: {} });
      if (error) throw new Error(await getEdgeFunctionErrorMessage(error, "Falha ao sincronizar"));
      const d = data as any;
      if (!d?.ok) throw new Error(d?.error || "Falha ao sincronizar");
      toast.success(`${d.novas} novas, ${d.atualizadas} atualizadas. ${d.mensagem}`);
      qc.invalidateQueries({ queryKey: ["tactiq"] });
    } catch (e: any) { toast.error(e.message); }
    finally { setSincronizando(false); }
  };

  const gerarAta = async (r: Reuniao) => {
    if (!r.transcricao_original) return;
    setGerando(r.id);
    try {
      await criarAtaDeTranscricao({
        texto: r.transcricao_original,
        titulo: r.titulo,
        dataReuniao: r.data_reuniao?.slice(0, 10),
        origem: "tactiq",
        tactiqMeetingId: r.tactiq_id,
        clienteAdvboxId: r.cliente_advbox_id,
        clienteNome: r.cliente_nome,
        processo: r.processo,
        duracaoSegundos: r.duracao_segundos,
        userId: user?.id,
      });
      await qc.invalidateQueries({ queryKey: ["atas_reuniao"] });
      toast.success("Ata gerada e vinculada à reunião do Tactiq");
    } catch (e: any) {
      toast.error(await getEdgeFunctionErrorMessage(e, "Falha ao gerar a ata"));
    } finally { setGerando(null); }
  };

  const salvarVinculo = async (cli: { advbox_id: number; name: string; processo: string | null } | null) => {
    if (!vinculando) return;
    const { error } = await supabase.from("tactiq_meetings").update({
      cliente_advbox_id: cli?.advbox_id ?? null,
      cliente_nome: cli?.name ?? null,
      processo: cli?.processo ?? null,
    } as any).eq("id", vinculando.id);
    if (error) return toast.error(error.message);
    toast.success(cli ? "Reunião vinculada ao cliente" : "Vínculo removido");
    setVinculando(null); setTermoCliente("");
    qc.invalidateQueries({ queryKey: ["tactiq", "meetings"] });
  };

  // Plano B: arquivo exportado do Tactiq (TXT / DOCX / VTT)
  const importarArquivo = async (file: File) => {
    setImportando(true);
    try {
      let texto = "";
      if (/\.docx$/i.test(file.name)) {
        const mammoth = (await import("mammoth")).default;
        texto = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
      } else texto = await file.text();
      const chave = `arquivo:${await hashTexto(texto)}`;
      if (await ataJaExiste({ tactiqMeetingId: chave })) throw new Error("Este arquivo já foi importado.");
      await criarAtaDeTranscricao({
        texto, titulo: file.name.replace(/\.[^.]+$/, ""), origem: "tactiq", tactiqMeetingId: chave, userId: user?.id,
      });
      await qc.invalidateQueries({ queryKey: ["atas_reuniao"] });
      toast.success("Arquivo do Tactiq importado e ata gerada");
    } catch (e: any) {
      toast.error(await getEdgeFunctionErrorMessage(e, "Falha ao importar o arquivo"));
    } finally { setImportando(false); }
  };

  const ultima = status?.ultima_sincronizacao;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Reuniões do Tactiq</h2>
          <p className="text-xs text-muted-foreground">
            Conexão única do escritório · sincroniza sozinho a cada hora
            {ultima?.finished_at && ` · última: ${new Date(ultima.finished_at).toLocaleString("pt-BR")}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label>
            <input type="file" accept=".txt,.docx,.vtt,.srt" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importarArquivo(f); }} />
            <Button size="sm" variant="outline" asChild disabled={importando}>
              <span className="cursor-pointer">
                {importando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                Importar arquivo do Tactiq
              </span>
            </Button>
          </label>
          {status?.connected && (
            <>
              <Button size="sm" onClick={sincronizar} disabled={sincronizando}>
                {sincronizando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-2" />}
                Sincronizar agora
              </Button>
              {status.is_admin && (
                <Button size="sm" variant="ghost" onClick={desconectar}><Unplug className="h-4 w-4 mr-2" /> Desconectar</Button>
              )}
            </>
          )}
        </div>
      </div>

      {carregandoStatus ? <Skeleton className="h-24 rounded-2xl" /> : !status?.connected ? (
        <Card className="rounded-2xl">
          <CardContent className="p-8 text-center space-y-3">
            <Link2 className="h-9 w-9 mx-auto text-muted-foreground" />
            <p className="font-medium">Tactiq não conectado</p>
            <p className="text-sm text-muted-foreground">
              Ao conectar, todas as reuniões do Tactiq passam a aparecer aqui para a equipe.
            </p>
            {status?.is_admin ? (
              <Button onClick={conectar}><Link2 className="h-4 w-4 mr-2" /> Conectar Tactiq</Button>
            ) : (
              <p className="text-xs text-muted-foreground">Somente o administrador pode conectar.</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {(status?.plano_transcricao === false || status?.ultimo_erro || (ultima?.status === "concluido" && ultima?.mensagem && /plano|Faltam/.test(ultima.mensagem))) && (
        <Card className="rounded-2xl border-amber-500/40">
          <CardContent className="p-4 text-sm flex gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>{status?.ultimo_erro || ultima?.mensagem}</span>
          </CardContent>
        </Card>
      )}

      {(reunioes?.length ?? 0) > 0 && (
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" placeholder="Buscar por título, cliente, processo, participante ou texto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </div>
          <Input type="date" className="w-auto" value={de} onChange={(e) => setDe(e.target.value)} aria-label="De" />
          <Input type="date" className="w-auto" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até" />
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2">{[0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      ) : (reunioes?.length ?? 0) === 0 ? (
        status?.connected ? (
          <Card className="rounded-2xl"><CardContent className="p-8 text-center text-sm text-muted-foreground">
            Nenhuma reunião importada ainda. Clique em “Sincronizar agora” para trazer o histórico.
          </CardContent></Card>
        ) : null
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{filtradas.length} de {reunioes!.length} reuniões</p>
          {filtradas.map((r) => {
            const ata = porTactiq.get(r.tactiq_id);
            return (
              <Card key={r.id} className="rounded-2xl">
                <CardContent className="p-4 flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{r.titulo}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />
                        {r.data_reuniao ? new Date(r.data_reuniao).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" }) : "sem data"}
                      </span>
                      <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {(r.participantes ?? []).length}</span>
                      {r.cliente_nome && <span className="inline-flex items-center gap-1"><UserRound className="h-3.5 w-3.5" /> {r.cliente_nome}{r.processo ? ` · ${r.processo}` : ""}</span>}
                    </div>
                  </div>
                  {ata ? <Badge>Ata gerada</Badge> : r.tem_transcricao ? <Badge variant="outline">Ata não gerada</Badge> : <Badge variant="secondary">Aguardando transcrição</Badge>}
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => { setVinculando(r); setTermoCliente(r.cliente_nome ?? ""); }}>
                      <UserRound className="h-3.5 w-3.5 mr-1" /> Cliente
                    </Button>
                    {r.tem_transcricao && (
                      <Button size="sm" variant="ghost" onClick={() => setVendoTexto(r)}><FileText className="h-3.5 w-3.5 mr-1" /> Transcrição</Button>
                    )}
                    {ata ? (
                      <Button size="sm" variant="outline" onClick={() => onVerAta(ata)}><Eye className="h-3.5 w-3.5 mr-1" /> Ver ata</Button>
                    ) : r.tem_transcricao ? (
                      <Button size="sm" disabled={!!gerando} onClick={() => gerarAta(r)}>
                        {gerando === r.id ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1" />} Gerar ata
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!vendoTexto} onOpenChange={(o) => !o && setVendoTexto(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Transcrição original — {vendoTexto?.titulo}</DialogTitle></DialogHeader>
          {vendoTexto?.resumo && <p className="text-sm rounded-xl border p-3 bg-muted/40 whitespace-pre-wrap">{vendoTexto.resumo}</p>}
          <pre className="whitespace-pre-wrap text-xs font-mono rounded-xl border p-4 bg-muted/40">{vendoTexto?.transcricao_original}</pre>
        </DialogContent>
      </Dialog>

      <Dialog open={!!vinculando} onOpenChange={(o) => { if (!o) { setVinculando(null); setTermoCliente(""); } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Vincular a cliente e processo</DialogTitle></DialogHeader>
          <Input autoFocus placeholder="Digite nome, CPF ou número do processo" value={termoCliente} onChange={(e) => setTermoCliente(e.target.value)} />
          <div className="max-h-72 overflow-y-auto space-y-1">
            {buscandoCli && <p className="text-xs text-muted-foreground">Buscando...</p>}
            {clientes.map((c) => (
              <button key={`${c.advbox_id}-${c.processo}`} className="w-full text-left rounded-xl border p-2 hover:bg-muted text-sm"
                onClick={() => salvarVinculo({ advbox_id: c.advbox_id, name: c.name, processo: c.processo })}>
                <span className="font-medium">{c.name}</span>
                <span className="block text-xs text-muted-foreground">{mascararDoc(c.cpf || c.cnpj || c.document) ?? ""} {c.processo ? `· ${c.processo}` : ""}</span>
              </button>
            ))}
          </div>
          {vinculando?.cliente_nome && <Button variant="ghost" size="sm" onClick={() => salvarVinculo(null)}>Remover vínculo</Button>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
