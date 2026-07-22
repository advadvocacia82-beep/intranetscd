// Utilitário de contagem de prazos processuais para o módulo Publicações (DJEN).
// Regime: dias úteis (CPC/CLT) ou dias corridos (CPP).

const FERIADOS_NACIONAIS_FIXOS = [
  "01-01", // Confraternização Universal
  "04-21", // Tiradentes
  "05-01", // Dia do Trabalho
  "09-07", // Independência
  "10-12", // N. Sra. Aparecida
  "11-02", // Finados
  "11-15", // Proclamação da República
  "11-20", // Consciência Negra
  "12-25", // Natal
];

// Municípios do MA relevantes
const FERIADOS_MUNICIPAIS_MA = {
  carutapera: ["07-28"],
  candido_mendes: ["06-24"],
  maracacume: ["09-08"],
};

function ehFeriado(d: Date, extras: string[] = []): boolean {
  const mmdd = `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  if (FERIADOS_NACIONAIS_FIXOS.includes(mmdd)) return true;
  if (extras.includes(d.toISOString().slice(0, 10))) return true;
  return false;
}

function ehDiaUtil(d: Date, extras: string[] = []): boolean {
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !ehFeriado(d, extras);
}

function proximoDiaUtil(d: Date, extras: string[] = []): Date {
  const r = new Date(d);
  while (!ehDiaUtil(r, extras)) r.setDate(r.getDate() + 1);
  return r;
}

export type Regime = "dias_uteis_cpc" | "dias_uteis_clt" | "dias_corridos_cpp";

export const REGIME_POR_AREA: Record<string, { regime: Regime; base: string }> = {
  civel:           { regime: "dias_uteis_cpc", base: "art. 219 CPC" },
  familia:         { regime: "dias_uteis_cpc", base: "art. 219 CPC" },
  consumidor:      { regime: "dias_uteis_cpc", base: "art. 219 CPC" },
  publico:         { regime: "dias_uteis_cpc", base: "art. 219 CPC" },
  previdenciario:  { regime: "dias_uteis_cpc", base: "art. 219 CPC" },
  trabalhista:     { regime: "dias_uteis_clt", base: "art. 775 CLT" },
  penal:           { regime: "dias_corridos_cpp", base: "art. 798 CPP" },
  juizado_civel:   { regime: "dias_uteis_cpc", base: "Lei 9.099/95 c/c CPC" },
};

export interface CalcularPrazoInput {
  dataDisponibilizacao: string; // YYYY-MM-DD
  diasPrazo: number;
  regime: Regime;
  dobro?: boolean;
  suspensao2012A2001?: boolean; // recesso 20/12 a 20/01
  suspensaoPortariaInicio?: string; // YYYY-MM-DD
  suspensaoPortariaFim?: string;
  feriadosMunicipais?: string[]; // YYYY-MM-DD
}

export interface CalcularPrazoResultado {
  dataDisponibilizacao: string;
  dataPublicacao: string;
  dataInicio: string;
  dataFinal: string;
  diasEfetivos: number;
  regime: Regime;
  feriadosConsiderados: string[];
}

export function calcularPrazo(input: CalcularPrazoInput): CalcularPrazoResultado {
  const extras = input.feriadosMunicipais || [];
  let dias = input.diasPrazo * (input.dobro ? 2 : 1);

  const disp = new Date(input.dataDisponibilizacao + "T12:00:00");
  const pub = proximoDiaUtil(new Date(disp.getTime() + 24 * 3600 * 1000), extras);
  const inicio = proximoDiaUtil(new Date(pub.getTime() + 24 * 3600 * 1000), extras);

  const feriadosConsiderados: string[] = [];
  let atual = new Date(inicio);
  let contados = 0;

  const noRecesso = (d: Date) => {
    if (!input.suspensao2012A2001 || input.regime === "dias_corridos_cpp") return false;
    const m = d.getMonth(); const day = d.getDate();
    return (m === 11 && day >= 20) || (m === 0 && day <= 20);
  };
  const naSuspensao = (d: Date) => {
    if (!input.suspensaoPortariaInicio || !input.suspensaoPortariaFim) return false;
    const iso = d.toISOString().slice(0, 10);
    return iso >= input.suspensaoPortariaInicio && iso <= input.suspensaoPortariaFim;
  };

  // Conta o próprio dia de início como dia 1
  atual = new Date(inicio);
  while (contados < dias) {
    if (input.regime === "dias_corridos_cpp") {
      contados += 1;
      if (contados < dias) atual.setDate(atual.getDate() + 1);
    } else {
      if (ehDiaUtil(atual, extras) && !noRecesso(atual) && !naSuspensao(atual)) {
        contados += 1;
        if (contados < dias) atual.setDate(atual.getDate() + 1);
      } else {
        if (ehFeriado(atual, extras)) feriadosConsiderados.push(atual.toISOString().slice(0, 10));
        atual.setDate(atual.getDate() + 1);
      }
    }
  }

  // Prorroga para próximo dia útil se cair em dia não útil
  if (input.regime !== "dias_corridos_cpp") {
    atual = proximoDiaUtil(atual, extras);
  } else {
    // No CPP, se vencer em fim de semana/feriado, também prorroga (STJ pacífico)
    while (!ehDiaUtil(atual, extras)) atual.setDate(atual.getDate() + 1);
  }

  return {
    dataDisponibilizacao: input.dataDisponibilizacao,
    dataPublicacao: pub.toISOString().slice(0, 10),
    dataInicio: inicio.toISOString().slice(0, 10),
    dataFinal: atual.toISOString().slice(0, 10),
    diasEfetivos: dias,
    regime: input.regime,
    feriadosConsiderados,
  };
}

export const AREAS_DIREITO = [
  { value: "civel", label: "Cível", color: "bg-blue-500/10 text-blue-600 border-blue-500/30" },
  { value: "trabalhista", label: "Trabalhista", color: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
  { value: "previdenciario", label: "Previdenciário", color: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" },
  { value: "penal", label: "Penal", color: "bg-red-500/10 text-red-600 border-red-500/30" },
  { value: "familia", label: "Família", color: "bg-pink-500/10 text-pink-600 border-pink-500/30" },
  { value: "consumidor", label: "Consumidor", color: "bg-purple-500/10 text-purple-600 border-purple-500/30" },
  { value: "publico", label: "Público", color: "bg-slate-500/10 text-slate-600 border-slate-500/30" },
  { value: "juizado_civel", label: "Juizado Cível", color: "bg-cyan-500/10 text-cyan-600 border-cyan-500/30" },
];

export function areaLabel(area?: string | null) {
  return AREAS_DIREITO.find((a) => a.value === area)?.label || "Não classificada";
}
export function areaColor(area?: string | null) {
  return AREAS_DIREITO.find((a) => a.value === area)?.color || "bg-muted text-muted-foreground border-border";
}
