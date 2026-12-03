import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gavel, Plus, Search, Loader2, Eye } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useInssJudicialLista, useInssJudicialMutations, type ProcessoLista } from "@/hooks/useInssJudicial";
import { FASES_INSS_JUDICIAL, STATUS_INFO, fmtData, type StatusKey } from "@/lib/inssJudicial";
import { CamposForm } from "@/components/inss-judicial/CamposForm";

// ADVBox envia datas como "dd/mm/aaaa" ou ISO; o banco aceita apenas ISO (aaaa-mm-dd).
function normalizarDataISO(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}
import { ClienteBusca } from "@/components/inss-judicial/ClienteBusca";

type Filtro = { label: string; test: (p: ProcessoLista) => boolean };
const f = (...fases: string[]) => (p: ProcessoLista) => fases.includes(p.fase);

const CARDS: Filtro[] = [
  { label: "Processos ativos", test: (p) => p.status !== "finalizado" },
  { label: "Aguardando audiência", test: f("Aguardando audiência", "Audiência agendada") },
  { label: "Aguardando perícia", test: f("Aguardando perícia", "Perícia agendada", "Aguardando laudo pericial") },
  { label: "Aguardando sentença", test: f("Aguardando sentença") },
  { label: "Aguardando julgamento de recurso", test: f("Aguardando julgamento do recurso", "Recurso da parte autora", "Recurso do INSS") },
  { label: "Em cumprimento de sentença", test: f("Cumprimento de sentença", "Aguardando cálculos", "Cálculos apresentados", "INSS intimado para impugnação", "Aguardando homologação dos cálculos") },
  { label: "Aguardando RPV", test: f("RPV solicitada", "Aguardando pagamento da RPV") },
  { label: "RPV expedida", test: f("RPV expedida", "RPV cadastrada", "Precatório expedido") },
  { label: "RPV paga", test: f("RPV paga", "Aguardando alvará", "Alvará expedido") },
  { label: "Aguardando implantação", test: f("Benefício aguardando implantação") },
  { label: "Benefícios implantados", test: f("Benefício implantado") },
  { label: "Com prazo aberto", test: (p) => !!p.proximo_prazo && p.status !== "finalizado" },
  { label: "Sem movimentação +30 dias", test: (p) => p.sem_mov_30 },
];

const ALL = "__all__";

