import {
  MESES,
  formatarData,
  formatarDataExtenso,
  formatarDocumento,
  formatarValor,
  paraData,
} from "./formatar";
import type { ContextoPreenchimento, RegistroContexto, Variavel } from "./types";

type GrupoContexto = "cliente" | "representante" | "processo" | "escritorio" | "usuario";

const GRUPOS: Record<string, GrupoContexto> = {
  cliente: "cliente",
  representante: "representante",
  processo: "processo",
  escritorio: "escritorio",
  usuario: "usuario",
};

/** Sinônimos de coluna aceitos por campo lógico (cadastros vêm do ADVBOX e do Supabase). */
const SINONIMOS: Record<string, string[]> = {
  nome: ["nome", "name", "nome_completo", "full_name", "razao_social", "cliente_nome"],
  cpf_cnpj: ["cpf_cnpj", "cpf", "cnpj", "documento", "document", "cpfcnpj"],
  rg: ["rg", "identidade"],
  orgao_emissor: ["orgao_emissor", "orgao_expedidor", "rg_orgao"],
  nacionalidade: ["nacionalidade", "nationality"],
  estado_civil: ["estado_civil", "marital_status"],
  profissao: ["profissao", "ocupacao", "profession"],
  logradouro: ["logradouro", "endereco", "rua", "address", "street"],
  numero: ["numero", "numero_endereco", "number"],
  complemento: ["complemento", "complement"],
  bairro: ["bairro", "neighborhood", "district"],
  cidade: ["cidade", "municipio", "city", "localidade"],
  uf: ["uf", "estado", "state"],
  cep: ["cep", "zipcode", "zip_code", "postal_code"],
  data_nascimento: ["data_nascimento", "nascimento", "birth_date", "birthdate", "dt_nascimento"],
  telefone: ["telefone", "fone", "phone", "phone_number"],
  celular: ["celular", "cell_phone", "mobile", "whatsapp"],
  email: ["email", "e_mail", "mail"],
  numero_cnj: ["numero_cnj", "cnj", "numero_processo", "process_number", "numero"],
  valor_causa: ["valor_causa", "valor_da_causa", "valor"],
  valor_honorarios: ["valor_honorarios", "honorarios", "valor_dos_honorarios"],
  cnpj: ["cnpj", "cpf_cnpj", "documento"],
};

function bruto(registro: RegistroContexto | undefined, campo: string): string {
  if (!registro) return "";
  const candidatos = SINONIMOS[campo] ?? [campo];
  for (const nome of [campo, ...candidatos]) {
    const valor = registro[nome];
    if (valor === null || valor === undefined) continue;
    const s = String(valor).trim();
    if (!s || s === "null" || s === "undefined" || s === "NaN") continue;
    return s;
  }
  return "";
}

function juntar(partes: Array<string | undefined>, sep = ", "): string {
  return partes.map((p) => (p ?? "").trim()).filter(Boolean).join(sep);
}

function enderecoDe(reg: RegistroContexto | undefined): string {
  if (!reg) return "";
  const logradouro = bruto(reg, "logradouro");
  const numero = bruto(reg, "numero");
  const linha1 = juntar([logradouro, numero ? `nº ${numero}` : ""]);
  const cidade = bruto(reg, "cidade");
  const uf = bruto(reg, "uf");
  const cidadeUf = uf ? juntar([cidade, uf], "/") : cidade;
  const cep = bruto(reg, "cep");
  return juntar([linha1, bruto(reg, "complemento"), bruto(reg, "bairro"), cidadeUf, cep ? `CEP ${cep}` : ""]);
}

function cidadeUfDe(reg: RegistroContexto | undefined): string {
  if (!reg) return "";
  const cidade = bruto(reg, "cidade");
  const uf = bruto(reg, "uf");
  if (!cidade) return uf;
  return uf ? `${cidade}/${uf}` : cidade;
}

function idadeDe(reg: RegistroContexto | undefined): string {
  const d = paraData(bruto(reg, "data_nascimento"));
  if (!d) return "";
  const hoje = new Date();
  let anos = hoje.getFullYear() - d.getFullYear();
  const m = hoje.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < d.getDate())) anos--;
  if (anos < 0 || anos > 130) return "";
  return String(anos);
}

