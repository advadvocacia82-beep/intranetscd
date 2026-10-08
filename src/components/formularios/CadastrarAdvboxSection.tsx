// "Cadastrar Cliente no ADVBOX": consulta o CPF, mostra prévia editável e só cria após confirmação.
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Building2, Loader2, UserPlus, Package, CheckCircle2, AlertTriangle, Link2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { montarDadosAdvbox, origemSugerida, type DadosAdvbox } from "@/lib/formularios/advboxCadastro";
import { toast } from "sonner";

interface Props {
  respostaId: string;
  dados: Record<string, unknown> | null;
  nome: string | null;
  cpf: string | null;
  telefone: string | null;
  onCadastradoKit: () => void;
}
interface Existente { id: number; name: string; email: string; phone: string; city: string; state: string }

const CAMPOS: { k: keyof DadosAdvbox; rotulo: string; full?: boolean }[] = [
  { k: "name", rotulo: "Nome completo *", full: true },
  { k: "identification", rotulo: "CPF *" },
  { k: "document", rotulo: "RG" },
  { k: "birthdate", rotulo: "Nascimento (AAAA-MM-DD)" },
  { k: "occupation", rotulo: "Profissão" },
  { k: "cellphone", rotulo: "Celular (DDD + número)" },
  { k: "phone", rotulo: "Telefone alternativo" },
  { k: "email", rotulo: "E-mail" },
  { k: "postalcode", rotulo: "CEP (99999-999)" },
  { k: "street", rotulo: "Endereço", full: true },
  { k: "region", rotulo: "Bairro" },
  { k: "city", rotulo: "Cidade" },
  { k: "state", rotulo: "UF" },
];

