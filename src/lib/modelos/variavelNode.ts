import { Node, mergeAttributes } from "@tiptap/core";
import { normalizarMarcadores } from "./extrair";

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

export const MARCADOR_REGEX = /\[\[([^[\]]+)\]\]|\{\{([^{}\n]{1,80}?)\}\}/g;

/** Serializa o marcador de volta na sintaxe em que ele foi escrito. */
export function marcadorTexto(rotulo: string, sintaxe: string): string {
  return sintaxe === "chaves" ? `{{${rotulo}}}` : `[[${rotulo}]]`;
}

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
      sintaxe: {
        default: "colchete",
        parseHTML: (element) => element.getAttribute("data-sintaxe") ?? "colchete",
        renderHTML: (attrs) => ({ "data-sintaxe": String(attrs.sintaxe ?? "colchete") }),
      },
      negrito: {
        default: "auto",
        parseHTML: (element) => element.getAttribute("data-negrito") ?? "auto",
        renderHTML: (attrs) => ({ "data-negrito": String(attrs.negrito ?? "auto") }),
      },
      papel: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-papel") ?? "",
        renderHTML: (attrs) => ({ "data-papel": String(attrs.papel ?? "") }),
      },
      rotulo: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-variavel") ??
          (element.textContent ?? "").replace(/^\[\[|^\{\{/, "").replace(/\]\]$|\}\}$/, ""),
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
      marcadorTexto(rotulo, String(node.attrs.sintaxe ?? "colchete")),
    ];
  },

  renderText({ node }) {
    return marcadorTexto(
      String(node.attrs.rotulo ?? ""),
      String(node.attrs.sintaxe ?? "colchete")
    );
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
  // Marcador dividido pela formatação do Word ("[[Nome<em> completo</em>]]", "{{<u>cli_cpf</u>}}")
  // vira um marcador inteiro antes de virar pílula — antes ficava como texto solto no editor.
  html = normalizarMarcadores(html);
  const doc = new DOMParser().parseFromString(`<div id="raiz">${html}</div>`, "text/html");
  const raiz = doc.getElementById("raiz");
  if (!raiz) return html;

  // Invólucros de override salvos no banco voltam a ser pílulas com atributos.
  raiz.querySelectorAll("span[data-var-negrito], span[data-var-papel]").forEach((inv) => {
    const texto = (inv.textContent ?? "").trim();
    const match = /^(?:\[\[(.+)\]\]|\{\{(.+)\}\})$/.exec(texto);
    if (!match) return;
    const chaves = match[2] !== undefined;
    const rotulo = (match[1] ?? match[2] ?? "").trim();
    const span = doc.createElement("span");
    span.setAttribute("data-variavel", rotulo);
    span.setAttribute("data-sintaxe", chaves ? "chaves" : "colchete");
    const negrito = inv.getAttribute("data-var-negrito");
    if (negrito === "1") span.setAttribute("data-negrito", "sim");
    else if (negrito === "0") span.setAttribute("data-negrito", "nao");
    const papel = (inv.getAttribute("data-var-papel") ?? "").trim();
    if (papel) span.setAttribute("data-papel", papel);
    span.textContent = marcadorTexto(rotulo, chaves ? "chaves" : "colchete");
    inv.replaceWith(span);
  });

  const walker = doc.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const textos: Text[] = [];
  let atual = walker.nextNode();
  while (atual) {
    textos.push(atual as Text);
    atual = walker.nextNode();
  }

  for (const texto of textos) {
    const conteudo = texto.textContent ?? "";
    if (!conteudo.includes("[[") && !conteudo.includes("{{")) continue;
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
      const chaves = match[2] !== undefined && match[1] === undefined;
      const rotulo = (match[1] ?? match[2] ?? "").trim();
      const span = doc.createElement("span");
      span.setAttribute("data-variavel", rotulo);
      span.setAttribute("data-sintaxe", chaves ? "chaves" : "colchete");
      span.textContent = marcadorTexto(rotulo, chaves ? "chaves" : "colchete");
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
    const sintaxe = span.getAttribute("data-sintaxe") ?? "colchete";
    const marcador = marcadorTexto(rotulo, sintaxe);
    const negrito = span.getAttribute("data-negrito") ?? "auto";
    const papel = (span.getAttribute("data-papel") ?? "").trim();

    // Override da ocorrência persiste no HTML salvo, num invólucro mínimo lido
    // pelo motor de preenchimento (data-var-negrito / data-var-papel).
    if ((negrito !== "auto" && negrito !== "") || papel) {
      const inv = doc.createElement("span");
      if (negrito === "sim" || negrito === "1") inv.setAttribute("data-var-negrito", "1");
      else if (negrito === "nao" || negrito === "0") inv.setAttribute("data-var-negrito", "0");
      if (papel) inv.setAttribute("data-var-papel", papel);
      inv.textContent = marcador;
      span.replaceWith(inv);
      return;
    }

    span.replaceWith(doc.createTextNode(marcador));
  });

  return raiz.innerHTML;
}
