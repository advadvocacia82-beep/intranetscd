/**
 * Catálogo de fontes e tamanhos do editor de modelos (Fase 3).
 *
 * Cada fonte declara a pilha CSS COM fallback, então tela, PDF e Word caem no
 * mesmo desenho. Calibri, Cambria e Garamond não existem no Linux nem na maioria
 * dos navegadores: para elas carregamos as substitutas metricamente compatíveis
 * (Carlito, Caladea, EB Garamond). Quando nem a substituta carrega, o editor
 * avisa — divergência silenciosa entre tela e arquivo é o que não pode acontecer.
 */

export interface FonteDocumento {
  /** Rótulo exibido na barra. */
  nome: string;
  /** Pilha CSS completa, gravada no conteúdo. */
  valor: string;
  /** Família equivalente no Word (o que vai no .docx). */
  word: string;
  /** Substituta metricamente compatível carregada por webfont, se houver. */
  substituta?: string;
}

export const FONTES_DOCUMENTO: FonteDocumento[] = [
  { nome: "Times New Roman", valor: '"Times New Roman", Times, serif', word: "Times New Roman" },
  { nome: "Arial", valor: "Arial, Helvetica, sans-serif", word: "Arial" },
  { nome: "Calibri", valor: "Calibri, Carlito, sans-serif", word: "Calibri", substituta: "Carlito" },
  {
    nome: "Cambria",
    valor: "Cambria, Caladea, Georgia, serif",
    word: "Cambria",
    substituta: "Caladea",
  },
  { nome: "Georgia", valor: "Georgia, serif", word: "Georgia" },
  { nome: "Verdana", valor: "Verdana, Geneva, sans-serif", word: "Verdana" },
  { nome: "Tahoma", valor: "Tahoma, Geneva, sans-serif", word: "Tahoma" },
  { nome: "Trebuchet MS", valor: '"Trebuchet MS", Tahoma, sans-serif', word: "Trebuchet MS" },
  {
    nome: "Garamond",
    valor: 'Garamond, "EB Garamond", Georgia, serif',
    word: "Garamond",
    substituta: "EB Garamond",
  },
  { nome: "Courier New", valor: '"Courier New", Courier, monospace', word: "Courier New" },
];

/** Tamanhos oferecidos na barra (o campo livre aceita qualquer valor em pt). */
export const TAMANHOS_PT = [
  8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 48,
] as const;

/** Webfonts substitutas — mesmo link no editor, na prévia e na impressão. */
export const LINK_WEBFONTS =
  "https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400;1,700&family=Caladea:ital,wght@0,400;0,700;1,400;1,700&family=EB+Garamond:ital,wght@0,400;0,700;1,400;1,700&display=swap";

/** Injeta o link das substitutas uma única vez no documento indicado. */
export function garantirWebfontes(doc: Document = document): void {
  const id = "modelo-webfontes-substitutas";
  if (doc.getElementById(id)) return;
  const link = doc.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = LINK_WEBFONTS;
  doc.head.appendChild(link);
}

/**
 * Fontes usadas no conteúdo que o navegador NÃO tem (nem a substituta):
 * a barra usa isso para avisar que o PDF pode sair diferente.
 */
export function fontesIndisponiveis(html: string, doc: Document = document): string[] {
  const api = (doc as Document & { fonts?: FontFaceSet }).fonts;
  if (!api?.check) return [];
  const usadas = new Set<string>();
  for (const m of html.matchAll(/font-family\s*:\s*([^;"']+)/gi)) {
    const primeira = m[1].split(",")[0].replace(/["']/g, "").trim();
    if (primeira) usadas.add(primeira);
  }
  const faltando: string[] = [];
  for (const nome of usadas) {
    const fonte = FONTES_DOCUMENTO.find((f) => f.nome.toLowerCase() === nome.toLowerCase());
    const candidatos = [nome, fonte?.substituta].filter(Boolean) as string[];
    const existe = candidatos.some((c) => {
      try {
        return api.check(`12pt "${c}"`);
      } catch {
        return false;
      }
    });
    if (!existe) faltando.push(nome);
  }
  return faltando;
}
