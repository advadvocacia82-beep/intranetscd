import { Node, mergeAttributes } from "@tiptap/core";
import { limparParaExport } from "./limpar";

/**
 * Nó `marcadorVazio`: o buraco do documento.
 *
 * Variável sem dado NÃO desaparece. Ela vira um nó atômico que mostra
 * `[[Rótulo]]` destacado no papel, sobrevive à edição manual do texto em volta e
 * sai como `[[Rótulo]]` visível no .docx e no PDF — para a advogada enxergar o
 * campo faltando em vez de assinar um documento com espaço em branco.
 */

export const ATRIBUTO_VAZIO = "data-var-vazia";

export const MarcadorVazioNode = Node.create({
  name: "marcadorVazio",
  inline: true,
  group: "inline",
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      rotulo: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute(ATRIBUTO_VAZIO) ??
          (element.textContent ?? "").replace(/^\[\[/, "").replace(/\]\]$/, ""),
        renderHTML: (attrs) => ({ [ATRIBUTO_VAZIO]: String(attrs.rotulo ?? "") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: `span[${ATRIBUTO_VAZIO}]` }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const rotulo = String(node.attrs.rotulo ?? "");
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: "var-vazia",
        title: `${rotulo} — sem dado no cadastro`,
        contenteditable: "false",
      }),
      `[[${rotulo}]]`,
    ];
  },

  renderText({ node }) {
    return `[[${String(node.attrs.rotulo ?? "")}]]`;
  },
});

function comRaiz(html: string): { doc: Document; raiz: HTMLElement } | null {
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html ?? ""}</div>`, "text/html");
  const raiz = doc.getElementById("raiz");
  return raiz ? { doc, raiz } : null;
}

/**
 * Resultado do motor de preenchimento → conteúdo do editor.
 * `var-preenchida` perde o invólucro (o valor já é texto do documento) e
 * `var-vazia` passa a nó atômico, para não rachar quando ela editar o texto.
 */
export function preenchidoParaEditor(html: string): string {
  const ctx = comRaiz(html);
  if (!ctx) return html;
  const { doc, raiz } = ctx;

  raiz.querySelectorAll("span.var-vazia").forEach((span) => {
    const rotulo = (span.getAttribute("data-var") ?? span.textContent ?? "")
      .replace(/^\[\[/, "")
      .replace(/\]\]$/, "")
      .trim();
    const novo = doc.createElement("span");
    novo.setAttribute(ATRIBUTO_VAZIO, rotulo);
    novo.textContent = `[[${rotulo}]]`;
    span.replaceWith(novo);
  });

  raiz.querySelectorAll("span.var-preenchida").forEach((span) => {
    const fragmento = doc.createDocumentFragment();
    while (span.firstChild) fragmento.appendChild(span.firstChild);
    span.replaceWith(fragmento);
  });

  return raiz.innerHTML;
}

/**
 * Conteúdo do editor → HTML final de saída (.docx, PDF, impressão e nuvem).
 * Os marcadores voltam a ser texto puro `[[Rótulo]]` e nenhuma marcação do
 * motor sobra no papel.
 */
export function editorParaSaida(html: string): string {
  const ctx = comRaiz(html);
  if (!ctx) return limparParaExport(html);
  const { doc, raiz } = ctx;

  raiz.querySelectorAll(`span[${ATRIBUTO_VAZIO}]`).forEach((span) => {
    const rotulo = (span.getAttribute(ATRIBUTO_VAZIO) ?? "").trim();
    span.replaceWith(doc.createTextNode(`[[${rotulo}]]`));
  });

  return limparParaExport(raiz.innerHTML);
}
