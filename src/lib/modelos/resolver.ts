import {
  MESES,
  escaparHtml,
  formatarDataExtenso,
  formatarDocumento,
  formatarValor,
  paraData,
} from "./formatar";
import type {
  ContextoPreenchimento,
  RegistroContexto,
  ValorResolvido,
  Variavel,
} from "./types";

export const TABELA_CLIENTE = "advbox_clients";
export const TABELA_PROCESSO = "advbox_lawsuits";
export const TABELA_CLIENTE_COMPL = "doc_cliente_complemento";
export const TABELA_PROCESSO_COMPL = "doc_processo_complemento";
export const TABELA_ESCRITORIO = "escritorio_config";
export const TABELA_USUARIO = "profiles";

export const TABELAS_COMPLEMENTO = [TABELA_CLIENTE_COMPL, TABELA_PROCESSO_COMPL];

/**
 * Precedência do complemento: quando a advogada corrige um campo no
 * complemento, aquele valor passa a valer sempre — sem sobrescrever o dado
 * sincronizado do ADVBOX. Indexado pela chave da variável.
 */
export const COMPLEMENTO_POR_CHAVE: Record<string, { tabela: string; coluna: string }> = {
  cli_rg: { tabela: TABELA_CLIENTE_COMPL, coluna: "rg" },
  cli_nacionalidade: { tabela: TABELA_CLIENTE_COMPL, coluna: "nacionalidade" },
  cli_nome_mae: { tabela: TABELA_CLIENTE_COMPL, coluna: "nome_mae" },
  cli_estado_civil: { tabela: TABELA_CLIENTE_COMPL, coluna: "estado_civil" },
  cli_profissao: { tabela: TABELA_CLIENTE_COMPL, coluna: "profissao" },
  prc_tribunal: { tabela: TABELA_PROCESSO_COMPL, coluna: "tribunal" },
  prc_vara: { tabela: TABELA_PROCESSO_COMPL, coluna: "vara" },
  prc_comarca: { tabela: TABELA_PROCESSO_COMPL, coluna: "comarca" },
  prc_segmento_judiciario: { tabela: TABELA_PROCESSO_COMPL, coluna: "segmento_judiciario" },
  prc_processo_originario: { tabela: TABELA_PROCESSO_COMPL, coluna: "processo_originario" },
  prc_fatos_fundamentos: { tabela: TABELA_PROCESSO_COMPL, coluna: "fatos_fundamentos" },
  prc_honorarios: { tabela: TABELA_PROCESSO_COMPL, coluna: "honorarios" },
  prc_data_transito: { tabela: TABELA_PROCESSO_COMPL, coluna: "data_transito" },
  prc_data_arquivamento: { tabela: TABELA_PROCESSO_COMPL, coluna: "data_arquivamento" },
};


function limpar(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "object") return "";
  const s = String(valor).trim();
  if (!s || s === "null" || s === "undefined" || s === "NaN") return "";
  return s;
}

/**
 * Lê UMA coluna exatamente como gravada em doc_variaveis.origem_coluna.
 * Aceita caminho em coluna JSON no formato `raw->>'chave'` (ou `raw->'a'->>'b'`).
 */
export function lerColuna(registro: RegistroContexto | undefined, coluna: string): string {
  if (!registro || !coluna) return "";
  const cru = coluna.trim();

  if (cru.includes("->")) {
    const partes = cru.split(/->>?/).map((p) => p.trim().replace(/^'|'$/g, ""));
    let atual: unknown = registro[partes[0]];
    for (const chave of partes.slice(1)) {
      if (atual === null || atual === undefined) return "";
      if (typeof atual !== "object") return "";
      atual = (atual as Record<string, unknown>)[chave];
    }
    return limpar(atual);
  }

  return limpar(registro[cru]);
}

function juntar(partes: Array<string | undefined>, sep = ", "): string {
  return partes.map((p) => (p ?? "").trim()).filter(Boolean).join(sep);
}

