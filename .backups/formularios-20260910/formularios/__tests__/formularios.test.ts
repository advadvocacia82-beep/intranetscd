import { describe, it, expect } from "vitest";
import {
  campoVisivel,
  camposVisiveis,
  validarRespostas,
  validarArquivo,
  cpfValido,
  telefoneValido,
  podeMudarStatus,
  filtrarEnvioDrive,
  REGRAS_PADRAO,
  type CampoFormulario,
  type ArquivoResposta,
} from "../tipos";
import { MODELOS_INICIAIS, CAMPOS_GERAL } from "../modelos";

function campo(p: Partial<CampoFormulario> & { chave: string }): CampoFormulario {
  return {
    rotulo: p.chave,
    tipo: "texto",
    obrigatorio: false,
    ordem: 0,
    opcoes: [],
    condicao_valores: [],
    ...p,
  } as CampoFormulario;
}

describe("perguntas condicionais", () => {
  const numero = campo({
    chave: "processo_numero",
    condicao_chave: "tem_processo",
    condicao_valores: ["sim"],
  });

  it("esconde quando a condição não casa", () => {
    expect(campoVisivel(numero, { tem_processo: "nao" })).toBe(false);
  });

  it("mostra quando a condição casa", () => {
    expect(campoVisivel(numero, { tem_processo: "sim" })).toBe(true);
  });

  it("mostra campo sem condição", () => {
    expect(campoVisivel(campo({ chave: "nome" }), {})).toBe(true);
  });

  it("ordena e filtra pela ordem", () => {
    const lista = [campo({ chave: "b", ordem: 2 }), campo({ chave: "a", ordem: 1 })];
    expect(camposVisiveis(lista, {}).map((c) => c.chave)).toEqual(["a", "b"]);
  });
});

describe("validação de respostas", () => {
  const campos = [
    campo({ chave: "nome", obrigatorio: true }),
    campo({ chave: "cpf", tipo: "cpf", obrigatorio: true }),
    campo({ chave: "telefone", tipo: "telefone", obrigatorio: true }),
    campo({ chave: "documentos", tipo: "anexo", obrigatorio: true }),
    campo({
      chave: "processo_numero",
      obrigatorio: true,
      condicao_chave: "tem_processo",
      condicao_valores: ["sim"],
    }),
  ];

  it("acusa obrigatórios vazios", () => {
    const erros = validarRespostas(campos, {});
    expect(erros.nome).toBeTruthy();
    expect(erros.cpf).toBeTruthy();
    expect(erros.documentos).toBeTruthy();
    // campo condicional escondido não é exigido
    expect(erros.processo_numero).toBeUndefined();
  });

  it("exige o condicional quando visível", () => {
    const erros = validarRespostas(campos, { tem_processo: "sim" });
    expect(erros.processo_numero).toBeTruthy();
  });

  it("aceita preenchimento válido", () => {
    const erros = validarRespostas(
      campos,
      { nome: "Maria", cpf: "529.982.247-25", telefone: "(98) 98888-7777" },
      { documentos: 2 }
    );
    expect(Object.keys(erros)).toHaveLength(0);
  });

  it("acusa CPF e telefone inválidos", () => {
    const erros = validarRespostas(
      campos,
      { nome: "Maria", cpf: "111.111.111-11", telefone: "123" },
      { documentos: 1 }
    );
    expect(erros.cpf).toBe("CPF inválido.");
    expect(erros.telefone).toBe("Telefone inválido.");
  });

  it("valida CPF e telefone isoladamente", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224724")).toBe(false);
    expect(telefoneValido("98988887777")).toBe(true);
    expect(telefoneValido("989")).toBe(false);
  });
});

describe("regras de arquivo", () => {
  it("bloqueia formato não permitido", () => {
    const erro = validarArquivo({ name: "a.exe", type: "application/x-msdownload", size: 100 }, REGRAS_PADRAO);
    expect(erro).toContain("formato não permitido");
  });

  it("bloqueia arquivo maior que o limite", () => {
    const erro = validarArquivo(
      { name: "a.pdf", type: "application/pdf", size: 16 * 1024 * 1024 },
      REGRAS_PADRAO
    );
    expect(erro).toContain("maior que 15 MB");
  });

  it("aceita PDF e foto dentro do limite", () => {
    expect(validarArquivo({ name: "a.pdf", type: "application/pdf", size: 1000 }, REGRAS_PADRAO)).toBeNull();
    expect(validarArquivo({ name: "a.jpg", type: "image/jpeg", size: 1000 }, REGRAS_PADRAO)).toBeNull();
  });
});

