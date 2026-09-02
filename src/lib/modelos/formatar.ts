import type { Caixa, Formato } from "./types";

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function digitos(v: string): string {
  return v.replace(/\D/g, "");
}

export function formatarDocumento(valor: string): string {
  const d = digitos(valor);
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  return valor.trim();
}

export function formatarTelefone(valor: string): string {
  let d = digitos(valor);
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return d.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (d.length === 10) return d.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return valor.trim();
}

export function formatarProcesso(valor: string): string {
  const d = digitos(valor);
  if (d.length === 20) {
    return d.replace(/(\d{7})(\d{2})(\d{4})(\d{1})(\d{2})(\d{4})/, "$1-$2.$3.$4.$5.$6");
  }
  return valor.trim();
}

/** Aceita Date, ISO (yyyy-mm-dd ou completo) e dd/MM/yyyy. */
export function paraData(valor: unknown): Date | null {
  if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;
  const s = String(valor ?? "").trim();
  if (!s) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (br) return new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1]));
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function formatarData(valor: unknown): string {
  const d = paraData(valor);
  if (!d) return "";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export function formatarDataExtenso(valor: unknown): string {
  const d = paraData(valor);
  if (!d) return "";
  return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

/** Parse tolerante de número em pt-BR e en-US. */
export function paraNumero(valor: unknown): number | null {
  if (typeof valor === "number") return isFinite(valor) ? valor : null;
  let s = String(valor ?? "").trim();
  if (!s) return null;
  s = s.replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const temVirgula = s.includes(",");
  const temPonto = s.includes(".");
  if (temVirgula && temPonto) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".")
      ? s.replace(/\./g, "").replace(",", ".")
      : s.replace(/,/g, "");
  } else if (temVirgula) {
    s = s.replace(/\./g, "").replace(",", ".");
  }
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}

