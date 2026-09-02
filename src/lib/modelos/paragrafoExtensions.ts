/**
 * Atributos de PARÁGRAFO do editor de modelos (Fase 3).
 *
 * Antes a entrelinha era gravada no <span> interno (mark textStyle), então o
 * Word e o PDF não tinham como saber o espaçamento do parágrafo: o exportador
 * precisava adivinhar lendo o primeiro span filho. Agora entrelinha, espaço
 * antes/depois e recuo de primeira linha são atributos do próprio <p>/<h1..h3>,
 * exatamente como o Word guarda. O parseHTML ainda aceita o formato legado
 * (line-height no span) e PROMOVE o valor ao parágrafo pai, então nenhum modelo
 * antigo perde formatação.
 */
import { Extension, type ChainedCommands } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";

export const TIPOS_PARAGRAFO = ["paragraph", "heading"] as const;

/** Opções oferecidas na barra de ferramentas. */
export const ENTRELINHAS = ["1", "1.15", "1.5", "2"] as const;
export const RECUOS_PRIMEIRA_LINHA_CM = [0, 1, 1.25, 1.5, 2] as const;
export const ESPACAMENTOS_PT = [0, 3, 6, 12, 18, 24] as const;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    paragrafoLayout: {
      /** Entrelinha do parágrafo (1, 1.15, 1.5, 2…). */
      setLineHeight: (valor: string) => ReturnType;
      unsetLineHeight: () => ReturnType;
      /** Recuo da primeira linha, em cm. */
      setRecuoPrimeiraLinha: (cm: number) => ReturnType;
      /** Espaço antes do parágrafo, em pt. */
      setEspacoAntes: (pt: number) => ReturnType;
      /** Espaço depois do parágrafo, em pt. */
      setEspacoDepois: (pt: number) => ReturnType;
    };
  }
}

const numeroLimpo = (valor: string | null | undefined): number | null => {
  if (!valor) return null;
  const n = Number.parseFloat(String(valor).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** Entrelinha declarada no elemento ou, no formato legado, no primeiro filho. */
function lerEntrelinha(el: HTMLElement): string | null {
  const propria = el.style.lineHeight;
  if (propria) return String(numeroLimpo(propria) ?? propria);
  const filho = el.querySelector<HTMLElement>("[style*='line-height']");
  const herdada = filho?.style.lineHeight;
  if (!herdada) return null;
  return String(numeroLimpo(herdada) ?? herdada);
}

/**
 * Entrelinha no parágrafo (era mark de textStyle). Os nomes de comando
 * continuam `setLineHeight`/`unsetLineHeight` para não quebrar quem já chama.
 */
export const EntrelinhaParagrafo = Extension.create({
  name: "entrelinhaParagrafo",

  addGlobalAttributes() {
    return [
      {
        types: [...TIPOS_PARAGRAFO],
        attributes: {
          lineHeight: {
            default: null,
            parseHTML: (element) => lerEntrelinha(element as HTMLElement),
            renderHTML: (attrs) =>
              attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {},
          },
        },
      },
    ];
  },

  addCommands() {
    const aplicar =
      (valor: string | null) =>
      () =>
      ({ chain }: { chain: () => ChainedCommands }) =>
        chain()
          .updateAttributes("paragraph", { lineHeight: valor })
          .updateAttributes("heading", { lineHeight: valor })
          .run();

    return {
      setLineHeight: (valor: string) => aplicar(valor)(),
      unsetLineHeight: () => aplicar(null)(),
    };
  },
});

/** Recuo da primeira linha (text-indent), em cm — o "parágrafo de petição". */
export const RecuoPrimeiraLinha = Extension.create({
  name: "recuoPrimeiraLinha",

  addGlobalAttributes() {
    return [
      {
        types: [...TIPOS_PARAGRAFO],
        attributes: {
          recuoPrimeiraLinha: {
            default: 0,
            parseHTML: (element) => {
              const cm = numeroLimpo((element as HTMLElement).style.textIndent);
              if (cm === null) return 0;
              const emCm = /pt\s*$/i.test((element as HTMLElement).style.textIndent)
                ? cm / 28.3465
                : /px\s*$/i.test((element as HTMLElement).style.textIndent)
                  ? cm / 37.795
                  : cm;
              return Math.max(0, Math.round(emCm * 100) / 100);
            },
            renderHTML: (attrs) => {
              const cm = Number(attrs.recuoPrimeiraLinha ?? 0);
              return cm > 0 ? { style: `text-indent: ${cm}cm` } : {};
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      setRecuoPrimeiraLinha:
        (cm: number) =>
        ({ chain }: { chain: () => ChainedCommands }) =>
          chain()
            .updateAttributes("paragraph", { recuoPrimeiraLinha: cm })
            .updateAttributes("heading", { recuoPrimeiraLinha: cm })
            .run(),
    };
  },
});

/** Espaço antes e depois do parágrafo, em pt (margin-top / margin-bottom). */
export const EspacamentoParagrafo = Extension.create({
  name: "espacamentoParagrafo",

  addGlobalAttributes() {
    const ler = (bruto: string): number | null => {
      const n = numeroLimpo(bruto);
      if (n === null) return null;
      if (/pt\s*$/i.test(bruto)) return Math.round(n * 100) / 100;
      if (/px\s*$/i.test(bruto)) return Math.round(n * 0.75 * 100) / 100;
      if (/cm\s*$/i.test(bruto)) return Math.round(n * 28.3465 * 100) / 100;
      return null;
    };
    return [
      {
        types: [...TIPOS_PARAGRAFO],
        attributes: {
          espacoAntes: {
            default: null,
            parseHTML: (element) => ler((element as HTMLElement).style.marginTop),
            renderHTML: (attrs) =>
              attrs.espacoAntes === null || attrs.espacoAntes === undefined
                ? {}
                : { style: `margin-top: ${attrs.espacoAntes}pt` },
          },
          espacoDepois: {
            default: null,
            parseHTML: (element) => ler((element as HTMLElement).style.marginBottom),
            renderHTML: (attrs) =>
              attrs.espacoDepois === null || attrs.espacoDepois === undefined
                ? {}
                : { style: `margin-bottom: ${attrs.espacoDepois}pt` },
          },
        },
      },
    ];
  },

  addCommands() {
    const aplicar =
      (campo: "espacoAntes" | "espacoDepois", pt: number) =>
      ({ chain }: { chain: () => ChainedCommands }) =>
        chain()
          .updateAttributes("paragraph", { [campo]: pt })
          .updateAttributes("heading", { [campo]: pt })
          .run();

    return {
      setEspacoAntes: (pt: number) => aplicar("espacoAntes", pt),
      setEspacoDepois: (pt: number) => aplicar("espacoDepois", pt),
    };
  },
});

/** Leitura do parágrafo em foco, para a barra refletir o estado da seleção. */
export function atributosParagrafo(state: EditorState) {
  const pai = state.selection.$from.parent;
  return {
    tipo: pai.type.name,
    lineHeight: (pai.attrs.lineHeight as string | null) ?? null,
    recuoPrimeiraLinha: Number(pai.attrs.recuoPrimeiraLinha ?? 0),
    espacoAntes: (pai.attrs.espacoAntes as number | null) ?? null,
    espacoDepois: (pai.attrs.espacoDepois as number | null) ?? null,
  };
}