describe("andamento do atendimento", () => {
  it("permite transições válidas", () => {
    expect(podeMudarStatus("novo", "em_analise")).toBe(true);
    expect(podeMudarStatus("aprovado", "convertido")).toBe(true);
  });

  it("bloqueia transições inválidas", () => {
    expect(podeMudarStatus("novo", "convertido")).toBe(false);
    expect(podeMudarStatus("novo", "novo")).toBe(false);
    expect(podeMudarStatus("convertido", "aprovado")).toBe(false);
  });
});

describe("anti-duplicação no envio ao Drive", () => {
  const arq = (id: string, nome: string, driveId: string | null = null): ArquivoResposta => ({
    id,
    nome,
    mime: "application/pdf",
    tamanho: 10,
    storage_path: `p/${id}`,
    drive_file_id: driveId,
    drive_folder_id: null,
    enviado_drive_em: null,
  });

  it("bloqueia arquivo já enviado antes", () => {
    const { enviar, duplicados } = filtrarEnvioDrive([arq("1", "rg.pdf", "drv1")], []);
    expect(enviar).toHaveLength(0);
    expect(duplicados[0].motivo).toContain("Já enviado");
  });

  it("bloqueia nome já existente na pasta", () => {
    const { enviar, duplicados } = filtrarEnvioDrive([arq("1", "RG.pdf")], ["rg.pdf"]);
    expect(enviar).toHaveLength(0);
    expect(duplicados).toHaveLength(1);
  });

  it("bloqueia repetidos dentro da mesma seleção", () => {
    const { enviar, duplicados } = filtrarEnvioDrive([arq("1", "rg.pdf"), arq("2", "rg.pdf")], []);
    expect(enviar).toHaveLength(1);
    expect(duplicados).toHaveLength(1);
  });

  it("libera arquivos novos", () => {
    const { enviar, duplicados } = filtrarEnvioDrive([arq("1", "rg.pdf")], ["cpf.pdf"]);
    expect(enviar).toHaveLength(1);
    expect(duplicados).toHaveLength(0);
  });
});

describe("modelos iniciais", () => {
  it("cria os cinco modelos", () => {
    expect(MODELOS_INICIAIS.map((m) => m.area)).toEqual([
      "geral",
      "previdenciario",
      "bancario",
      "familia",
      "trabalhista",
    ]);
  });

  it("o Geral pede todos os dados básicos e anexos", () => {
    const chaves = CAMPOS_GERAL.map((c) => c.chave);
    for (const c of [
      "nome",
      "cpf",
      "nascimento",
      "telefone",
      "cidade",
      "assunto",
      "resumo",
      "parte_contraria",
      "tem_processo",
      "prazo_audiencia",
      "documentos",
    ]) {
      expect(chaves).toContain(c);
    }
  });

  it("as áreas herdam o Geral e acrescentam perguntas próprias", () => {
    const prev = MODELOS_INICIAIS.find((m) => m.area === "previdenciario")!;
    const chaves = prev.campos.map((c) => c.chave);
    expect(chaves).toContain("nome");
    expect(chaves).toContain("prev_beneficio");
    expect(prev.campos.length).toBeGreaterThan(CAMPOS_GERAL.length);
    // ordem sem buracos e anexo geral por último
    expect(prev.campos.map((c) => c.ordem)).toEqual(prev.campos.map((_, i) => i));
    expect(prev.campos[prev.campos.length - 1].chave).toBe("documentos");
  });

  it("todo modelo tem chaves únicas", () => {
    for (const m of MODELOS_INICIAIS) {
      const chaves = m.campos.map((c) => c.chave);
      expect(new Set(chaves).size).toBe(chaves.length);
    }
  });
});
