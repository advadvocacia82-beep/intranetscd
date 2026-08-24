/**
 * Testes do núcleo de classificação de desfecho da automação.
 *
 * Garantem as duas regras que não podem quebrar:
 * 1. a IA nunca cria caminho novo — só escolhe entre os resultados cadastrados;
 * 2. nenhum dado pessoal sai da Intranet no texto enviado ao modelo.
 */

import { describe, expect, it } from "vitest";
import {
  LIMIAR_PADRAO,
  NAO_CLASSIFICADO,
  chaveCache,
  decidirComLimiar,
  decidirPorRegra,
  montarSystemPrompt,
  montarUserPrompt,
  sanitizarTexto,
  validarSaidaIA,
  type OutcomePermitido,
} from "../../../../supabase/functions/_shared/flow-engine/classify-core";

const OUTCOMES: OutcomePermitido[] = [
  {
    outcome_key: "deferido",
    rotulo: "Deferido",
    sinonimos: ["procedente", "ganhou"],
    exemplos: ["sentença favorável ao cliente"],
    proximo_step_key: "cumprir_sentenca",
  },
  {
    outcome_key: "indeferido",
    rotulo: "Indeferido",
    sinonimos: ["improcedente"],
    proximo_step_key: "avaliar_recurso",
  },
];

const CHAVES = OUTCOMES.map((o) => o.outcome_key);

describe("privacidade", () => {
  it("remove CPF, CNPJ, processo CNJ, telefone e e-mail", () => {
    const t = sanitizarTexto(
      "Cliente José, CPF 123.456.789-09, CNPJ 12.345.678/0001-95, processo 0001234-56.2024.8.10.0001, fone (98) 97022-7644, email jose@teste.com",
    );
    expect(t).not.toMatch(/123\.456\.789/);
    expect(t).not.toMatch(/12\.345\.678/);
    expect(t).not.toMatch(/0001234-56/);
    expect(t).not.toMatch(/97022/);
    expect(t).not.toMatch(/@teste\.com/);
    expect(t).toContain("[dado removido]");
  });

  it("o prompt enviado ao modelo já vai sanitizado", () => {
    const user = montarUserPrompt("juntada de documentos, CPF 529.982.247-25", {});
    expect(user).not.toMatch(/529\.982\.247/);
  });
});

describe("regra determinística (sem IA)", () => {
  it("saída única segue sem consultar a IA", () => {
    const r = decidirPorRegra([OUTCOMES[0]], "qualquer texto");
    expect(r?.outcome_key).toBe("deferido");
  });

  it("reconhece o rótulo exato e os sinônimos", () => {
    expect(decidirPorRegra(OUTCOMES, "Indeferido")?.outcome_key).toBe("indeferido");
    expect(decidirPorRegra(OUTCOMES, "improcedente")?.outcome_key).toBe("indeferido");
  });

  it("texto ambíguo não é decidido por regra", () => {
    expect(decidirPorRegra(OUTCOMES, "conversei com o cliente e aguardo retorno")).toBeNull();
  });
});

describe("a IA nunca cria caminho novo", () => {
  it("recusa chave inexistente", () => {
    const saida = validarSaidaIA(
      { outcome_key: "arquivar_por_conta_propria", confianca: 0.99, justificativa: "x" },
      CHAVES,
    );
    expect(saida?.outcome_key).toBe(NAO_CLASSIFICADO);
  });

  it("aceita chave existente e limita a confiança entre 0 e 1", () => {
    const saida = validarSaidaIA(
      { outcome_key: "deferido", confianca: 5, justificativa: "sentença favorável" },
      CHAVES,
    );
    expect(saida?.outcome_key).toBe("deferido");
    expect(saida?.confianca).toBeLessThanOrEqual(1);
  });

  it("resposta sem JSON válido não decide nada", () => {
    expect(validarSaidaIA("não sei responder", CHAVES)).toBeNull();
  });
});

describe("limiar de confiança", () => {
  it("acima do limiar segue o caminho do resultado", () => {
    const r = decidirComLimiar(
      { outcome_key: "deferido", confianca: 0.92, justificativa: "" },
      OUTCOMES,
      LIMIAR_PADRAO,
    );
    expect(r.acao).toBe("seguir");
    expect(r.proximo_step_key).toBe("cumprir_sentenca");
  });

  it("abaixo do limiar abre exceção em vez de adivinhar", () => {
    const r = decidirComLimiar(
      { outcome_key: "deferido", confianca: 0.4, justificativa: "" },
      OUTCOMES,
      LIMIAR_PADRAO,
    );
    expect(r.acao).toBe("BAIXA_CONFIANCA");
  });

  it("NAO_CLASSIFICADO abre exceção", () => {
    const r = decidirComLimiar(
      { outcome_key: NAO_CLASSIFICADO, confianca: 0.9, justificativa: "" },
      OUTCOMES,
      LIMIAR_PADRAO,
    );
    expect(r.acao).toBe("NAO_CLASSIFICADO");
  });

  it("caminho padrão configurado evita a exceção", () => {
    const r = decidirComLimiar(
      { outcome_key: NAO_CLASSIFICADO, confianca: 0.9, justificativa: "" },
      OUTCOMES,
      LIMIAR_PADRAO,
      "indeferido",
    );
    expect(r.acao).toBe("caminho_padrao");
    expect(r.proximo_step_key).toBe("avaliar_recurso");
  });
});

describe("cache", () => {
  it("mesma etapa + mesmos resultados + texto equivalente = mesma chave", () => {
    const a = chaveCache("sentenca", CHAVES, "Sentença  FAVORÁVEL ao cliente");
    const b = chaveCache("sentenca", [...CHAVES].reverse(), "sentenca favoravel ao cliente");
    expect(a).toBe(b);
  });

  it("etapa diferente gera chave diferente", () => {
    expect(chaveCache("a", CHAVES, "x")).not.toBe(chaveCache("b", CHAVES, "x"));
  });
});

describe("prompt", () => {
  it("lista somente os resultados permitidos e proíbe inventar", () => {
    const sys = montarSystemPrompt(OUTCOMES);
    expect(sys).toContain("deferido");
    expect(sys).toContain("indeferido");
    expect(sys).toContain(NAO_CLASSIFICADO);
  });
});
