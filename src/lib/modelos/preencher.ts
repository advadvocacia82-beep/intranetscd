import { normalizarMarcadores, PADRAO_VARIAVEL } from "./extrair";
import { aplicarCaixa, escaparHtml, formatarValor } from "./formatar";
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
 * NEGRITO — Fase 2. Precedência única e auditável:
 *
 *   1. override da ocorrência no modelo (`data-var-negrito="1|0"`)
 *   2. catálogo (`doc_variaveis.negrito`)
 *   3. false
 *
 * Nenhuma heurística por nome de chave ou rótulo participa da decisão: a
 * regressão da Fase 1 (qualificação, valores, honorários e documentos saindo
 * em negrito porque o NOME casava com um regex) foi removida na raiz.
 *
 * O negrito é aplicado por MARCAÇÃO ESTRUTURAL (<strong> envolvendo os nós
 * inseridos), o que continua funcionando com valor em HTML, valor longo e sem
 * duplicar quando o trecho do modelo já está em <strong>.
 */
type OverrideNegrito = "auto" | "sim" | "nao";

interface OverrideOcorrencia {
  negrito: OverrideNegrito;
  papel: string | null;
}

const SEM_OVERRIDE: OverrideOcorrencia = { negrito: "auto", papel: null };

function lerOverrideNegrito(bruto: string | null): OverrideNegrito {
  if (bruto === "1" || bruto === "sim") return "sim";
  if (bruto === "0" || bruto === "nao") return "nao";
  return "auto";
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

interface OpcoesPreenchimento {
  /**
   * `doc_config_global.formatacao_v2`. Desligada, o motor aplica apenas o
   * negrito do catálogo (comportamento conservador da Fase 1 sem heurística).
   * Ligada, entram caixa, prefixo/sufixo, valor padrão e overrides.
   */
  formatacaoV2?: boolean;
}

function criarResolvedor(
  contexto: ContextoPreenchimento,
  catalogo: CatalogoVariaveis,
  registrar: (p: Pendencia) => void,
  opcoes: OpcoesPreenchimento
) {
  const v2 = opcoes.formatacaoV2 === true;
  // Uma variável pode aparecer dezenas de vezes no mesmo modelo. A resolução
  // automática é pura e usa o mesmo contexto já carregado, portanto calculamos
  // cada chave apenas uma vez por preenchimento.
  const automaticas = new Map<string, ReturnType<typeof resolverDetalhado>>();

  const manualDe = (rotulo: string, chave?: string | null) =>
    contexto.manuais[rotulo] ??
    (chave ? contexto.manuais[chave] : undefined) ??
    contexto.manuais[normalizarRotulo(rotulo)];

  const decorar = (valorFormatado: string, variavel: Variavel | undefined): string => {
    if (!valorFormatado || !v2 || !variavel) return valorFormatado;
    let saida = aplicarCaixa(valorFormatado, variavel.caixa);
    if (variavel.prefixo) saida = `${escaparHtml(variavel.prefixo)}${saida}`;
    if (variavel.sufixo) saida = `${saida}${escaparHtml(variavel.sufixo)}`;
    return saida;
  };

  const decidirNegrito = (
    variavel: Variavel | undefined,
    override: OverrideOcorrencia
  ): boolean => {
    if (v2 && override.negrito === "sim") return true;
    if (v2 && override.negrito === "nao") return false;
    return variavel?.negrito === true;
  };

  return function resolver(rotulo: string, override: OverrideOcorrencia = SEM_OVERRIDE): Resolucao {
    const variavel = catalogo.get(normalizarRotulo(rotulo));
    const destacar = decidirNegrito(variavel, override);

    if (!variavel) {
      const manual = manualDe(rotulo);
      const valor = manual ? formatarValor(manual, "texto") : "";
      if (!valor) {
        registrar({ rotulo, chave: null, grupo: null, formato: "texto", motivo: "desconhecida" });
        return { valor: "", destacar, variavel };
      }
      return { valor, destacar, variavel };
    }

    const comFallback = (): string =>
      v2 && variavel.fallback ? decorar(formatarValor(variavel.fallback, variavel.formato), variavel) : "";

    const pendencia = (motivo: Pendencia["motivo"]): Pendencia => ({
      rotulo,
      chave: variavel.chave,
      grupo: variavel.grupo,
      formato: variavel.formato,
      motivo,
      obrigatoria: variavel.obrigatoria,
    });

    if (!variavel.automatica) {
      const manual = manualDe(rotulo, variavel.chave);
      const valor = manual ? decorar(formatarValor(manual, variavel.formato), variavel) : "";
      if (valor) return { valor, destacar, variavel };
      const padrao = comFallback();
      if (padrao) return { valor: padrao, destacar, variavel };
      registrar(pendencia("manual"));
      return { valor: "", destacar, variavel };
    }

    let automatico = automaticas.get(variavel.chave);
    if (!automatico) {
      automatico = resolverDetalhado(variavel, contexto);
      automaticas.set(variavel.chave, automatico);
    }
    if (automatico.valor) {
      return { valor: decorar(automatico.valor, variavel), destacar, variavel };
    }

    // Automática sem dado: aceita valor informado à mão, se houver.
    const manual = manualDe(rotulo, variavel.chave);
    const valor = manual ? decorar(formatarValor(manual, variavel.formato), variavel) : "";
    if (valor) return { valor, destacar, variavel };

    const padrao = comFallback();
    if (padrao) return { valor: padrao, destacar, variavel };

    registrar(pendencia(automatico.mapeada ? "sem_dado" : "sem_mapeamento"));
    return { valor: "", destacar, variavel };
  };
}

/* ------------------------------------------------------------------- caminho DOM */

const temDom = () => typeof window !== "undefined" && typeof window.DOMParser === "function";

/**
 * Override gravado na ocorrência pelo editor: `<span data-var-negrito="0">`
 * envolvendo o marcador `[[Rótulo]]`.
 */
function overrideDaOcorrencia(no: Node | null): OverrideOcorrencia {
  let atual: HTMLElement | null =
    no && no.nodeType === Node.ELEMENT_NODE ? (no as HTMLElement) : (no?.parentElement ?? null);
  let negrito: OverrideNegrito = "auto";
  let papel: string | null = null;
  while (atual) {
    if (negrito === "auto" && atual.hasAttribute?.("data-var-negrito")) {
      negrito = lerOverrideNegrito(atual.getAttribute("data-var-negrito"));
    }
    if (!papel && atual.hasAttribute?.("data-var-papel")) {
      papel = atual.getAttribute("data-var-papel") || null;
    }
    if (negrito !== "auto" && papel) break;
    atual = atual.parentElement;
  }
  return { negrito, papel };
}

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
  catalogo: CatalogoVariaveis,
  opcoes: OpcoesPreenchimento = {}
): ResultadoPreenchimento {
  const pendentes: Pendencia[] = [];
  const registrados = new Set<string>();
  const registrar = (p: Pendencia) => {
    const id = `${normalizarRotulo(p.rotulo)}|${p.motivo}`;
    if (registrados.has(id)) return;
    registrados.add(id);
    pendentes.push(p);
  };
  const resolver = criarResolvedor(contexto, catalogo, registrar, opcoes);

  if (!temDom()) {
    return { html: preencherComoTexto(html ?? "", resolver, registrar, catalogo), pendentes };
  }

  const doc = new DOMParser().parseFromString(
    `<div id="doc-raiz">${normalizarMarcadores(html ?? "")}</div>`,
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
    const override = overrideDaOcorrencia(texto.parentNode);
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

      const { valor, destacar } = resolver(rotulo, override);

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
  resolver: (rotulo: string, override?: OverrideOcorrencia) => Resolucao,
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