function complementoCliente(ctx: ContextoPreenchimento) {
  return ctx.registros[TABELA_CLIENTE_COMPL];
}

/** Endereço do cliente montado a partir do JSON bruto do ADVBOX. */
function enderecoCliente(ctx: ContextoPreenchimento): string {
  const reg = ctx.registros[TABELA_CLIENTE];
  if (!reg) return "";
  const rua = lerColuna(reg, "raw->>'street'");
  const numero = lerColuna(reg, "raw->>'number'");
  const bairro = lerColuna(reg, "raw->>'region'");
  const cidade = lerColuna(reg, "raw->>'city'");
  const uf = lerColuna(reg, "raw->>'state'");
  const cep = lerColuna(reg, "raw->>'postalcode'");
  const cidadeUf = uf ? juntar([cidade, uf], "/") : cidade;
  return juntar([
    juntar([rua, numero ? `nº ${numero}` : ""]),
    bairro,
    cidadeUf,
    cep ? `CEP ${cep}` : "",
  ]);
}

function enderecoRepresentante(ctx: ContextoPreenchimento): string {
  const reg = complementoCliente(ctx);
  if (!reg) return "";
  const cidade = lerColuna(reg, "representante_cidade");
  const uf = lerColuna(reg, "representante_uf");
  const cidadeUf = uf ? juntar([cidade, uf], "/") : cidade;
  const cep = lerColuna(reg, "representante_cep");
  return juntar([
    lerColuna(reg, "representante_endereco"),
    cidadeUf,
    lerColuna(reg, "representante_pais"),
    cep ? `CEP ${cep}` : "",
  ]);
}

function enderecoEscritorio(ctx: ContextoPreenchimento): string {
  const reg = ctx.registros[TABELA_ESCRITORIO];
  if (!reg) return "";
  const cidade = lerColuna(reg, "cidade");
  const uf = lerColuna(reg, "uf");
  const cidadeUf = uf ? juntar([cidade, uf], "/") : cidade;
  return juntar([lerColuna(reg, "endereco"), cidadeUf]);
}

function cidadeUfEscritorio(ctx: ContextoPreenchimento): string {
  const reg = ctx.registros[TABELA_ESCRITORIO];
  if (!reg) return "";
  const cidade = lerColuna(reg, "cidade");
  const uf = lerColuna(reg, "uf");
  if (!cidade) return uf;
  return uf ? `${cidade}/${uf}` : cidade;
}

function nomeCliente(ctx: ContextoPreenchimento): string {
  return lerColuna(ctx.registros[TABELA_CLIENTE], "name");
}

function cpfCnpjCliente(ctx: ContextoPreenchimento): string {
  const reg = ctx.registros[TABELA_CLIENTE];
  return lerColuna(reg, "cpf") || lerColuna(reg, "cnpj") || lerColuna(reg, "document");
}

function nascimentoCliente(ctx: ContextoPreenchimento): string {
  return lerColuna(ctx.registros[TABELA_CLIENTE], "raw->>'birthdate'");
}

function idadeCliente(ctx: ContextoPreenchimento): string {
  const d = paraData(nascimentoCliente(ctx));
  if (!d) return "";
  const hoje = new Date();
  let anos = hoje.getFullYear() - d.getFullYear();
  const m = hoje.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < d.getDate())) anos--;
  if (anos < 0 || anos > 130) return "";
  return String(anos);
}

/** Campo do cliente com precedência do complemento. */
function campoCliente(ctx: ContextoPreenchimento, compl: string, advbox: string): string {
  return lerColuna(complementoCliente(ctx), compl) || lerColuna(ctx.registros[TABELA_CLIENTE], advbox);
}

/**
 * Parágrafo forense de qualificação.
 *
 * Campos que a qualificação exige e o cadastro não tem saem como o marcador
 * `[[Rótulo]]` dentro do texto, em vez de desaparecerem em silêncio: o motor de
 * preenchimento converte esses resíduos em marcador vazio destacado e em
 * pendência de "Cadastro incompleto". É o que evita assinar procuração com
 * qualificação pela metade.
 */
