import { Node, mergeAttributes } from "@tiptap/core";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    quebraPagina: {
      inserirQuebraPagina: () => ReturnType;
    };
  }
}

/**
 * Quebra de página explícita. Na folha aparece como linha tracejada; na
 * impressão e no PDF vira `break-after: page`; no .docx vira parágrafo com
 * `pageBreakBefore`.
 */
export const QuebraPaginaNode = Node.create({
  name: "quebraPagina",
  group: "block",
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: "div[data-quebra-pagina]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-quebra-pagina": "true",
        class: "modelo-quebra-pagina",
      }),
    ];
  },

  addCommands() {
    return {
      inserirQuebraPagina:
        () =>
        ({ chain }) =>
          chain()
            .focus()
            .insertContent([{ type: this.name }, { type: "paragraph" }])
            .run(),
    };
  },
});
