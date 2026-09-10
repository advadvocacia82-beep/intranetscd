import { describe, it, expect } from "vitest";
import {
  campoVisivel,
  camposVisiveis,
  etapasVisiveis,
  linkVencido,
  cpfParcial,
  rotuloStatus,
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
    expect(erros.cpf).toContain("CPF inválido.");
    expect(erros.telefone).toContain("Telefone inválido.");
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
  it("cria os seis modelos pedidos", () => {
    expect(MODELOS_INICIAIS.map((m) => m.area)).toEqual([
      "geral",
      "inss",
      "banco",
      "familia",
      "trabalho",
      "outros",
    ]);
  });

  it("o Geral pergunta contato, assunto, processo, dados, documentos e confirmação", () => {
    const chaves = CAMPOS_GERAL.map((c) => c.chave);
    for (const c of [
      "nome",
      "telefone",
      "cidade",
      "assunto",
      "descricao",
      "foi_justica",
      "tem_data",
      "cpf",
      "nascimento",
      "documentos",
      "confirma_verdade",
    ]) {
      expect(chaves).toContain(c);
    }
  });

  it("o Geral tem seis etapas em ordem", () => {
    const etapas = [...new Set(CAMPOS_GERAL.map((c) => c.etapa))];
    expect(etapas).toEqual([1, 2, 3, 4, 5, 6]);
    expect(CAMPOS_GERAL.map((c) => c.ordem)).toEqual(CAMPOS_GERAL.map((_, i) => i));
  });

  it("mostra perguntas do INSS somente quando o assunto é INSS", () => {
    const inss = CAMPOS_GERAL.find((c) => c.chave === "inss_situacao")!;
    expect(campoVisivel(inss, { assunto: "Trabalho ou emprego" })).toBe(false);
    expect(campoVisivel(inss, { assunto: "INSS ou benefício" })).toBe(true);
  });

  it("os formulários por assunto reaproveitam o contato e já perguntam da área", () => {
    const banco = MODELOS_INICIAIS.find((m) => m.area === "banco")!;
    const chaves = banco.campos.map((c) => c.chave);
    expect(chaves).toContain("nome");
    expect(chaves).toContain("banco_nome");
    expect(chaves).not.toContain("assunto");
    expect(banco.campos.map((c) => c.ordem)).toEqual(banco.campos.map((_, i) => i));
  });

  it("todo campo nasce ativo e com etapa definida", () => {
    for (const m of MODELOS_INICIAIS) {
      for (const c of m.campos) {
        expect(c.ativo).toBe(true);
        expect(c.etapa).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("todo modelo tem chaves únicas", () => {
    for (const m of MODELOS_INICIAIS) {
      const chaves = m.campos.map((c) => c.chave);
      expect(new Set(chaves).size).toBe(chaves.length);
    }
  });
});

describe("etapas, perguntas desativadas e prazo do link", () => {
  it("agrupa por etapa e ignora perguntas desativadas", () => {
    const lista = [
      campo({ chave: "nome", etapa: 1, etapa_titulo: "Contato" }),
      campo({ chave: "antiga", etapa: 1, etapa_titulo: "Contato", ativo: false }),
      campo({ chave: "assunto", etapa: 2, etapa_titulo: "Assunto", ordem: 1 }),
    ];
    const etapas = etapasVisiveis(lista, {});
    expect(etapas.map((e) => e.titulo)).toEqual(["Contato", "Assunto"]);
    expect(etapas[0].campos.map((c) => c.chave)).toEqual(["nome"]);
  });

  it("valida somente as perguntas da etapa atual", () => {
    const lista = [
      campo({ chave: "nome", obrigatorio: true, etapa: 1 }),
      campo({ chave: "cidade", obrigatorio: true, etapa: 2 }),
    ];
    const erros = validarRespostas(lista, {}, {}, ["nome"]);
    expect(erros.nome).toBeTruthy();
    expect(erros.cidade).toBeUndefined();
  });

  it("reconhece link com prazo terminado", () => {
    expect(linkVencido(null)).toBe(false);
    expect(linkVencido(new Date(Date.now() + 86400000).toISOString())).toBe(false);
    expect(linkVencido(new Date(Date.now() - 86400000).toISOString())).toBe(true);
  });

  it("mostra o CPF apenas parcialmente", () => {
    expect(cpfParcial("529.982.247-25")).toContain("25");
    expect(cpfParcial("529.982.247-25")).not.toContain("982");
  });

  it("aceita os novos status de atendimento", () => {
    expect(podeMudarStatus("novo", "aguardando_documentos")).toBe(true);
    expect(podeMudarStatus("em_analise", "nao_atendido")).toBe(true);
    expect(rotuloStatus("documentacao_incompleta")).toBe("Aguardando documentos");
  });
});