function qualificacaoCliente(ctx: ContextoPreenchimento): string {
  const nome = nomeCliente(ctx);
  if (!nome) return "";
  const partes: string[] = [];

  const nacionalidade = lerColuna(complementoCliente(ctx), "nacionalidade");
  partes.push(nacionalidade || "[[Nacionalidade do cliente]]");

  const estadoCivil = campoCliente(ctx, "estado_civil", "raw->>'civil_status'");
  if (estadoCivil) partes.push(estadoCivil);
  const profissao = campoCliente(ctx, "profissao", "raw->>'occupation'");
  if (profissao) partes.push(profissao);

  const rg = lerColuna(complementoCliente(ctx), "rg");
  partes.push(`portador do RG nº ${rg || "[[RG do cliente]]"}`);

  const doc = cpfCnpjCliente(ctx);
  if (doc) {
    const digitos = doc.replace(/\D/g, "");
    const rotulo = digitos.length === 14 ? "CNPJ" : "CPF";
    partes.push(`inscrito no ${rotulo} sob o nº ${formatarDocumento(doc)}`);
  } else {
    partes.push("inscrito no CPF sob o nº [[CPF/CNPJ do cliente]]");
  }

  const endereco = enderecoCliente(ctx);
  partes.push(`residente e domiciliado na ${endereco || "[[Endereço do cliente]]"}`);

  /**
   * Fase 2 / bloco_rich: o nome próprio já sai em <strong> na ORIGEM da
   * montagem — nunca por busca de palavra no texto pronto — e o restante da
   * qualificação fica em texto normal, como manda o padrão forense.
   */
  return `<strong>${escaparHtml(nome.toUpperCase())}</strong>, ${partes.join(", ")}`;
}


/** Parte contrária: itens de raw->'customers' com origin = 'PARTE CONTRÁRIA'. */
function parteContraria(ctx: ContextoPreenchimento): string {
  const reg = ctx.registros[TABELA_PROCESSO];
  const raw = reg?.raw as Record<string, unknown> | undefined;
  const lista = Array.isArray(raw?.customers) ? (raw!.customers as Record<string, unknown>[]) : [];
  const nomes = lista
    .filter((c) => limpar(c.origin).toUpperCase() === "PARTE CONTRÁRIA")
    .map((c) => limpar(c.name))
    .filter(Boolean);
  return nomes.join(" e ");
}

function anoAjuizamento(ctx: ContextoPreenchimento): string {
  const d = paraData(lerColuna(ctx.registros[TABELA_PROCESSO], "distribuicao_at"));
  return d ? String(d.getFullYear()) : "";
}

/** Tribunal: complemento primeiro, depois a coluna court do ADVBOX. */
function tribunalProcesso(ctx: ContextoPreenchimento): string {
  return (
    lerColuna(ctx.registros[TABELA_PROCESSO_COMPL], "tribunal") ||
    lerColuna(ctx.registros[TABELA_PROCESSO], "court")
  );
}

/** "NOME, advogado(a), inscrito(a) na OAB nº X" para cada advogado do escritório. */
function qualificacaoAdvogados(ctx: ContextoPreenchimento): string {
  const advogados = ctx.advogados ?? [];
  const linhas = advogados
    .map((a) => {
      const nome = lerColuna(a, "full_name");
      if (!nome) return "";
      const oab = lerColuna(a, "oab");
      const nomeForte = `<strong>${escaparHtml(nome.toUpperCase())}</strong>`;
      return oab
        ? `${nomeForte}, advogado(a), inscrito(a) na OAB nº ${oab}`
        : `${nomeForte}, advogado(a)`;
    })
    .filter(Boolean);
  return linhas.join("; ");
}

