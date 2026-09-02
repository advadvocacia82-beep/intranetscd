import { PADRAO_VARIAVEL } from "./extrair";
import { escaparHtml, formatarValor } from "./formatar";
import { normalizarRotulo } from "./normalizar";
import { resolverDetalhado } from "./resolver";
import type { CatalogoVariaveis } from "./catalogo";
import type {
  ContextoPreenchimento,
  Pendencia,
  ResultadoPreenchimento,
  Variavel,
} from "./types";

/**
 * Dados de identificação saem em NEGRITO, como no papel do escritório.
 *
 * Fase 1 do plano: o negrito é aplicado por MARCAÇÃO ESTRUTURAL (<strong>
 * envolvendo os nós inseridos), não por concatenação de string. Isso libera os
 * dois bloqueios silenciosos antigos: valor com HTML (formato `bloco`, caso da
 * Qualificação do cliente / OUTORGANTE) e valor com mais de 120 caracteres.
 * Também não duplica negrito quando o trecho do modelo já está em <strong>.
 */
const PADRAO_DESTAQUE =
  /(nome|razao_social|razão|cpf|cnpj|rg\b|identidade|oab|numero_processo|processo|valor|honorario|honorário|percentual)/i;

function deveDestacar(chave: string | null, rotulo: string): boolean {
  return PADRAO_DESTAQUE.test(chave ?? "") || PADRAO_DESTAQUE.test(rotulo);
}

function spanVaziaHtml(rotulo: string): string {
  const seguro = escaparHtml(rotulo);
  return `<span class="var-vazia" data-var="${seguro}">[[${seguro}]]</span>`;
}

/* ------------------------------------------------------------------ resolução */

interface Resolucao {
  valor: string;
  destacar: boolean;
  variavel: Variavel | undefined;
}

function criarResolvedor(
  contexto: ContextoPreenchimento,
  catalogo: CatalogoVariaveis,
  registrar: (p: Pendencia) => void
) {
  const manualDe = (rotulo: string, chave?: string | null) =>
    contexto.manuais[rotulo] ??
    (chave ? contexto.manuais[chave] : undefined) ??
    contexto.manuais[normalizarRotulo(rotulo)];

  return function resolver(rotulo: string): Resolucao {
    const variavel = catalogo.get(normalizarRotulo(rotulo));

    if (!variavel) {
      const manual = manualDe(rotulo);
      const valor = manual ? formatarValor(manual, "texto") : "";
      if (!valor) {
        registrar({ rotulo, chave: null, grupo: null, formato: "texto", motivo: "desconhecida" });
        return { valor: "", destacar: false, variavel };
      }
      return { valor, destacar: deveDestacar(null, rotulo), variavel };
    }

    const destacar = deveDestacar(variavel.chave, rotulo);

    if (!variavel.automatica) {
      const manual = manualDe(rotulo, variavel.chave);
      const valor = manual ? formatarValor(manual, variavel.formato) : "";
      if (!valor) {
        registrar({
          rotulo,
          chave: variavel.chave,
          grupo: variavel.grupo,
          formato: variavel.formato,
          motivo: "manual",
        });
        return { valor: "", destacar, variavel };
      }
      return { valor, destacar, variavel };
    }

    const automatico = resolverDetalhado(variavel, contexto);
    if (automatico.valor) return { valor: automatico.valor, destacar, variavel };

    // Automática sem dado: aceita valor informado à mão, se houver.
    const manual = manualDe(rotulo, variavel.chave);
    const valor = manual ? formatarValor(manual, variavel.formato) : "";
    if (valor) return { valor, destacar, variavel };

    registrar({
      rotulo,
      chave: variavel.chave,
      grupo: variavel.grupo,
      formato: variavel.formato,
      motivo: automatico.mapeada ? "sem_dado" : "sem_mapeamento",
    });
    return { valor: "", destacar, variavel };
  };
}

/* ------------------------------------------------------------------- caminho DOM */

const temDom = () => typeof window !== "undefined" && typeof window.DOMParser === "function";

function ancestralNegrito(no: Node | null): boolean {
  let atual: HTMLElement | null =
    no && no.nodeType === Node.ELEMENT_NODE
      ? (no as HTMLElement)
      : (no?.parentElement ?? null);
  while (atual) {
    const tag = atual.tagName?.toLowerCase();
    if (tag === "strong" || tag === "b") return true;
    const style = atual.getAttribute?.("style") ?? "";
    if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(style)) return true;
    atual = atual.parentElement;
  }
  return false;
}

/** Converte o valor (já escapado pelos formatadores) em nós reais. */
function nosDoValor(doc: Document, valorHtml: string): Node[] {
  const caixa = doc.createElement("div");
  caixa.innerHTML = valorHtml;
  return [...caixa.childNodes];
}

