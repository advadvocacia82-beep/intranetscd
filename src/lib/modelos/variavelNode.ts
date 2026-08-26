import { Node, mergeAttributes } from "@tiptap/core";

/**
 * Nó inline `variavel`: renderiza [[Rótulo]] como pílula atômica.
 *
 * Motivo de existir: no ADVBOX o marcador é texto solto e racha ao meio quando
 * o usuário edita o texto em volta ("[[Nome comp|leto do cliente]]"), deixando
 * de preencher sem avisar. Aqui o marcador é um nó atômico: o cursor nunca
 * entra dentro dele e ele é apagado como unidade única.
 *
 * Persistência: ao salvar, o nó é serializado de volta para `[[Rótulo]]` em
 * texto puro (ver `editorParaHtml`), porque é assim que os 34 modelos
 * importados do ADVBOX estão gravados e é assim que o motor do PASSO 2 lê.
 */

export type StatusVariavel = "auto" | "manual" | "desconhecida";

export interface InfoVariavel {
  status: StatusVariavel;
  grupo?: string;
  formato?: string;
}

type LookupVariavel = (rotulo: string) => InfoVariavel;

let lookupAtual: LookupVariavel = () => ({ status: "desconhecida" });

/** Registra o catálogo (doc_variaveis + aliases) usado para colorir as pílulas. */
export function definirLookupVariaveis(fn: LookupVariavel) {
  lookupAtual = fn;
}

export const MARCADOR_REGEX = /\[\[([^[\]]+)\]\]/g;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    variavel: {
      inserirVariavel: (rotulo: string) => ReturnType;
    };
  }
}

function tituloPilula(rotulo: string, info: InfoVariavel): string {
  if (info.status === "desconhecida") {
    return `${rotulo} — não existe no catálogo de variáveis`;
  }
  const partes = [
    `Grupo: ${info.grupo ?? "—"}`,
    `Formato: ${info.formato ?? "texto"}`,
    info.status === "auto" ? "Preenchimento automático" : "Preenchimento manual",
  ];
  return `${rotulo}\n${partes.join(" · ")}`;
}

export const VariavelNode = Node.create({
  name: "variavel",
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
          element.getAttribute("data-variavel") ??
          (element.textContent ?? "").replace(/^\[\[/, "").replace(/\]\]$/, ""),
        renderHTML: (attrs) => ({ "data-variavel": String(attrs.rotulo ?? "") }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-variavel]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const rotulo = String(node.attrs.rotulo ?? "");
    const info = lookupAtual(rotulo);
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        class: `var-pill var-pill-${info.status}`,
        title: tituloPilula(rotulo, info),
        contenteditable: "false",
      }),
      `[[${rotulo}]]`,
    ];
  },

  renderText({ node }) {
    return `[[${String(node.attrs.rotulo ?? "")}]]`;
  },

  addCommands() {
    return {
      inserirVariavel:
        (rotulo: string) =>
        ({ chain }) =>
          chain()
            .focus()
            .insertContent({ type: "variavel", attrs: { rotulo: rotulo.trim() } })
            .run(),
    };
  },
});

/** [[Rótulo]] em texto puro → <span data-variavel="Rótulo">, para o editor. */
export function htmlParaEditor(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html}</div>`, "text/html");
  const raiz = doc.getElementById("raiz");
  if (!raiz) return html;

  const walker = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const textos: Text[] = [];
  let atual = walker.nextNode();
  while (atual) {
    textos.push(atual as Text);
    atual = walker.nextNode();
  }

  for (const texto of textos) {
    const conteudo = texto.textContent ?? "";
    if (!conteudo.includes("[[")) continue;
    const pai = texto.parentElement;
    if (!pai || pai.hasAttribute("data-variavel")) continue;

    const fragmento = doc.createDocumentFragment();
    let ultimo = 0;
    MARCADOR_REGEX.lastIndex = 0;
    let match = MARCADOR_REGEX.exec(conteudo);
    while (match) {
      if (match.index > ultimo) {
        fragmento.appendChild(doc.createTextNode(conteudo.slice(ultimo, match.index)));
      }
      const span = doc.createElement("span");
      span.setAttribute("data-variavel", match[1].trim());
      span.textContent = `[[${match[1].trim()}]]`;
      fragmento.appendChild(span);
      ultimo = match.index + match[0].length;
      match = MARCADOR_REGEX.exec(conteudo);
    }
    if (ultimo < conteudo.length) {
      fragmento.appendChild(doc.createTextNode(conteudo.slice(ultimo)));
    }
    texto.replaceWith(fragmento);
  }

  return raiz.innerHTML;
}

/** <span data-variavel> do editor → [[Rótulo]] em texto puro, para o banco. */
export function editorParaHtml(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html}</div>`, "text/html");
  const raiz = doc.getElementById("raiz");
  if (!raiz) return html;

  raiz.querySelectorAll("span[data-variavel]").forEach((span) => {
    const rotulo = (span.getAttribute("data-variavel") ?? "").trim();
    span.replaceWith(doc.createTextNode(`[[${rotulo}]]`));
  });

  return raiz.innerHTML;
}