/** Avalia expressões do catálogo (origem_expressao). */
function avaliarExpressao(expressao: string, ctx: ContextoPreenchimento): string {
  const agora = new Date();
  switch (expressao) {
    case "cliente.primeiro_nome":
      return nomeCliente(ctx).split(/\s+/)[0] ?? "";
    case "cliente.sobrenome":
      return nomeCliente(ctx).split(/\s+/).slice(1).join(" ");
    case "cliente.cpf_cnpj":
      return cpfCnpjCliente(ctx);
    case "cliente.endereco":
      return enderecoCliente(ctx);
    case "cliente.idade":
      return idadeCliente(ctx);
    case "cliente.qualificacao":
      return qualificacaoCliente(ctx);
    case "representante.endereco":
      return enderecoRepresentante(ctx);
    case "processo.ano_ajuizamento":
      return anoAjuizamento(ctx);
    case "processo.parte_contraria":
      return parteContraria(ctx);
    case "processo.tribunal":
      return tribunalProcesso(ctx);
    case "escritorio.endereco":
      return enderecoEscritorio(ctx);
    case "escritorio.cidade_uf":
      return cidadeUfEscritorio(ctx);
    case "escritorio.gestores":
    case "escritorio.outorgados":
      return qualificacaoAdvogados(ctx);
    // Datas devolvem valor CRU (ISO/número). A formatação é do formatarValor.
    case "data.hoje":
    case "data.hoje_extenso":
      return agora.toISOString();
    case "data.dia":
      return String(agora.getDate());
    case "data.mes":
      return MESES[agora.getMonth()];
    case "data.ano":
      return String(agora.getFullYear());
    case "data.cidade_data": {
      const cidade = cidadeUfEscritorio(ctx);
      const data = formatarDataExtenso(agora);
      return cidade ? `${cidade}, ${data}` : data;
    }
    default:
      return "";
  }
}

/**
 * Resolução única e sem adivinhação:
 * 1) origem_expressao  → avalia a expressão;
 * 2) complemento       → coluna do complemento correspondente à variável;
 * 3) origem_tabela/coluna → lê exatamente essa coluna;
 * 4) vazio             → pendência com motivo identificável.
 */
export function resolverDetalhado(
  variavel: Variavel,
  contexto: ContextoPreenchimento
): ValorResolvido {
  if (variavel.origem_expressao) {
    const cru = avaliarExpressao(variavel.origem_expressao, contexto);
    return {
      valor: cru ? formatarValor(cru, variavel.formato) : "",
      origem: cru ? "expressao" : "vazio",
      mapeada: true,
    };
  }

  const compl = COMPLEMENTO_POR_CHAVE[variavel.chave];
  if (compl && compl.tabela !== variavel.origem_tabela) {
    const cru = lerColuna(contexto.registros[compl.tabela], compl.coluna);
    if (cru) {
      return { valor: formatarValor(cru, variavel.formato), origem: "complemento", mapeada: true };
    }
  }

  if (variavel.origem_tabela && variavel.origem_coluna) {
    const cru = lerColuna(contexto.registros[variavel.origem_tabela], variavel.origem_coluna);
    const ehComplemento = TABELAS_COMPLEMENTO.includes(variavel.origem_tabela);
    return {
      valor: cru ? formatarValor(cru, variavel.formato) : "",
      origem: cru ? (ehComplemento ? "complemento" : "cadastro") : "vazio",
      mapeada: true,
    };
  }

  // Variável automática cadastrada SEM origem no catálogo (caso das básicas criadas pela migração inicial):
  // usa a origem padrão conhecida em vez de deixar o documento sempre com pendência.
  const padrao = ORIGEM_PADRAO[variavel.chave];
  if (padrao) {
    const cru = "expressao" in padrao
      ? avaliarExpressao(padrao.expressao, contexto)
      : lerColuna(contexto.registros[padrao.tabela], padrao.coluna);
    return {
      valor: cru ? formatarValor(cru, variavel.formato) : "",
      origem: cru ? ("expressao" in padrao ? "expressao" : "cadastro") : "vazio",
      mapeada: true,
    };
  }

  return { valor: "", origem: "vazio", mapeada: false };
}

