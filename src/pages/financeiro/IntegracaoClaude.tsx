import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Copy, Download, KeyRound, Loader2, Plus, ShieldCheck, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import ModulePage from "@/components/layout/ModulePage";
import { McpConnectionGuide } from "@/components/integracoes/McpConnectionGuide";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
export const FIN_API_URL = `https://${projectRef ?? ""}.supabase.co/functions/v1/fin-api`;

type Chave = {
  id: string; nome: string; prefixo: string; criado_em: string; expira_em: string | null; ultimo_uso_em: string | null; revogado_em: string | null;
};

const dataHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function Copiar({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border bg-muted/40 p-2">
      <code className="flex-1 whitespace-pre-wrap break-all text-xs">{valor}</code>
      <Button size="icon" variant="ghost" aria-label={`Copiar ${rotulo}`}
        onClick={async () => { await navigator.clipboard.writeText(valor); toast.success("Copiado"); }}>
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  );
}

/**
 * Integração do Financeiro com o Claude: MCP (login pela intranet), API keys e CLI `scd-fin`.
 * Disponível para quem tem acesso ao Financeiro. Gerar/alterar/cancelar cobrança no Asaas nunca executa
 * direto: vira pedido aprovado pelo administrador em Integrações → MCP.
 */
export default function IntegracaoClaude() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [nova, setNova] = useState<{ nome: string; dias: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const [criada, setCriada] = useState<{ chave: string; expira_em: string } | null>(null);
  const [revogar, setRevogar] = useState<Chave | null>(null);

  const { data: chaves = [], isLoading, error } = useQuery<Chave[]>({
    queryKey: ["fin-api-keys", user?.id],
    enabled: !!user,
    refetchOnMount: "always",
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("fin_api_keys").select("id, nome, prefixo, criado_em, expira_em, ultimo_uso_em, revogado_em")
        .order("criado_em", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Chave[];
    },
  });

  const criar = async () => {
    if (!nova?.nome.trim()) return toast.error("Dê um nome para a chave (ex.: Notebook da Sueli).");
    setCriando(true);
    try {
      const { data, error } = await supabase.functions.invoke("fin-api", { body: { acao: "chave.criar", nome: nova.nome, dias: Number(nova.dias) } });
      if (error) {
        const corpo = await (error as any)?.context?.json?.().catch(() => null);
        throw new Error(corpo?.erro || error.message);
      }
      if ((data as any)?.erro) throw new Error((data as any).erro);
      setCriada({ chave: (data as any).chave, expira_em: (data as any).expira_em });
      setNova(null);
      qc.invalidateQueries({ queryKey: ["fin-api-keys"] });
    } catch (e) {
      toast.error(`Não foi possível criar a chave: ${(e as Error).message}`);
    } finally {
      setCriando(false);
    }
  };

  const confirmarRevogar = async () => {
    if (!revogar) return;
    const alvo = revogar;
    setRevogar(null);
    const { data, error } = await (supabase as any).from("fin_api_keys").update({ revogado_em: new Date().toISOString() }).eq("id", alvo.id).select("id");
    if (error || !data?.length) return toast.error(`Não foi possível revogar: ${error?.message ?? "sem permissão"}`);
    toast.success("Chave revogada. Ela para de funcionar na hora.");
    qc.invalidateQueries({ queryKey: ["fin-api-keys"] });
  };

  const situacao = (c: Chave) =>
    c.revogado_em ? { t: "Revogada", cls: "bg-muted text-muted-foreground" }
      : c.expira_em && Date.parse(c.expira_em) <= Date.now() ? { t: "Expirada", cls: "bg-amber-100 text-amber-800" }
        : { t: "Ativa", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" };

  const instrucaoClaude = `Para o Financeiro do ScD Connect use a CLI: node scd-fin.mjs <comando> --json
(rode "node scd-fin.mjs ajuda" para ver os comandos). Operações de cobrança no Asaas viram pedido
e só executam após aprovação na intranet: nunca tente aprovar nem repetir sem a mesma --chave.`;

  return (
    <ModulePage
      title="Integração com Claude"
      description="Use o Financeiro pelo Claude: MCP, API key e linha de comando (scd-fin)."
      icon={Bot}
    >
      <Card className="rounded-2xl border-primary/30">
        <CardContent className="flex gap-3 p-4 text-sm">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div className="space-y-1">
            <p className="font-medium">Como fica a segurança</p>
            <p className="text-muted-foreground">
              O Claude age com as <b>suas</b> permissões do Financeiro: quem é só consulta (viewer) só consulta; quem é operator/manager também lança
              receitas e despesas. <b>Gerar, alterar ou cancelar cobrança no Asaas nunca executa direto</b>: vira um pedido que o administrador aprova
              em Integrações → MCP. Notas fiscais não podem ser emitidas por aqui. Tudo fica registrado na auditoria.
            </p>
          </div>
        </CardContent>
      </Card>

      <McpConnectionGuide />

      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-primary" />Chaves de API</CardTitle>
          <Button size="sm" onClick={() => setNova({ nome: "", dias: "90" })}><Plus className="mr-1 h-4 w-4" />Nova chave</Button>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">A chave dá acesso ao Financeiro com as suas permissões. Guarde como senha: não envie por WhatsApp nem coloque em arquivos compartilhados. Se perder, revogue e crie outra.</p>
          {isLoading ? (
            <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</p>
          ) : error ? (
            <p className="text-destructive">Não foi possível carregar as chaves: {(error as Error).message}</p>
          ) : chaves.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-muted-foreground">Nenhuma chave criada.</p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {chaves.map((c) => {
                const s = situacao(c);
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{c.nome} <code className="ml-1 text-xs text-muted-foreground">{c.prefixo}…</code></p>
                      <p className="text-xs text-muted-foreground">Criada {dataHora(c.criado_em)} · expira {dataHora(c.expira_em)} · último uso {dataHora(c.ultimo_uso_em)}</p>
                    </div>
                    <Badge className={`${s.cls} border-0`}>{s.t}</Badge>
                    {!c.revogado_em && (
                      <Button size="sm" variant="outline" className="text-destructive" onClick={() => setRevogar(c)}><Trash2 className="mr-1 h-3.5 w-3.5" />Revogar</Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Terminal className="h-5 w-5 text-primary" />CLI scd-fin (terminal e Claude Code)</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ol className="list-decimal space-y-2 pl-5">
            <li>Instale o Node.js 18 ou mais novo, se ainda não tiver.</li>
            <li>
              Baixe a CLI:{" "}
              <Button size="sm" variant="outline" asChild><a href="/scd-fin.mjs" download="scd-fin.mjs"><Download className="mr-1 h-3.5 w-3.5" />scd-fin.mjs</a></Button>
            </li>
            <li>Crie uma chave acima e configure no terminal (troque pela sua chave):</li>
          </ol>
          <Copiar rotulo="configuração" valor={`export SCD_API_URL="${FIN_API_URL}"\nexport SCD_API_KEY="scdfin_..."`} />
          <p className="text-muted-foreground">No Windows (PowerShell): <code>$env:SCD_API_URL="{FIN_API_URL}"</code> e <code>$env:SCD_API_KEY="scdfin_..."</code>.</p>
          <p>Exemplos:</p>
          <Copiar rotulo="exemplos" valor={`node scd-fin.mjs resumo
node scd-fin.mjs cobrancas --situacao vencidas
node scd-fin.mjs inadimplencia
node scd-fin.mjs lancar despesa --descricao "Aluguel" --valor 2500,00 --vencimento 2026-12-15
node scd-fin.mjs pedir-boleto <id-do-lancamento> --pix
node scd-fin.mjs pessoal-lancar --descricao "Mercado" --valor 320,50`} />
          <p>Para o Claude Code usar sozinho, coloque esta instrução no CLAUDE.md da pasta onde você trabalha:</p>
          <Copiar rotulo="instrução para o Claude" valor={instrucaoClaude} />
          <p className="text-muted-foreground">Quem não usa terminal pode chamar a API direto: <code>POST {FIN_API_URL}</code> com <code>Authorization: Bearer scdfin_...</code> e corpo <code>{`{"acao":"resumo"}`}</code>.</p>
        </CardContent>
      </Card>

      <Dialog open={!!nova} onOpenChange={(v) => !v && !criando && setNova(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova chave de API</DialogTitle></DialogHeader>
          {nova && (
            <div className="space-y-3">
              <div className="space-y-1.5"><Label>Nome (onde será usada)</Label><Input autoFocus value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} placeholder="Ex.: Notebook da Sueli" /></div>
              <div className="space-y-1.5"><Label>Validade</Label>
                <Select value={nova.dias} onValueChange={(v) => setNova({ ...nova, dias: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="30">30 dias</SelectItem>
                    <SelectItem value="90">90 dias</SelectItem>
                    <SelectItem value="180">180 dias</SelectItem>
                    <SelectItem value="365">1 ano</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setNova(null)} disabled={criando}>Cancelar</Button>
            <Button onClick={criar} disabled={criando}>{criando && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Criar chave</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!criada} onOpenChange={(v) => !v && setCriada(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Copie sua chave agora</DialogTitle></DialogHeader>
          {criada && (
            <div className="space-y-3 text-sm">
              <p className="text-amber-700">Ela <b>não será mostrada de novo</b>. Válida até {dataHora(criada.expira_em)}.</p>
              <Copiar rotulo="chave" valor={criada.chave} />
            </div>
          )}
          <DialogFooter><Button onClick={() => setCriada(null)}>Já copiei</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!revogar} onOpenChange={(v) => !v && setRevogar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revogar a chave "{revogar?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>Ela para de funcionar imediatamente em qualquer computador. Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmarRevogar}>Revogar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ModulePage>
  );
}
