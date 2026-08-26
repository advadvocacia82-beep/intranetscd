import { PADRAO_VARIAVEL } from "./extrair";
import { escaparHtml, formatarValor } from "./formatar";
import { normalizarRotulo } from "./normalizar";
import { resolverDetalhado } from "./resolver";
import type {
  CatalogoVariaveis,
} from "./catalogo";
import type { ContextoPreenchimento, Pendencia, ResultadoPreenchimento } from "./types";

/**
 * Dados de identificação saem em NEGRITO, como no papel do escritório:
 * nomes, CPF/CNPJ, RG, OAB, número do processo e valores. O negrito é aplicado
 * só no valor — o texto ao redor do modelo não é tocado.
 */
const PADRAO_DESTAQUE =
  /(nome|razao_social|razão|cpf|cnpj|rg\b|identidade|oab|numero_processo|processo|valor|honorario|honorário|percentual)/i;

function deveDestacar(chave: string | null, rotulo: string): boolean {
  return PADRAO_DESTAQUE.test(chave ?? "") || PADRAO_DESTAQUE.test(rotulo);
}

function spanPreenchida(rotulo: string, valor: string, destacar = false): string {
  // Só destaca valor curto e sem HTML: blocos e qualificações inteiras
  // continuam com o negrito original do modelo.
  const podeNegrito = destacar && !/[<>]/.test(valor) && valor.length <= 120;
  const conteudo = podeNegrito ? `<strong>${valor}</strong>` : valor;
  return `<span class="var-preenchida" data-var="${escaparHtml(rotulo)}">${conteudo}</span>`;
}


function spanVazia(rotulo: string): string {
  const seguro = escaparHtml(rotulo);
  return `<span class="var-vazia" data-var="${seguro}">[[${seguro}]]</span>`;
}


/**
 * Substitui as variáveis do modelo em uma única passagem sobre o HTML original
 * (nunca sobre o resultado de uma substituição anterior).
 */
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

  /**
   * Expressões compostas (qualificação, endereço) devolvem o marcador
   * `[[Rótulo]]` no lugar do campo que falta no cadastro. Aqui esse resíduo vira
   * marcador vazio destacado e pendência própria — o buraco fica visível no
   * papel em vez de sumir no meio da frase.
   */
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
      return spanVazia(rotulo);
    });
  };

  const regex = new RegExp(PADRAO_VARIAVEL.source, "g");
  const resultado = (html ?? "").replace(regex, (_match, cru: string) => {
    const rotulo = cru.trim();
    if (!rotulo) return spanVazia(rotulo);
    const variavel = catalogo.get(normalizarRotulo(rotulo));

    // Fora do catálogo: tratada como manual.
    if (!variavel) {
      const manual = contexto.manuais[rotulo] ?? contexto.manuais[normalizarRotulo(rotulo)];
      const valor = manual ? formatarValor(manual, "texto") : "";
      if (!valor) {
        registrar({ rotulo, chave: null, grupo: null, formato: "texto", motivo: "desconhecida" });
        return spanVazia(rotulo);
      }
      return spanPreenchida(rotulo, valor, deveDestacar(null, rotulo));
    }

    if (!variavel.automatica) {
      const manual =
        contexto.manuais[rotulo] ??
        contexto.manuais[variavel.chave] ??
        contexto.manuais[normalizarRotulo(rotulo)];
      const valor = manual ? formatarValor(manual, variavel.formato) : "";
      if (!valor) {
        registrar({
          rotulo,
          chave: variavel.chave,
          grupo: variavel.grupo,
          formato: variavel.formato,
          motivo: "manual",
        });
        return spanVazia(rotulo);
      }
      return spanPreenchida(rotulo, valor, deveDestacar(variavel.chave, rotulo));
    }

    const automatico = resolverDetalhado(variavel, contexto);
    if (automatico.valor)
      return spanPreenchida(
        rotulo,
        tratarResiduos(automatico.valor),
        deveDestacar(variavel.chave, rotulo)
      );

    // Automática sem dado: aceita valor informado à mão, se houver.
    const manual =
      contexto.manuais[rotulo] ??
      contexto.manuais[variavel.chave] ??
      contexto.manuais[normalizarRotulo(rotulo)];
    const valor = manual ? formatarValor(manual, variavel.formato) : "";
    if (valor) return spanPreenchida(rotulo, valor, deveDestacar(variavel.chave, rotulo));

    registrar({
      rotulo,
      chave: variavel.chave,
      grupo: variavel.grupo,
      formato: variavel.formato,
      motivo: automatico.mapeada ? "sem_dado" : "sem_mapeamento",
    });
    return spanVazia(rotulo);
  });

  return { html: resultado, pendentes };
}