export function preencher(
  html: string,
  contexto: ContextoPreenchimento,
  catalogo: CatalogoVariaveis
): ResultadoPreenchimento {
  const pendentes: Pendencia[] = [];
  const registrados = new Set<string>();
  const registrar = (p: Pendencia) => {
    const id = `${normalizarRotulo(p.rotulo)}|${p.motivo}`;
    if (registrados.has(id)) return;
    registrados.add(id);
    pendentes.push(p);
  };
  const resolver = criarResolvedor(contexto, catalogo, registrar);

  if (!temDom()) {
    return { html: preencherComoTexto(html ?? "", resolver, registrar, catalogo), pendentes };
  }

  const doc = new DOMParser().parseFromString(
    `<div id="doc-raiz">${html ?? ""}</div>`,
    "text/html"
  );
  const raiz = doc.getElementById("doc-raiz");
  if (!raiz) return { html: html ?? "", pendentes };

  /**
   * Marcador do resíduo `[[Rótulo]]` que expressões compostas (qualificação,
   * endereço) devolvem quando falta um campo no cadastro: o buraco fica visível
   * no papel em vez de sumir no meio da frase.
   */
  const marcarResiduos = (nos: Node[]) => {
    for (const no of nos) {
      if (no.nodeType === Node.TEXT_NODE) {
        const texto = no.textContent ?? "";
        if (!texto.includes("[[")) continue;
        const frag = doc.createDocumentFragment();
        let fim = 0;
        const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
        let m: RegExpExecArray | null;
        while ((m = regex.exec(texto))) {
          if (m.index > fim) frag.appendChild(doc.createTextNode(texto.slice(fim, m.index)));
          const rotulo = m[1].trim();
          const variavel = catalogo.get(normalizarRotulo(rotulo));
          registrar({
            rotulo,
            chave: variavel?.chave ?? null,
            grupo: variavel?.grupo ?? null,
            formato: variavel?.formato ?? "texto",
            motivo: variavel ? (variavel.automatica ? "sem_dado" : "manual") : "desconhecida",
          });
          const caixa = doc.createElement("div");
          caixa.innerHTML = spanVaziaHtml(rotulo);
          while (caixa.firstChild) frag.appendChild(caixa.firstChild);
          fim = m.index + m[0].length;
        }
        if (fim < texto.length) frag.appendChild(doc.createTextNode(texto.slice(fim)));
        no.parentNode?.replaceChild(frag, no);
        continue;
      }
      if (no.nodeType === Node.ELEMENT_NODE) marcarResiduos([...no.childNodes]);
    }
  };

  const textos: Text[] = [];
  const caminhar = (no: Node) => {
    for (const filho of [...no.childNodes]) {
      if (filho.nodeType === Node.TEXT_NODE) {
        if ((filho.textContent ?? "").includes("[[")) textos.push(filho as Text);
      } else if (filho.nodeType === Node.ELEMENT_NODE) {
        const tag = (filho as HTMLElement).tagName.toLowerCase();
        if (tag === "script" || tag === "style") continue;
        caminhar(filho);
      }
    }
  };
  caminhar(raiz);

  for (const texto of textos) {
    const conteudo = texto.textContent ?? "";
    const paiNegrito = ancestralNegrito(texto.parentNode);
    const frag = doc.createDocumentFragment();
    let fim = 0;
    const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
    let m: RegExpExecArray | null;

    while ((m = regex.exec(conteudo))) {
      if (m.index > fim) frag.appendChild(doc.createTextNode(conteudo.slice(fim, m.index)));
      fim = m.index + m[0].length;
      const rotulo = m[1].trim();

      if (!rotulo) {
        const caixa = doc.createElement("div");
        caixa.innerHTML = spanVaziaHtml(rotulo);
        while (caixa.firstChild) frag.appendChild(caixa.firstChild);
        continue;
      }

      const { valor, destacar } = resolver(rotulo);

      if (!valor) {
        const caixa = doc.createElement("div");
        caixa.innerHTML = spanVaziaHtml(rotulo);
        while (caixa.firstChild) frag.appendChild(caixa.firstChild);
        continue;
      }

      const span = doc.createElement("span");
      span.className = "var-preenchida";
      span.setAttribute("data-var", rotulo);
      const nos = nosDoValor(doc, valor);
      // Negrito estrutural: vale para bloco com <br>, texto longo e pontuação.
      const alvo = destacar && !paiNegrito ? doc.createElement("strong") : span;
      for (const no of nos) alvo.appendChild(no);
      if (alvo !== span) span.appendChild(alvo);
      marcarResiduos([...alvo.childNodes]);
      frag.appendChild(span);
    }

    if (fim < conteudo.length) frag.appendChild(doc.createTextNode(conteudo.slice(fim)));
    texto.parentNode?.replaceChild(frag, texto);
  }

  return { html: raiz.innerHTML, pendentes };
}

/* --------------------------------------- fallback sem DOM (SSR / teste em node) */

function preencherComoTexto(
  html: string,
  resolver: (rotulo: string) => Resolucao,
  registrar: (p: Pendencia) => void,
  catalogo: CatalogoVariaveis
): string {
  const tratarResiduos = (valor: string): string => {
    if (!valor.includes("[[")) return valor;
    const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
    return valor.replace(regex, (_m, cru: string) => {
      const rotulo = cru.trim();
      const variavel = catalogo.get(normalizarRotulo(rotulo));
      registrar({
        rotulo,
        chave: variavel?.chave ?? null,
        grupo: variavel?.grupo ?? null,
        formato: variavel?.formato ?? "texto",
        motivo: variavel ? (variavel.automatica ? "sem_dado" : "manual") : "desconhecida",
      });
      return spanVaziaHtml(rotulo);
    });
  };

  const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
  return html.replace(regex, (_match, cru: string) => {
    const rotulo = cru.trim();
    if (!rotulo) return spanVaziaHtml(rotulo);
    const { valor, destacar } = resolver(rotulo);
    if (!valor) return spanVaziaHtml(rotulo);
    const conteudo = destacar ? `<strong>${tratarResiduos(valor)}</strong>` : tratarResiduos(valor);
    return `<span class="var-preenchida" data-var="${escaparHtml(rotulo)}">${conteudo}</span>`;
  });
}