export default function InssJudicial() {
  const nav = useNavigate();
  const { data = [], isLoading } = useInssJudicialLista();
  const { salvarProcesso } = useInssJudicialMutations();
  const [busca, setBusca] = useState("");
  const [card, setCard] = useState<number | null>(null);
  const [fFase, setFFase] = useState(ALL);
  const [fStatus, setFStatus] = useState(ALL);
  const [fResp, setFResp] = useState(ALL);
  const [fTipo, setFTipo] = useState(ALL);
  const [fComarca, setFComarca] = useState(ALL);
  const [novo, setNovo] = useState<Record<string, any> | null>(null);

  const opcoes = (k: string) => [...new Set(data.map((p) => p[k]).filter(Boolean))].sort() as string[];

  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const dig = t.replace(/\D/g, "");
    return data.filter((p) => {
      if (card !== null && !CARDS[card].test(p)) return false;
      if (fFase !== ALL && p.fase !== fFase) return false;
      if (fStatus !== ALL && p.status !== fStatus) return false;
      if (fResp !== ALL && p.responsavel !== fResp) return false;
      if (fTipo !== ALL && p.tipo_beneficio !== fTipo) return false;
      if (fComarca !== ALL && p.comarca !== fComarca) return false;
      if (!t) return true;
      const txt = [p.cliente_nome, p.comarca, p.tipo_beneficio, p.responsavel, p.fase].join(" ").toLowerCase();
      const nums = [p.cpf, p.numero_processo, p.nb].join(" ").replace(/\D/g, "");
      return txt.includes(t) || (dig.length >= 3 && nums.includes(dig));
    });
  }, [data, busca, card, fFase, fStatus, fResp, fTipo, fComarca]);

  const criar = () => {
    if (!novo?.cliente_nome || !novo?.numero_processo) return;
    salvarProcesso.mutate(novo, { onSuccess: (r: any) => { setNovo(null); nav(`/juridico/inss-judicial/${r.id}`); } });
  };

  const filtroSel = (val: string, set: (v: string) => void, ph: string, opts: { v: string; l: string }[]) => (
    <Select value={val} onValueChange={set}>
      <SelectTrigger className="w-[170px]"><SelectValue placeholder={ph} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{ph}: todos</SelectItem>
        {opts.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}
      </SelectContent>
    </Select>
  );

  return (
    <ModulePage title="INSS Judicial" description="Processos judiciais previdenciários contra o INSS — do ajuizamento ao arquivamento" icon={Gavel}
      headerAction={<Button onClick={() => setNovo({ fase: "Análise inicial" })}><Plus className="w-4 h-4 mr-2" />Novo processo</Button>}>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-7 gap-3">
        {CARDS.map((c, i) => (
          <Card key={c.label} onClick={() => setCard(card === i ? null : i)}
            className={cn("cursor-pointer rounded-2xl transition-shadow hover:shadow-md", card === i && "ring-2 ring-primary")}>
            <CardContent className="p-4">
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground leading-tight min-h-[28px]">{c.label}</div>
              <div className="text-2xl font-semibold tabular-nums mt-1">{isLoading ? "…" : data.filter(c.test).length}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input className="pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente, CPF, nº do processo, NB, comarca..." />
        </div>
        {filtroSel(fFase, setFFase, "Fase", FASES_INSS_JUDICIAL.map((x) => ({ v: x, l: x })))}
        {filtroSel(fStatus, setFStatus, "Status", Object.entries(STATUS_INFO).map(([v, s]) => ({ v, l: s.label })))}
        {filtroSel(fTipo, setFTipo, "Benefício", opcoes("tipo_beneficio").map((x) => ({ v: x, l: x })))}
        {filtroSel(fComarca, setFComarca, "Comarca", opcoes("comarca").map((x) => ({ v: x, l: x })))}
        {filtroSel(fResp, setFResp, "Responsável", opcoes("responsavel").map((x) => ({ v: x, l: x })))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : lista.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground">
          <Gavel className="w-10 h-10 mx-auto mb-3 opacity-30" />
          {data.length === 0 ? "Nenhum processo judicial cadastrado. Clique em \"Novo processo\"." : "Nenhum processo encontrado com estes filtros."}
        </div>
      ) : (
        <div className="border border-border rounded-xl bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {["Cliente", "CPF", "Nº do processo", "Benefício", "NB", "Vara/Juizado", "Comarca", "Tribunal", "Ajuizamento", "DER", "DIB", "Último andamento", "Data", "Fase atual", "Próximo prazo", "Responsável", "Status", ""].map((h) => (
                  <TableHead key={h} className="whitespace-nowrap">{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lista.map((p) => (
                <TableRow key={p.id} className="cursor-pointer" onClick={() => nav(`/juridico/inss-judicial/${p.id}`)}>
                  <TableCell className="font-medium whitespace-nowrap">{p.cliente_nome}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs">{p.cpf || "—"}</TableCell>
                  <TableCell className="font-mono text-xs whitespace-nowrap">{p.numero_processo}</TableCell>
                  <TableCell className="text-sm">{p.tipo_beneficio || "—"}</TableCell>
                  <TableCell className="text-xs">{p.nb || "—"}</TableCell>
                  <TableCell className="text-sm">{p.vara || "—"}</TableCell>
                  <TableCell className="text-sm">{p.comarca || "—"}</TableCell>
                  <TableCell className="text-sm">{p.tribunal || "—"}</TableCell>
                  <TableCell className="text-xs">{fmtData(p.data_ajuizamento)}</TableCell>
                  <TableCell className="text-xs">{fmtData(p.der)}</TableCell>
                  <TableCell className="text-xs">{fmtData(p.dib)}</TableCell>
                  <TableCell className="text-xs max-w-[220px] truncate" title={p.ultimo_andamento ?? ""}>{p.ultimo_andamento || "—"}</TableCell>
                  <TableCell className="text-xs">{fmtData(p.data_ultimo_andamento)}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap"><Badge variant="outline">{p.fase}</Badge></TableCell>
                  <TableCell className="text-xs">{fmtData(p.proximo_prazo)}</TableCell>
                  <TableCell className="text-sm">{p.responsavel || "—"}</TableCell>
                  <TableCell><StatusBadge s={p.status} /></TableCell>
                  <TableCell><Button size="icon" variant="ghost" className="h-8 w-8"><Eye className="w-4 h-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!novo} onOpenChange={(o) => !o && setNovo(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Novo processo judicial</DialogTitle></DialogHeader>
          {novo && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Cliente *</p>
                <ClienteBusca
                  value={novo.cliente_nome ?? ""}
                  onChange={(nome) =>
                    // Mudou o nome depois de escolher um cliente: desfaz o vínculo e os dados dele (antes o processo
                    // ficava ligado ao cliente anterior, com o CPF e a data de nascimento de outra pessoa).
                    setNovo(
                      novo.cliente_advbox_id && nome !== novo.cliente_nome
                        ? { ...novo, cliente_nome: nome, cliente_advbox_id: null, cpf: null, telefone: null, whatsapp: null, data_nascimento: null }
                        : { ...novo, cliente_nome: nome },
                    )
                  }
                  onSelect={(c) => setNovo({
                    ...novo, cliente_advbox_id: c.advbox_id, cliente_nome: c.name ?? "", cpf: c.cpf || c.document || null, telefone: c.phone ?? null,
                    // Sem herdar a data do cliente escolhido antes.
                    whatsapp: c.phone ?? null, data_nascimento: normalizarDataISO(c.raw?.birthdate),
                  })}
                />
              </div>
              {novo.cliente_advbox_id ? (
                <p className="text-xs text-muted-foreground">Vinculado ao cliente cadastrado: <b>{novo.cliente_nome}</b> — os dados foram preenchidos automaticamente.</p>
              ) : (
                <p className="text-xs text-muted-foreground">Digite o nome do cliente: quem já está cadastrado aparece na lista, e o CPF é preenchido sozinho.</p>
              )}
              <CamposForm valor={novo} onChange={setNovo} campos={[
                { k: "cpf", label: "CPF" },
                { k: "numero_processo", label: "Número do processo *" }, { k: "tipo_beneficio", label: "Tipo de benefício" },
                { k: "nb", label: "NB" }, { k: "vara", label: "Vara/Juizado" }, { k: "comarca", label: "Comarca" },
                { k: "tribunal", label: "Tribunal" }, { k: "data_ajuizamento", label: "Data do ajuizamento", type: "date" },
                { k: "fase", label: "Fase atual", type: "select", options: FASES_INSS_JUDICIAL }, { k: "responsavel", label: "Responsável" },
              ]} />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setNovo(null)}>Cancelar</Button>
            <Button onClick={criar} disabled={!novo?.cliente_nome || !novo?.numero_processo || salvarProcesso.isPending}>Criar processo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}

export function StatusBadge({ s }: { s: StatusKey }) {
  const i = STATUS_INFO[s];
  return <span className={cn("px-2 py-1 rounded-full text-xs font-medium whitespace-nowrap", i.cls)}>{i.label}</span>;
}
