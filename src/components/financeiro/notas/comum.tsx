// Peças comuns da tela de Notas Fiscais (formatação, chamada às funções do servidor e etiquetas).
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { STATUS_NOTA, rotuloStatus, type Tom } from "@/lib/nfse";

export const sbAny = supabase as any;
export const fmtBRL = (v: unknown) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const fmtData = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
export const fmtDH = (d?: string | null) => (d ? new Date(d).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", dateStyle: "short", timeStyle: "short" }) : "—");
export const hojeISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
export function num(v: string | number) { const n = Number(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; }

export type Impostos = { retainIss: boolean; iss: number; cofins: number; csll: number; inss: number; ir: number; pis: number; nbsCode?: string };
export const IMPOSTOS_ZERO: Impostos = { retainIss: false, iss: 0, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 };

// Códigos NBS correlacionados ao item 17.14 (Advocacia) na tabela oficial (Anexo VIII da NFS-e Nacional).
export const NBS_ADVOCACIA = [
  { codigo: "1.1301.20.00", rotulo: "1.1301.20.00 — Representação e consultoria jurídica em outras áreas do direito" },
  { codigo: "1.1301.10.00", rotulo: "1.1301.10.00 — Representação e consultoria jurídica criminal" },
];

/** Chama uma função do servidor e devolve a mensagem de erro que ela mandou (não o texto genérico). */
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

const TOM: Record<Tom, string> = {
  verde: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  amarelo: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
  cinza: "bg-muted text-muted-foreground",
  vermelho: "bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300",
};

export function Etiqueta({ tom, children, className }: { tom: Tom; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", TOM[tom], className)}>{children}</span>;
}

/** Status da nota: sempre visível, nunca cortado. */
export function StatusBadge({ s }: { s: string }) {
  return <Etiqueta tom={STATUS_NOTA[s]?.tom ?? "cinza"}>{rotuloStatus(s)}</Etiqueta>;
}
