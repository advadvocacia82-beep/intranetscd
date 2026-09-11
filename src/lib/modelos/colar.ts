/**
 * Colar preservando formatação (Fase 3).
 *
 * Ao colar do Word/Google Docs vem um HTML cheio de lixo (`mso-*`, classes
 * `MsoNormal`, `<o:p>`, comentários condicionais). Antes o TipTap descartava
 * quase tudo e o texto chegava "cru". Aqui filtramos por ALLOWLIST: fica só a
 * estrutura e os estilos que o documento sabe reproduzir nas cinco saídas.
 */

const TAGS_PERMITIDAS = new Set([
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "br",
  "p",
  "span",
  "ul",
  "ol",
  "li",
  "table",
  "colgroup",
  "col",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "h1",
  "h2",
  "h3",
  "a",
  "img",
]);

const ESTILOS_PERMITIDOS = new Set([
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "text-align",
  "text-indent",
  "line-height",
  "margin-left",
  "margin-top",
  "margin-bottom",
  "color",
  "background-color",
  "letter-spacing",
  "text-transform",
  "width",
  "height",
  "vertical-align",
]);

const ATRIBUTOS_POR_TAG: Record<string, string[]> = {
  a: ["href"],
  img: ["src", "alt", "width", "height"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan"],
  col: ["span", "width"],
};

function estiloFiltrado(bruto: string): string {
  const partes: string[] = [];
  for (const decl of bruto.split(";")) {
    const [prop, ...resto] = decl.split(":");
    const nome = (prop ?? "").trim().toLowerCase();
    const valor = resto.join(":").trim();
    if (!nome || !valor) continue;
    if (nome.startsWith("mso-") || valor.toLowerCase().includes("mso-")) continue;
    if (!ESTILOS_PERMITIDOS.has(nome)) continue;
    partes.push(`${nome}: ${valor}`);
  }
  return partes.join("; ");
}

function limparElemento(el: Element): void {
  const tag = el.tagName.toLowerCase();

  if (!TAGS_PERMITIDAS.has(tag)) {
    // Estrutura não suportada: mantém o conteúdo, descarta a casca.
    const pai = el.parentNode;
    if (!pai) return;
    while (el.firstChild) pai.insertBefore(el.firstChild, el);
    pai.removeChild(el);
    return;
  }

  const permitidos = ATRIBUTOS_POR_TAG[tag] ?? [];
  for (const attr of [...el.attributes]) {
    const nome = attr.name.toLowerCase();
    if (nome === "style") {
      const filtrado = estiloFiltrado(attr.value);
      if (filtrado) el.setAttribute("style", filtrado);
      else el.removeAttribute("style");
      continue;
    }
    if (!permitidos.includes(nome)) el.removeAttribute(attr.name);
  }
}

/** HTML colado → HTML seguro e fiel. Usado em `editorProps.transformPastedHTML`. */
export function limparHtmlColado(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(
    `<div id="colado">${html.replace(/<!--[\s\S]*?-->/g, "")}</div>`,
    "text/html"
  );
  const raiz = doc.getElementById("colado");
  if (!raiz) return html;

  // De dentro para fora: desembrulhar um pai não pode saltar os filhos.
  for (const el of [...raiz.querySelectorAll("*")].reverse()) {
    const tag = el.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "meta" || tag === "link") {
      el.remove();
      continue;
    }
    limparElemento(el);
  }
  return raiz.innerHTML.replace(/\s+class="[^"]*"/gi, "");
}