export function formatarNumero(valor: unknown): string {
  const n = paraNumero(valor);
  if (n === null) return "";
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

export function formatarMoeda(valor: unknown): string {
  const n = paraNumero(valor);
  if (n === null) return "";
  return `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const UNIDADES = [
  "",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const DEZENAS = [
  "",
  "",
  "vinte",
  "trinta",
  "quarenta",
  "cinquenta",
  "sessenta",
  "setenta",
  "oitenta",
  "noventa",
];
const CENTENAS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

function grupoExtenso(n: number): string {
  if (n === 100) return "cem";
  const partes: string[] = [];
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c > 0) partes.push(CENTENAS[c]);
  if (resto > 0) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u > 0 ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

const ESCALAS: Array<[string, string]> = [
  ["mil", "mil"],
  ["milhão", "milhões"],
  ["bilhão", "bilhões"],
  ["trilhão", "trilhões"],
];

/** Inteiro por extenso em português (0 a 999 trilhões). */
export function inteiroExtenso(valor: number): string {
  const n = Math.trunc(Math.abs(valor));
  if (n === 0) return "zero";

  const grupos: number[] = [];
  let resto = n;
  while (resto > 0) {
    grupos.push(resto % 1000);
    resto = Math.floor(resto / 1000);
  }

  const partes: string[] = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const g = grupos[i];
    if (g === 0) continue;
    if (i === 0) {
      partes.push(grupoExtenso(g));
      continue;
    }
    const [sing, plur] = ESCALAS[i - 1];
    const escala = i === 1 ? "mil" : g === 1 ? sing : plur;
    // "mil" sozinho, mas "um mil, duzentos e trinta e quatro" quando há resto.
    const milSozinho = i === 1 && g === 1 && grupos[0] === 0;
    const prefixo = milSozinho ? "" : `${grupoExtenso(g)} `;
    partes.push(`${prefixo}${escala}`);
  }

  // Une com ", " e usa " e " antes do último quando ele é < 100 ou múltiplo de 100.
  if (partes.length === 1) return partes[0];
  const ultimo = partes[partes.length - 1];
  const anteriores = partes.slice(0, -1).join(", ");
  const ultimoGrupo = grupos[0];
  const usaE = ultimoGrupo > 0 && (ultimoGrupo < 100 || ultimoGrupo % 100 === 0);
  return usaE ? `${anteriores} e ${ultimo}` : `${anteriores}, ${ultimo}`;
}

/** "um mil, duzentos e trinta e quatro reais e cinquenta e seis centavos" */
export function formatarMoedaExtenso(valor: unknown): string {
  const n = paraNumero(valor);
  if (n === null) return "";
  const negativo = n < 0;
  const total = Math.round(Math.abs(n) * 100);
  const reais = Math.floor(total / 100);
  const centavos = total % 100;

  const partes: string[] = [];
  if (reais > 0) {
    // "um milhão de reais": escalas cheias a partir de milhão pedem a preposição.
    const preposicao = reais >= 1_000_000 && reais % 1_000_000 === 0 ? "de " : "";
    partes.push(`${inteiroExtenso(reais)} ${preposicao}${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos > 0) {
    partes.push(`${inteiroExtenso(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  }
  if (partes.length === 0) partes.push("zero reais");

  const texto = partes.join(" e ");
  return negativo ? `menos ${texto}` : texto;
}

/* ---------------------------------------------------- bloco_rich (Fase 2) */

/** Tags permitidas no formato `bloco_rich`. Qualquer outra é escapada. */
const TAGS_RICH = new Set(["strong", "em", "u", "br"]);

/**
 * Sanitiza com allowlist restrita: o valor pode trazer negrito estrutural
 * (nome próprio da qualificação forense) sem abrir a porta para HTML arbitrário.
 * Os demais formatos `bloco` continuam escapando tudo.
 */
export function sanitizarRich(valor: string): string {
  const comQuebras = valor.replace(/\r\n|\r|\n/g, "\u0000BR\u0000");
  const sanitizado = comQuebras.replace(/<\/?([a-zA-Z0-9]+)[^>]*>|[<>&"']/g, (bruto, tag?: string) => {
    if (tag && TAGS_RICH.has(tag.toLowerCase())) {
      const nome = tag.toLowerCase();
      if (nome === "br") return "<br>";
      return bruto.startsWith("</") ? `</${nome}>` : `<${nome}>`;
    }
    return escaparHtml(bruto);
  });
  return sanitizado.replace(/\u0000BR\u0000/g, "<br>");
}

/** Aplica uma função só no texto, preservando as tags do valor já formatado. */
export function mapearTextoHtml(html: string, fn: (texto: string) => string): string {
  return html.replace(/(<[^>]+>)|([^<]+)/g, (_m, tag: string | undefined, texto: string | undefined) =>
    tag ? tag : fn(texto ?? "")
  );
}

const PALAVRAS_MINUSCULAS = new Set(["de", "da", "das", "do", "dos", "e", "em", "no", "na", "a", "o"]);

export function aplicarCaixa(html: string, caixa: Caixa): string {
  if (caixa === "nenhuma" || !html) return html;
  return mapearTextoHtml(html, (texto) => {
    if (caixa === "maiuscula") return texto.toLocaleUpperCase("pt-BR");
    if (caixa === "minuscula") return texto.toLocaleLowerCase("pt-BR");
    return texto
      .toLocaleLowerCase("pt-BR")
      .replace(/[\p{L}][\p{L}'’-]*/gu, (palavra, indice: number) =>
        indice > 0 && PALAVRAS_MINUSCULAS.has(palavra)
          ? palavra
          : palavra.charAt(0).toLocaleUpperCase("pt-BR") + palavra.slice(1)
      );
  });
}

export function formatarBloco(valor: string): string {
  return escaparHtml(valor).replace(/\r\n|\r|\n/g, "<br>");
}

/** Aplica o formatador correspondente. Nunca devolve undefined/null/NaN. */
export function formatarValor(valor: unknown, formato: Formato): string {
  if (valor === null || valor === undefined) return "";
  const bruto = typeof valor === "string" ? valor : String(valor);
  if (!bruto.trim() || bruto === "null" || bruto === "undefined" || bruto === "NaN") return "";

  switch (formato) {
    case "documento":
      return escaparHtml(formatarDocumento(bruto));
    case "telefone":
      return escaparHtml(formatarTelefone(bruto));
    case "processo":
      return escaparHtml(formatarProcesso(bruto));
    case "data":
      return escaparHtml(formatarData(valor));
    case "data_extenso":
      return escaparHtml(formatarDataExtenso(valor));
    case "moeda":
      return escaparHtml(formatarMoeda(valor));
    case "moeda_extenso": {
      // Aceita o texto já escrito à mão ("mil e duzentos reais"): quando não há
      // número para converter, o que a advogada digitou vale.
      if (paraNumero(valor) === null) return escaparHtml(bruto.trim());
      return escaparHtml(formatarMoedaExtenso(valor));
    }
    case "numero":
      return escaparHtml(formatarNumero(valor));
    case "bloco":
      return formatarBloco(bruto);
    case "bloco_rich":
      return sanitizarRich(bruto);
    case "email":
    case "url":
    case "texto":
    default:
      return escaparHtml(bruto.trim());
  }
}

export { MESES };