type OrigemPadrao = { expressao: string } | { tabela: string; coluna: string };

/**
 * Origem padrão das variáveis automáticas do catálogo inicial. Só é usada quando a variável está sem
 * origem_expressao e sem origem_tabela/coluna no banco — um mapeamento feito na tela de Variáveis sempre vence.
 */
export const ORIGEM_PADRAO: Record<string, OrigemPadrao> = {
  cli_nome_completo: { tabela: TABELA_CLIENTE, coluna: "name" },
  cli_primeiro_nome: { expressao: "cliente.primeiro_nome" },
  cli_sobrenome: { expressao: "cliente.sobrenome" },
  cli_qualificacao: { expressao: "cliente.qualificacao" },
  cli_cpf_cnpj: { expressao: "cliente.cpf_cnpj" },
  cli_endereco: { expressao: "cliente.endereco" },
  cli_idade: { expressao: "cliente.idade" },
  cli_email: { tabela: TABELA_CLIENTE, coluna: "email" },
  cli_celular: { tabela: TABELA_CLIENTE, coluna: "phone" },
  cli_telefone: { tabela: TABELA_CLIENTE, coluna: "phone" },
  cli_cidade: { tabela: TABELA_CLIENTE, coluna: "raw->>'city'" },
  cli_uf: { tabela: TABELA_CLIENTE, coluna: "raw->>'state'" },
  rep_endereco: { expressao: "representante.endereco" },
  prc_numero_cnj: { tabela: TABELA_PROCESSO, coluna: "number" },
  prc_tribunal: { expressao: "processo.tribunal" },
  prc_parte_contraria: { expressao: "processo.parte_contraria" },
  prc_ano_ajuizamento: { expressao: "processo.ano_ajuizamento" },
  prc_fase: { tabela: TABELA_PROCESSO, coluna: "phase" },
  prc_responsavel: { tabela: TABELA_PROCESSO, coluna: "responsible_name" },
  prc_valor_causa: { tabela: TABELA_PROCESSO, coluna: "value" },
  esc_razao_social: { tabela: TABELA_ESCRITORIO, coluna: "razao_social" },
  esc_nome_fantasia: { tabela: TABELA_ESCRITORIO, coluna: "nome_fantasia" },
  esc_cnpj: { tabela: TABELA_ESCRITORIO, coluna: "cnpj" },
  esc_endereco: { expressao: "escritorio.endereco" },
  esc_cidade: { tabela: TABELA_ESCRITORIO, coluna: "cidade" },
  esc_uf: { tabela: TABELA_ESCRITORIO, coluna: "uf" },
  esc_celular: { tabela: TABELA_ESCRITORIO, coluna: "celular" },
  esc_telefone: { tabela: TABELA_ESCRITORIO, coluna: "telefone" },
  esc_email: { tabela: TABELA_ESCRITORIO, coluna: "email" },
  esc_site: { tabela: TABELA_ESCRITORIO, coluna: "site" },
  esc_cidade_uf: { expressao: "escritorio.cidade_uf" },
  esc_gestores: { expressao: "escritorio.gestores" },
  esc_outorgados: { expressao: "escritorio.outorgados" },
  usr_nome: { tabela: TABELA_USUARIO, coluna: "full_name" },
  usr_cpf: { tabela: TABELA_USUARIO, coluna: "cpf" },
  usr_rg: { tabela: TABELA_USUARIO, coluna: "rg" },
  usr_oab: { tabela: TABELA_USUARIO, coluna: "oab" },
};

/** Valor final formatado (string vazia quando não há dado). */
export function resolverVariavel(variavel: Variavel, contexto: ContextoPreenchimento): string {
  return resolverDetalhado(variavel, contexto).valor;
}