async function chamar(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("advbox-cadastrar-cliente", { body });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as any).context?.json())?.error ?? msg; } catch { /* mantém */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export default function CadastrarAdvboxSection({ respostaId, dados, nome, cpf, telefone, onCadastradoKit }: Props) {
  const qc = useQueryClient();
  const chave = ["form-advbox-cadastros", respostaId];
  const historico = useQuery({
    queryKey: chave,
    queryFn: async () => {
      const { data } = await supabase.from("form_advbox_cadastros").select("*").eq("resposta_id", respostaId)
        .order("created_at", { ascending: false }).limit(10);
      return data ?? [];
    },
  });
  const vinculo = historico.data?.find((h) => h.resultado === "sucesso" && h.advbox_customer_id);

  const [aberto, setAberto] = useState(false);
  const [comKit, setComKit] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [f, setF] = useState<DadosAdvbox>(() => montarDadosAdvbox(dados, { nome, cpf, telefone }));
  const [users, setUsers] = useState<{ id: number; nome: string }[]>([]);
  const [origens, setOrigens] = useState<{ id: number; nome: string }[]>([]);
  const [usuario, setUsuario] = useState("");
  const [origem, setOrigem] = useState("");
  const [existentes, setExistentes] = useState<Existente[]>([]);
  const [confirmo, setConfirmo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function abrir(kit: boolean) {
    setComKit(kit); setAberto(true); setConfirmo(false); setErro(null); setExistentes([]);
    const base = montarDadosAdvbox(dados, { nome, cpf, telefone });
    setF(base); setCarregando(true);
    try {
      const [op, cons] = await Promise.all([
        chamar({ acao: "opcoes" }),
        base.identification ? chamar({ acao: "consultar", cpf: base.identification }) : Promise.resolve({ existentes: [] }),
      ]);
      setUsers(op.users ?? []); setOrigens(op.origens ?? []);
      setUsuario(op.meu_advbox_id ? String(op.meu_advbox_id) : "");
      const sug = origemSugerida(String((dados as any)?.como_conheceu ?? ""), op.origens ?? []);
      setOrigem(sug ? String(sug) : "");
      setExistentes(cons.existentes ?? []);
    } catch (e) {
      setErro((e as Error).message);
    } finally { setCarregando(false); }
  }

  async function reconsultar() {
    setCarregando(true); setErro(null);
    try { setExistentes((await chamar({ acao: "consultar", cpf: f.identification })).existentes ?? []); }
    catch (e) { setErro((e as Error).message); }
    finally { setCarregando(false); }
  }

  async function confirmar() {
    setEnviando(true); setErro(null);
    try {
      const r = await chamar({
        acao: "cadastrar", resposta_id: respostaId, confirmado: true,
        dados: { ...f, users_id: Number(usuario), customers_origins_id: Number(origem) },
      });
      toast.success(r.ja_existia
        ? `Cliente já existia no ADVBox (#${r.customers_id}) — vinculado sem duplicar`
        : `Cliente cadastrado no ADVBox (#${r.customers_id})`);
      await (supabase as any).from("form_resposta_eventos").insert({
        resposta_id: respostaId, tipo: "advbox",
        detalhe: r.ja_existia ? `Vinculado ao cliente ADVBox #${r.customers_id}` : `Cadastrado no ADVBox #${r.customers_id}`,
      });
      qc.invalidateQueries({ queryKey: chave });
      setAberto(false);
      if (comKit) onCadastradoKit();
    } catch (e) {
      setErro((e as Error).message);
      qc.invalidateQueries({ queryKey: chave });
    } finally { setEnviando(false); }
  }

  const cpfOk = [11, 14].includes(f.identification.replace(/\D/g, "").length);
  const pode = confirmo && cpfOk && f.name.trim() && usuario && origem && !enviando && !carregando;
  const jaExiste = existentes.length > 0;

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Building2 size={15} /> Cadastro no ADVBOX
        {vinculo && (
          <Badge variant="outline" className="ml-1 gap-1 text-[10px]">
            <CheckCircle2 size={11} /> Vinculado #{vinculo.advbox_customer_id}
          </Badge>
        )}
      </h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button variant="outline" className="rounded-2xl" onClick={() => abrir(false)}>
          <UserPlus size={16} className="mr-2" /> Cadastrar Cliente no ADVBOX
        </Button>
        <Button variant="outline" className="rounded-2xl" onClick={() => abrir(true)}>
          <Package size={16} className="mr-2" /> Cadastrar e Gerar Kit
        </Button>
      </div>
      {!!historico.data?.length && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {historico.data.slice(0, 3).map((h) => (
            <li key={h.id}>
              {new Date(h.created_at).toLocaleString("pt-BR", { timeZone: "America/Fortaleza" })} · {h.user_email ?? "—"} ·{" "}
              <span className={h.resultado === "erro" ? "text-destructive" : ""}>{h.mensagem}</span>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={aberto} onOpenChange={(o) => !enviando && setAberto(o)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{comKit ? "Cadastrar no ADVBOX e gerar kit" : "Cadastrar cliente no ADVBOX"}</DialogTitle>
          </DialogHeader>

          {carregando ? (
            <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 size={16} className="animate-spin" /> Consultando o ADVBox…
            </p>
          ) : (
            <div className="space-y-4">
              {erro && (
                <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertDescription>{erro}</AlertDescription></Alert>
              )}
              {jaExiste ? (
                <Alert>
                  <Link2 className="h-4 w-4" />
                  <AlertDescription className="space-y-1">
                    <p className="font-medium">Este CPF já está cadastrado no ADVBox — nenhum cadastro novo será criado.</p>
                    {existentes.map((e) => (
                      <p key={e.id} className="text-xs">#{e.id} · {e.name} {e.city && `· ${e.city}/${e.state}`} {e.phone && `· ${e.phone}`}</p>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      A API oficial do ADVBox não permite alterar cadastros. Ao confirmar, a resposta será vinculada a esse cliente;
                      correções no cadastro existente devem ser feitas diretamente no ADVBox.
                    </p>
                  </AlertDescription>
                </Alert>
              ) : cpfOk ? (
                <p className="text-sm text-muted-foreground">CPF não encontrado no ADVBox. Confira os dados abaixo antes de cadastrar.</p>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                {CAMPOS.map((c) => (
                  <div key={c.k} className={c.full ? "sm:col-span-2" : ""}>
                    <Label className="text-xs">{c.rotulo}</Label>
                    <Input value={f[c.k]} onChange={(e) => setF({ ...f, [c.k]: e.target.value })}
                      onBlur={c.k === "identification" ? reconsultar : undefined} />
                  </div>
                ))}
                <div>
                  <Label className="text-xs">Responsável no ADVBox *</Label>
                  <Select value={usuario} onValueChange={setUsuario}>
                    <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                    <SelectContent>{users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Origem do contato *</Label>
                  <Select value={origem} onValueChange={setOrigem}>
                    <SelectTrigger><SelectValue placeholder="Escolha" /></SelectTrigger>
                    <SelectContent>{origens.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Observações</Label>
                  <Textarea rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
                </div>
              </div>

              <label className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-sm">
                <Checkbox checked={confirmo} onCheckedChange={(v) => setConfirmo(!!v)} className="mt-0.5" />
                <span>
                  Conferi os dados e autorizo {jaExiste ? "vincular esta resposta ao cliente existente" : "o cadastro deste cliente"} no
                  ADVBox, conforme o consentimento LGPD dado no formulário.
                </span>
              </label>
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setAberto(false)} disabled={enviando}>Cancelar</Button>
            <Button onClick={confirmar} disabled={!pode}>
              {enviando && <Loader2 size={15} className="mr-2 animate-spin" />}
              {jaExiste ? "Vincular" : "Cadastrar"}{comKit ? " e gerar kit" : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