/** Parágrafo forense de qualificação, pulando campos vazios sem vírgula solta. */
function qualificacaoDe(reg: RegistroContexto | undefined): string {
  if (!reg) return "";
  const nome = bruto(reg, "nome");
  if (!nome) return "";
  const partes: string[] = [];
  const nacionalidade = bruto(reg, "nacionalidade");
  if (nacionalidade) partes.push(nacionalidade);
  const estadoCivil = bruto(reg, "estado_civil");
  if (estadoCivil) partes.push(estadoCivil);
  const profissao = bruto(reg, "profissao");
  if (profissao) partes.push(profissao);

  const rg = bruto(reg, "rg");
  if (rg) {
    const orgao = bruto(reg, "orgao_emissor");
    partes.push(`portador do RG nº ${rg}${orgao ? `/${orgao}` : ""}`);
  }
  const doc = bruto(reg, "cpf_cnpj");
  if (doc) {
    const digitos = doc.replace(/\D/g, "");
    const rotulo = digitos.length === 14 ? "CNPJ" : "CPF";
    partes.push(`inscrito no ${rotulo} sob o nº ${formatarDocumento(doc)}`);
  }
  const endereco = enderecoDe(reg);
  if (endereco) partes.push(`residente e domiciliado na ${endereco}`);

  return partes.length ? `${nome.toUpperCase()}, ${partes.join(", ")}` : nome.toUpperCase();
}

/** Avalia expressões compostas do catálogo (origem_expressao). */
function avaliarExpressao(expressao: string, ctx: ContextoPreenchimento): string {
  const agora = new Date();
  switch (expressao) {
    case "cliente.qualificacao":
      return qualificacaoDe(ctx.cliente);
    case "representante.qualificacao":
      return qualificacaoDe(ctx.representante);
    case "cliente.endereco":
      return enderecoDe(ctx.cliente);
    case "representante.endereco":
      return enderecoDe(ctx.representante);
    case "escritorio.endereco":
      return enderecoDe(ctx.escritorio);
    case "cliente.cidade_uf":
      return cidadeUfDe(ctx.cliente);
    case "escritorio.cidade_uf":
      return cidadeUfDe(ctx.escritorio);
    case "cliente.idade":
      return idadeDe(ctx.cliente);
    case "cliente.primeiro_nome":
      return bruto(ctx.cliente, "nome").split(/\s+/)[0] ?? "";
    case "data.hoje":
      return formatarData(agora);
    case "data.hoje_extenso":
      return formatarDataExtenso(agora);
    case "data.dia":
      return String(agora.getDate()).padStart(2, "0");
    case "data.mes":
      return MESES[agora.getMonth()];
    case "data.ano":
      return String(agora.getFullYear());
    case "data.hora":
      return agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    case "data.cidade_data": {
      const cidade = cidadeUfDe(ctx.escritorio);
      const data = formatarDataExtenso(agora);
      return cidade ? `${cidade}, ${data}` : data;
    }
    default:
      return "";
  }
}

/** Valor bruto de uma variável simples, por origem_tabela/coluna ou pela chave. */
function valorBruto(variavel: Variavel, ctx: ContextoPreenchimento): string {
  const [prefixo, ...resto] = variavel.chave.split(".");
  const grupo = GRUPOS[variavel.origem_tabela ?? prefixo] ?? GRUPOS[prefixo];
  if (!grupo) return "";
  const campo = variavel.origem_coluna ?? resto.join(".") ?? "";
  if (!campo) return "";
  return bruto(ctx[grupo], campo);
}

/** Valor final, já formatado (string vazia quando não há dado). */
export function resolverVariavel(variavel: Variavel, contexto: ContextoPreenchimento): string {
  const cru = variavel.origem_expressao
    ? avaliarExpressao(variavel.origem_expressao, contexto)
    : valorBruto(variavel, contexto);
  if (!cru) return "";
  // Expressões já vêm prontas em pt-BR; passam pelo escape do formato.
  const formato = variavel.origem_expressao ? (variavel.formato === "bloco" ? "bloco" : "texto") : variavel.formato;
  return formatarValor(cru, formato);
}

export { enderecoDe, cidadeUfDe, idadeDe, qualificacaoDe };
