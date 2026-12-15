/** Peças compartilhadas da tela de Notas Fiscais (formatação, chamadas ao servidor, selos e impostos). */
import { useQuery } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { corDoStatus, rotuloEnvio, rotuloStatus, type CorStatus } from "../../../../supabase/functions/_shared/nfse-regras";

export const sbAny = supabase as any;
export const fmtBRL = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const fmtData = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const fmtDH = (d?: string | null) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" }) : "—");
export const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
/** Data da nota: a efetiva; sem ela, a de criação NO FUSO DE FORTALEZA (fatiar o timestamp em UTC mudava o dia depois das 21h). */
export const dataDaNota = (n: any): string =>
  n?.data_efetiva ? String(n.data_efetiva).slice(0, 10)
    : n?.created_at ? new Date(n.created_at).toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" }) : "";
export function num(v: string) { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; }

export async function chamar(fn: string, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try { const j = await error.context.json(); msg = j?.erro || j?.error || msg; } catch { /* mantém */ }
    }
    console.warn(`[NotasFiscais] ${fn}:`, msg);
    throw new Error(msg);
  }
  return data;
}

const CORES: Record<CorStatus, string> = {
  verde: "bg-success/15 text-success border-success/30",
  amarelo: "bg-warning/15 text-warning border-warning/30",
  cinza: "bg-muted text-muted-foreground border-border",
  vermelho: "bg-destructive/10 text-destructive border-destructive/30",
};
export function Selo({ cor, children, className }: { cor: CorStatus; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold", CORES[cor], className)}>{children}</span>;
}
export const StatusBadge = ({ s }: { s: string }) => <Selo cor={corDoStatus(s)}>{rotuloStatus(s)}</Selo>;

export function EnvioInfo({ nota }: { nota: any }) {
  const s = nota?.envio_status;
  if (!s || s === "nao_enviar") return <span className="text-muted-foreground">—</span>;
  const cor: CorStatus = s === "enviada" ? "verde" : s === "falhou" || s === "sem_telefone" ? "vermelho" : "amarelo";
  return (
    <span className="inline-flex flex-col gap-0.5">
      <Selo cor={cor}>{rotuloEnvio(s)}</Selo>
      {s === "enviada" && nota.enviada_em && <span className="text-[11px] text-muted-foreground">{fmtDH(nota.enviada_em)}</span>}
    </span>
  );
}

// Códigos NBS correlacionados ao item 17.14 (Advocacia) na tabela oficial (Anexo VIII da NFS-e Nacional).
const NBS_ADVOCACIA = [
  { codigo: "1.1301.20.00", rotulo: "1.1301.20.00 — Representação e consultoria jurídica em outras áreas do direito" },
  { codigo: "1.1301.10.00", rotulo: "1.1301.10.00 — Representação e consultoria jurídica criminal" },
];
export type Impostos = { retainIss: boolean; iss: number; cofins: number; csll: number; inss: number; ir: number; pis: number; nbsCode?: string };
export const IMPOSTOS_ZERO: Impostos = { retainIss: false, iss: 0, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 };
export const ROTULO_IMPOSTO: Record<string, string> = { iss: "ISS", pis: "PIS", cofins: "COFINS", csll: "CSLL", ir: "IR", inss: "INSS" };

export function NbsSelect({ valor, onChange, disabled }: { valor?: string; onChange: (v?: string) => void; disabled?: boolean }) {
  // Lista oficial do Asaas: o código vai exatamente no formato que ele aceita.
  const { data: nbsAsaas, isLoading: carregandoNbs } = useQuery({
    queryKey: ["nf-nbs-asaas"], queryFn: () => chamar("asaas-fiscal-info", { action: "nbs" }), staleTime: 60 * 60_000, retry: false,
  });
  const opcoesNbs: { codigo: string; rotulo: string }[] = (nbsAsaas?.codigos ?? []).length
    ? nbsAsaas.codigos.map((c: any) => ({ codigo: c.codigo, rotulo: `${c.codigo} — ${c.descricao}` }))
    : NBS_ADVOCACIA;
  return (
    <div><Label className="text-xs">Código NBS do serviço desta nota *</Label>
      <select disabled={disabled} className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
        value={valor ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        <option value="">{carregandoNbs ? "Carregando códigos do Asaas…" : "Selecione o tipo de serviço…"}</option>
        {valor && !opcoesNbs.some((o) => o.codigo === valor) && <option value={valor}>{valor}</option>}
        {opcoesNbs.map((o) => <option key={o.codigo} value={o.codigo}>{o.rotulo}</option>)}
      </select>
      {!carregandoNbs && !(nbsAsaas?.codigos ?? []).length && (
        <p className="text-xs text-destructive mt-1">Não foi possível carregar a lista de códigos NBS do Asaas; os códigos abaixo podem ser recusados.</p>
      )}</div>
  );
}

export function AliquotasForm({ valor, onChange, disabled }: { valor: Impostos; onChange: (v: Impostos) => void; disabled?: boolean }) {
  const campos: (keyof Impostos)[] = ["iss", "pis", "cofins", "csll", "ir", "inss"];
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2"><Switch disabled={disabled} checked={valor.retainIss} onCheckedChange={(c) => onChange({ ...valor, retainIss: c })} /><Label>ISS retido pelo tomador</Label></div>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {campos.map((k) => (
          <div key={k}><Label className="text-xs uppercase">{k} %</Label>
            <Input disabled={disabled} inputMode="decimal" value={String(valor[k] ?? 0)} onChange={(e) => onChange({ ...valor, [k]: num(e.target.value) })} /></div>
        ))}
      </div>
    </div>
  );
}

/** Alíquotas + NBS juntos (usado no modelo padrão da configuração). */
export function ImpostosForm({ valor, onChange, disabled }: { valor: Impostos; onChange: (v: Impostos) => void; disabled?: boolean }) {
  return (
    <div className="space-y-3">
      <AliquotasForm valor={valor} onChange={onChange} disabled={disabled} />
      <div className="max-w-md"><NbsSelect disabled={disabled} valor={valor.nbsCode} onChange={(c) => onChange({ ...valor, nbsCode: c })} /></div>
    </div>
  );
}

export const invalidarNotas = (qc: any, notaId?: string) => {
  qc.invalidateQueries({ queryKey: ["notas-fiscais"] });
  qc.invalidateQueries({ queryKey: ["nf-clientes"] });
  if (notaId) qc.invalidateQueries({ queryKey: ["nf-eventos", notaId] });
};
