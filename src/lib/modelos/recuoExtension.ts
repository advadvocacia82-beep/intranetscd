import { Extension, type ChainedCommands } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";

/** Recuo de parágrafo/título em passos de 1,25cm (equivalente ao Word). */
const PASSO_CM = 1.25;
const MAXIMO = 8;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    recuo: {
      aumentarRecuo: () => ReturnType;
      diminuirRecuo: () => ReturnType;
    };
  }
}

export const RecuoExtension = Extension.create({
  name: "recuo",

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          recuo: {
            default: 0,
            parseHTML: (element) => {
              const valor = parseFloat(element.style.marginLeft || "0");
              if (!valor) return 0;
              return Math.min(MAXIMO, Math.round(valor / PASSO_CM));
            },
            renderHTML: (attrs) => {
              const nivel = Number(attrs.recuo ?? 0);
              if (!nivel) return {};
              return { style: `margin-left: ${(nivel * PASSO_CM).toFixed(2)}cm` };
            },
          },
        },
      },
    ];
  },

  addCommands() {
    const mover =
      (delta: number) =>
      () =>
      ({ state, chain }: { state: EditorState; chain: () => ChainedCommands }) => {
        const pai = state.selection.$from.parent;
        const alvo = pai.type.name === "heading" ? "heading" : "paragraph";
        const atual = Number(pai.attrs.recuo ?? 0);
        const proximo = Math.max(0, Math.min(MAXIMO, atual + delta));
        return chain().updateAttributes(alvo, { recuo: proximo }).run();
      };

    return {
      aumentarRecuo: mover(1),
      diminuirRecuo: mover(-1),
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive("listItem") || this.editor.isActive("table")) return false;
        return this.editor.commands.aumentarRecuo();
      },
      "Shift-Tab": () => {
        if (this.editor.isActive("listItem") || this.editor.isActive("table")) return false;
        return this.editor.commands.diminuirRecuo();
      },
    };
  },
});
