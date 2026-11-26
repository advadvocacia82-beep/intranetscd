// Cálculo de parcelas (entrada + parcelas mensais) para o formulário de lançamentos.
//
// Regras:
// - datas trabalhadas como texto YYYY-MM-DD (sem Date/fuso), então nada "pula" de dia;
// - mês curto: dia 31 + 1 mês = último dia do mês (nunca estoura para o mês seguinte,
//   o que antes colocava duas parcelas no mesmo mês);
// - valores em centavos: a soma das parcelas fecha EXATAMENTE no total (a sobra de
//   centavos vai para as primeiras parcelas, nunca se perde 0,01).

export const hojeFortaleza = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date());

const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

function diasNoMes(ano: number, mes1a12: number): number {
  return new Date(Date.UTC(ano, mes1a12, 0)).getUTCDate();
}

/** Soma `n` meses a uma data YYYY-MM-DD preservando o dia (ou o último dia do mês). */
export function addMonthsISO(iso: string, n: number): string {
  const m = ISO.exec(String(iso ?? ""));
  if (!m) return iso;
  const ano = Number(m[1]);
  const mes0 = Number(m[2]) - 1;
  const dia = Number(m[3]);
  const total = ano * 12 + mes0 + n;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  const novoDia = Math.min(dia, diasNoMes(novoAno, novoMes));
  return `${String(novoAno).padStart(4, "0")}-${String(novoMes).padStart(2, "0")}-${String(novoDia).padStart(2, "0")}`;
}

/** Divide `totalCentavos` em `n` partes cuja soma é exatamente o total. */
export function dividirCentavos(totalCentavos: number, n: number): number[] {
  const qtd = Math.max(1, Math.floor(n));
  const base = Math.floor(totalCentavos / qtd);
  const sobra = totalCentavos - base * qtd;
  return Array.from({ length: qtd }, (_, i) => base + (i < sobra ? 1 : 0));
}

export interface ParcelaPlano {
  /** 0 = entrada; 1..n = parcelas */
  numero: number;
  ehEntrada: boolean;
  valor: number; // em reais, 2 casas
  vencimento: string; // YYYY-MM-DD
  competencia: string; // YYYY-MM-DD
  rotulo: string; // "Entrada" | "1/3"
}

export interface PlanoInput {
  total: number; // contrato inteiro (entrada + parcelas), em reais
  parcelas: number; // nº de parcelas (>= 1)
  primeiroVencimento: string; // vencimento da 1ª parcela
  competencia: string;
  entrada?: { valor: number; vencimento: string } | null;
}

export interface PlanoResultado {
  ok: boolean;
  erro?: string;
  itens: ParcelaPlano[];
}

const aCentavos = (v: number) => Math.round(v * 100);
const aReais = (c: number) => c / 100;

/** Monta a lista de lançamentos: [entrada] + n parcelas mensais. */
export const MAX_PARCELAS = 600;

export function montarPlano(inp: PlanoInput): PlanoResultado {
  if (!Number.isFinite(Number(inp.total)) || !Number.isFinite(Number(inp.parcelas))) {
    return { ok: false, erro: "Valor total ou número de parcelas inválido.", itens: [] };
  }
  if (Math.floor(inp.parcelas) > MAX_PARCELAS) {
    return { ok: false, erro: `Máximo de ${MAX_PARCELAS} parcelas.`, itens: [] };
  }
  const totalC = aCentavos(inp.total);
  const n = Math.max(1, Math.floor(inp.parcelas));
  if (!(totalC > 0)) return { ok: false, erro: "Valor total inválido.", itens: [] };
  if (!ISO.test(String(inp.primeiroVencimento ?? ""))) return { ok: false, erro: "Informe o primeiro vencimento.", itens: [] };

  let entradaC = 0;
  if (inp.entrada) {
    entradaC = aCentavos(inp.entrada.valor);
    if (!(entradaC > 0)) return { ok: false, erro: "Informe o valor da entrada.", itens: [] };
    if (entradaC >= totalC) {
      return { ok: false, erro: "A entrada precisa ser menor que o valor total.", itens: [] };
    }
    if (!ISO.test(inp.entrada.vencimento)) {
      return { ok: false, erro: "Informe o vencimento da entrada.", itens: [] };
    }
  }

  const restante = totalC - entradaC;
  if (restante < n) {
    return { ok: false, erro: "O valor restante é menor que 1 centavo por parcela.", itens: [] };
  }

  const itens: ParcelaPlano[] = [];
  if (inp.entrada) {
    itens.push({
      numero: 0,
      ehEntrada: true,
      valor: aReais(entradaC),
      vencimento: inp.entrada.vencimento.slice(0, 10),
      competencia: inp.competencia,
      rotulo: "Entrada",
    });
  }
  const partes = dividirCentavos(restante, n);
  partes.forEach((c, i) => {
    itens.push({
      numero: i + 1,
      ehEntrada: false,
      valor: aReais(c),
      vencimento: addMonthsISO(inp.primeiroVencimento, i),
      competencia: addMonthsISO(inp.competencia, i),
      rotulo: `${i + 1}/${n}`,
    });
  });
  return { ok: true, itens };
}
