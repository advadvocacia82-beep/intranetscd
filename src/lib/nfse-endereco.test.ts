import { describe, it, expect, vi } from "vitest";
// Nenhuma chamada real: o Asaas, o ADVBox, a consulta de CEP e o banco são simulados em memória.
vi.mock("../../supabase/functions/_shared/asaas-client.ts", () => ({ asaasFetch: vi.fn() }));
import {
  cep8, corpoParaAsaas, decidirAutomatico, ehErroDeEndereco, enderecoDoAdvbox, enderecoDoAsaas, escolherClienteAdvbox, faltando, mesclar,
  separarCidadeUf, separarNumero, clienteDoAdvbox, ENDERECO_VAZIO,
} from "../../supabase/functions/_shared/nfse-endereco-regras";
import { buscarSugestao, completarAutomatico, previaAutomatica, salvarEndereco, type DepsEndereco } from "../../supabase/functions/_shared/nfse-endereco";
import { pendenciaDeEndereco, podeTentarDeNovo, traduzirEvento } from "../../supabase/functions/_shared/nfse-regras";
import { processarNota, type Deps, type NotaNaFila } from "../../supabase/functions/_shared/nfse-baixa-manual";

const CPF = "12345678909";
const asaasSemEndereco = { id: "cus_1", name: "Maria da Silva", cpfCnpj: CPF, address: null, addressNumber: null, complement: null, province: null, postalCode: null, cityName: null, state: null };
const advbox = (extra: any = {}, raw: any = {}) => ({
  advbox_id: 77, name: "MARIA DA SILVA", cpf_digits: CPF, cnpj: null, document: CPF,
  raw: { street: "RUA ONZE DE MAIO, Nº 669", region: "CENTRO", city: "CARUTAPERA", state: "MA", postalcode: "65295-000", ...raw }, ...extra,
});

function cenario(o: { cliente?: any; porDoc?: any[]; cep?: any; put?: (body: any) => any } = {}) {
  let cliente = { ...(o.cliente ?? asaasSemEndereco) };
  const chamadas: { path: string; method: string; body: any }[] = [];
  const eventos: any[] = [];
  const d: DepsEndereco = {
    asaas: async (path, init) => {
      const body = init?.body ? JSON.parse(init.body) : null;
      chamadas.push({ path, method: init?.method ?? "GET", body });
      if (init?.method === "PUT") {
        const r = o.put?.(body);
        if (r) return r;
        cliente = { ...cliente, ...body, cityName: body.postalCode ? "Carutapera" : cliente.cityName, state: body.postalCode ? "MA" : cliente.state };
        return { ok: true, status: 200, data: cliente };
      }
      return { ok: true, status: 200, data: cliente };
    },
    advboxPorDocumento: vi.fn(async () => o.porDoc ?? [advbox()]),
    cep: vi.fn(async () => (o.cep === undefined ? { logradouro: "", bairro: "", cidade: "Carutapera", uf: "MA" } : o.cep)),
    evento: async (e) => { eventos.push(e); },
    guardarCliente: async () => undefined,
  };
  return { d, chamadas, eventos, puts: () => chamadas.filter((c) => c.method === "PUT") };
}

describe("Endereço — leitura do cadastro do ADVBox", () => {
  it("separa o número só quando ele está marcado", () => {
    expect(separarNumero("RUA COROADOS, Nº 180")).toEqual({ logradouro: "RUA COROADOS", numero: "180" });
    expect(separarNumero("RUA SANTOS DRUMOT, 22.")).toEqual({ logradouro: "RUA SANTOS DRUMOT", numero: "22" });
    expect(separarNumero("RUA JURANUNBIA Nº111")).toEqual({ logradouro: "RUA JURANUNBIA", numero: "111" });
    expect(separarNumero("TRAVESSA 15 DE NOVEMBRO, N° 5")).toEqual({ logradouro: "TRAVESSA 15 DE NOVEMBRO", numero: "5" });
    expect(separarNumero("RUA 12")).toEqual({ logradouro: "RUA 12", numero: "" });
    expect(separarNumero("RUA JOSÉ BONIFÁCIO QUADRA 9")).toEqual({ logradouro: "RUA JOSÉ BONIFÁCIO QUADRA 9", numero: "" });
  });
  it("reconhece S/N", () => {
    expect(separarNumero("TRAVESSA JADER DE OLIVEIRA, S/N")).toEqual({ logradouro: "TRAVESSA JADER DE OLIVEIRA", numero: "S/N" });
    expect(separarNumero("CAIXA D´AGUA S/N")).toEqual({ logradouro: "CAIXA D´AGUA", numero: "S/N" });
    expect(separarNumero("TV PROFESSORA XAVIER CASA, S/N.")).toEqual({ logradouro: "TV PROFESSORA XAVIER CASA", numero: "S/N" });
  });
  it("CEP sempre com 8 dígitos", () => {
    expect(cep8("65295-000")).toBe("65295000");
    expect(cep8("6529500")).toBe("");
    expect(cep8(null)).toBe("");
  });
  it("separa cidade e UF escritas juntas", () => {
    expect(separarCidadeUf("CARUTAPERA-MA", "")).toEqual({ cidade: "CARUTAPERA", uf: "MA" });
    expect(separarCidadeUf("CÂNDIDO MENDES", null)).toEqual({ cidade: "CÂNDIDO MENDES", uf: "" });
  });
  it("monta o endereço a partir do cadastro", () => {
    expect(enderecoDoAdvbox(advbox().raw)).toEqual({ logradouro: "RUA ONZE DE MAIO", numero: "669", complemento: "", bairro: "CENTRO", cep: "65295000", cidade: "CARUTAPERA", uf: "MA" });
  });
});

describe("Endereço — nunca apaga nem sobrescreve o Asaas", () => {
  const novo = enderecoDoAdvbox(advbox().raw);
  it("envia só os campos vazios do Asaas", () => {
    const atual = enderecoDoAsaas({ address: "Av. Brasil", addressNumber: "10", province: null, postalCode: null });
    const { body } = corpoParaAsaas(atual, mesclar(atual, novo));
    expect(body).toEqual({ province: "CENTRO", postalCode: "65295000" });
  });
  it("o que já está no Asaas vence o ADVBox", () => {
    const atual = enderecoDoAsaas({ address: "Av. Brasil", addressNumber: "10" });
    expect(mesclar(atual, novo)).toMatchObject({ logradouro: "Av. Brasil", numero: "10", bairro: "CENTRO" });
  });
  it("Asaas completo: nada a enviar", () => {
    const atual = enderecoDoAsaas({ address: "Av. Brasil", addressNumber: "10", complement: "Casa", province: "Centro", postalCode: "65295000", cityName: "Carutapera", state: "MA" });
    expect(faltando(atual)).toEqual([]);
    expect(corpoParaAsaas(atual, mesclar(atual, novo)).body).toEqual({});
  });
});

describe("Endereço — quem é o cliente no ADVBox (só pelo CPF/CNPJ)", () => {
  const a = clienteDoAdvbox(advbox());
  const semRua = clienteDoAdvbox(advbox({ advbox_id: 78 }, { street: "", region: "" }));
  it("um cadastro com o documento: é ele", () => expect(escolherClienteAdvbox([a])).toMatchObject({ advbox_id: 77 }));
  it("cadastros repetidos do mesmo documento: vale o mais completo e, em empate, o mais recente", () => {
    expect(escolherClienteAdvbox([semRua, a])).toMatchObject({ advbox_id: 77 });
    expect(escolherClienteAdvbox([a, { ...a, advbox_id: 80 }])).toMatchObject({ advbox_id: 80 });
  });
  it("ninguém encontrado", () => expect(escolherClienteAdvbox([])).toBeNull());
});

describe("Endereço — completa sozinho; atenção só quando realmente não dá", () => {
  const atual = { ...ENDERECO_VAZIO };
  const cli = (extra: any = {}, raw: any = {}) => clienteDoAdvbox(advbox(extra, raw));
  it("CPF igual e endereço completo: completa", () => {
    expect(decidirAutomatico({ documentoAsaas: "123.456.789-09", atual, cliente: cli() })).toMatchObject({ ok: true, semNumero: false, endereco: { numero: "669", cep: "65295000" } });
  });
  it("CPF/CNPJ não achado no ADVBox: precisa de atenção", () => {
    const r: any = decidirAutomatico({ documentoAsaas: CPF, atual, cliente: null });
    expect(r.ok).toBe(false); expect(r.detalhe).toMatch(/não foi encontrado no ADVBox/);
  });
  it("cadastro com outro documento (achado por nome) nunca preenche sozinho", () => {
    expect(decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({ cpf_digits: "99999999999", document: "99999999999" }) })).toMatchObject({ ok: false });
  });
  it("sem CPF no Asaas: precisa de atenção", () => {
    expect(decidirAutomatico({ documentoAsaas: null, atual, cliente: cli() })).toMatchObject({ ok: false });
  });
  it("falta só o número: usa S/N e completa", () => {
    expect(decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({}, { street: "RUA LUIS DOMINGUES" }) })).toMatchObject({ ok: true, semNumero: true, endereco: { logradouro: "RUA LUIS DOMINGUES", numero: "S/N" } });
    expect(decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({}, { street: "PRINCIPAL S/N" }) })).toMatchObject({ ok: true, semNumero: false, endereco: { numero: "S/N" } });
  });
  it("número que já está no Asaas não vira S/N", () => {
    expect(decidirAutomatico({ documentoAsaas: CPF, atual: { ...atual, numero: "45" }, cliente: cli({}, { street: "RUA LUIS DOMINGUES" }) })).toMatchObject({ ok: true, semNumero: false, endereco: { numero: "45" } });
  });
  it("falta a cidade: deduz pelo CEP (e o bairro/logradouro, se o CEP for de rua)", () => {
    expect(decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({}, { city: "", state: "" }), doCep: { cidade: "Carutapera", uf: "MA" } })).toMatchObject({ ok: true, endereco: { cidade: "Carutapera", uf: "MA" } });
    expect(decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({}, { region: "" }), doCep: { cidade: "Carutapera", uf: "MA", bairro: "Centro" } })).toMatchObject({ ok: true, endereco: { bairro: "Centro" } });
  });
  it("ADVBox sem endereço (sem rua, sem CEP válido ou sem bairro): precisa de atenção", () => {
    for (const raw of [{ street: "", region: "", postalcode: "", city: "", state: "" }, { postalcode: "6529" }, { region: "" }, { street: "" }]) {
      const r: any = decidirAutomatico({ documentoAsaas: CPF, atual, cliente: cli({}, raw), doCep: { cidade: "Carutapera", uf: "MA" } });
      expect(r.ok).toBe(false); expect(r.detalhe).toMatch(/ADVBox não tem o endereço completo/);
    }
  });
  it("o aviso é reconhecido como pendência de endereço", () => {
    const r: any = decidirAutomatico({ documentoAsaas: CPF, atual, cliente: null });
    expect(ehErroDeEndereco(r.motivo)).toBe(true);
    expect(ehErroDeEndereco("Já existe nota fiscal para esta cobrança.")).toBe(false);
  });
});

describe("Endereço — tela Conferir (só leitura) e quadro de digitar", () => {
  it("prévia: diz o que será completado sozinho, sem alterar nada no Asaas", async () => {
    const c = cenario();
    const p: any = await previaAutomatica("cus_1", c.d);
    expect(p).toMatchObject({ completo: false, ok: true });
    expect(p.mudancas.map((m: any) => m.campo)).toEqual(["Logradouro", "Número", "Bairro", "CEP", "Cidade"]);
    expect(c.puts()).toHaveLength(0); expect(c.eventos).toHaveLength(0);
  });
  it("prévia: endereço já completo não consulta o ADVBox; CPF fora do ADVBox devolve o motivo", async () => {
    const completo = cenario({ cliente: { ...asaasSemEndereco, address: "Rua A", addressNumber: "1", province: "Centro", postalCode: "65295000", cityName: "Carutapera" } });
    expect(await previaAutomatica("cus_1", completo.d)).toEqual({ completo: true });
    expect(completo.d.advboxPorDocumento).not.toHaveBeenCalled();
    const fora: any = await previaAutomatica("cus_1", cenario({ porDoc: [] }).d);
    expect(fora).toMatchObject({ completo: false, ok: false }); expect(fora.detalhe).toMatch(/não foi encontrado no ADVBox/);
  });
  it("quadro de digitar: ADVBox sem o cliente; ou com parte do endereço já preenchida", async () => {
    expect((await buscarSugestao("cus_1", cenario({ porDoc: [] }).d)).situacao).toBe("nao_encontrado");
    const parcial = await buscarSugestao("cus_1", cenario({ porDoc: [advbox({}, { postalcode: "" })], cep: null }).d);
    expect(parcial).toMatchObject({ situacao: "encontrado", advbox: { id: 77 }, sugestao: { logradouro: "RUA ONZE DE MAIO", numero: "669", cep: "" } });
    expect(parcial.detalhe).toMatch(/falta CEP/);
  });
  it("cadastro com outro CPF nunca aparece como sugestão", async () => {
    const c = cenario({ porDoc: [advbox({ cpf_digits: "99999999999", document: "99999999999" })] });
    expect((await buscarSugestao("cus_1", c.d)).situacao).toBe("nao_encontrado");
  });
  it("digitado: grava só o que falta e registra origem, quem e quando", async () => {
    const c = cenario({ cliente: { ...asaasSemEndereco, address: "Av. Brasil" } });
    const r = await salvarEndereco("cus_1", { logradouro: "OUTRA RUA", numero: "S/N", complemento: "", bairro: "Centro", cep: "65295-000", cidade: "", uf: "" },
      { origem: "advbox", advboxId: 77, userId: "u1", quem: "Sueli Dias", notaId: "n1" }, c.d);
    expect(r.ok).toBe(true);
    expect(c.puts()).toHaveLength(1);
    expect(c.puts()[0].body).toEqual({ addressNumber: "S/N", province: "Centro", postalCode: "65295000" }); // logradouro do Asaas não é tocado
    expect(c.eventos[0]).toMatchObject({ tipo: "ENDERECO_DO_ADVBOX", nota_id: "n1", user_id: "u1", detalhes: { customer: "cus_1", advbox_id: 77 } });
    expect(c.eventos[0].mensagem).toMatch(/veio do ADVBox; confirmado por Sueli Dias/);
    expect(traduzirEvento("ENDERECO_DO_ADVBOX")).toMatch(/ADVBox/);
  });
  it("endereço digitado fica registrado como digitado", async () => {
    const c = cenario();
    await salvarEndereco("cus_1", { logradouro: "Rua A", numero: "5", bairro: "Centro", cep: "65295000" }, { origem: "digitado", userId: "u1", quem: "Sueli Dias" }, c.d);
    expect(c.eventos[0]).toMatchObject({ tipo: "ENDERECO_DIGITADO" });
    expect(c.eventos[0].mensagem).toMatch(/digitado na intranet; confirmado por Sueli Dias/);
  });
  it("CEP com menos de 8 dígitos ou sem número: não grava nada", async () => {
    const c = cenario();
    expect(await salvarEndereco("cus_1", { logradouro: "Rua A", numero: "5", bairro: "Centro", cep: "6529" }, { origem: "digitado" }, c.d)).toMatchObject({ ok: false });
    expect(await salvarEndereco("cus_1", { logradouro: "Rua A", numero: "", bairro: "Centro", cep: "65295000" }, { origem: "digitado" }, c.d)).toMatchObject({ ok: false });
    expect(c.puts()).toHaveLength(0); expect(c.eventos).toHaveLength(0);
  });
  it("recusa do Asaas aparece em português e nada é registrado", async () => {
    const c = cenario({ put: () => ({ ok: false, status: 400, data: { errors: [{ description: "O CEP informado é inválido." }] } }) });
    const r: any = await salvarEndereco("cus_1", { logradouro: "Rua A", numero: "5", bairro: "Centro", cep: "65295000" }, { origem: "digitado" }, c.d);
    expect(r.ok).toBe(false); expect(r.erro).toMatch(/CEP informado é inválido/); expect(c.eventos).toHaveLength(0);
  });
});

describe("Endereço — emissão (manual e automática) completa sozinha, sem conferência", () => {
  it("CPF igual: completa o Asaas sozinha e registra no histórico que veio do ADVBox", async () => {
    const c = cenario();
    const r = await completarAutomatico("cus_1", { notaId: "n1" }, c.d);
    expect(r).toMatchObject({ ok: true, completou: true });
    expect(c.puts()[0].body).toEqual({ address: "RUA ONZE DE MAIO", addressNumber: "669", province: "CENTRO", postalCode: "65295000" });
    expect(c.eventos[0]).toMatchObject({ tipo: "ENDERECO_DO_ADVBOX", nota_id: "n1", detalhes: { automatico: true, advbox_id: 77 } });
    expect(c.eventos[0].mensagem).toMatch(/completado automaticamente/);
  });
  it("sem número no ADVBox: grava S/N e deixa isso escrito no histórico", async () => {
    const c = cenario({ porDoc: [advbox({}, { street: "RUA LUIS DOMINGUES" })] });
    expect(await completarAutomatico("cus_1", {}, c.d)).toMatchObject({ ok: true, completou: true });
    expect(c.puts()[0].body).toMatchObject({ address: "RUA LUIS DOMINGUES", addressNumber: "S/N" });
    expect(c.eventos[0].mensagem).toMatch(/sem número no ADVBox, usado "S\/N"/);
  });
  it("só os campos vazios do Asaas são enviados; o que já está lá não muda", async () => {
    const c = cenario({ cliente: { ...asaasSemEndereco, address: "Av. Brasil", addressNumber: "10" } });
    await completarAutomatico("cus_1", {}, c.d);
    expect(c.puts()[0].body).toEqual({ province: "CENTRO", postalCode: "65295000" });
  });
  it("endereço já completo: não consulta o ADVBox nem altera o Asaas", async () => {
    const c = cenario({ cliente: { ...asaasSemEndereco, address: "Rua A", addressNumber: "1", province: "Centro", postalCode: "65295000", cityName: "Carutapera" } });
    expect(await completarAutomatico("cus_1", {}, c.d)).toMatchObject({ ok: true, completou: false });
    expect(c.d.advboxPorDocumento).not.toHaveBeenCalled(); expect(c.puts()).toHaveLength(0);
  });
  it("CPF fora do ADVBox ou ADVBox sem endereço: não altera o Asaas e devolve o aviso", async () => {
    for (const o of [{ porDoc: [] }, { porDoc: [advbox({ cpf_digits: "99999999999", document: "99999999999" })] }, { porDoc: [advbox({}, { street: "", region: "", postalcode: "" })], cep: null }]) {
      const c = cenario(o);
      const r: any = await completarAutomatico("cus_1", {}, c.d);
      expect(r.ok).toBe(false); expect(ehErroDeEndereco(r.motivo)).toBe(true); expect(c.puts()).toHaveLength(0); expect(c.eventos).toHaveLength(0);
    }
  });
});

describe("Endereço — nota em 'Precisam de atenção'", () => {
  const aviso = "Endereço do cliente incompleto no Asaas. O cliente não foi encontrado no ADVBox.";
  it("mostra 'Completar endereço' e permite tentar de novo depois", () => {
    expect(pendenciaDeEndereco({ status: "FALHA_ENVIO", erro: aviso })).toBe(true);
    expect(pendenciaDeEndereco({ status: "AUTHORIZED", erro: null })).toBe(false);
    expect(podeTentarDeNovo({ origem: "automatica", status: "FALHA_ENVIO", erro: aviso, asaas_payment_id: "pay_1" })).toBe(true);
    expect(podeTentarDeNovo({ origem: "automatica", status: "FALHA_ENVIO", erro: "Outro motivo", asaas_payment_id: "pay_1" })).toBe(false);
    expect(podeTentarDeNovo({ origem: "manual", status: "FALHA_ENVIO", erro: aviso, asaas_payment_id: "pay_1" })).toBe(false);
    expect(podeTentarDeNovo({ origem: "baixa_manual", status: "FALHA_ENVIO" })).toBe(true);
  });
  it("baixa manual: endereço sem solução não emite e a nota vai para atenção", async () => {
    const linha: any = { status: "AGENDADA_BAIXA" };
    const emitir = vi.fn();
    const nota: NotaNaFila = { id: "n1", status: "AGENDADA_BAIXA", lancamento_id: null, asaas_payment_id: null, asaas_customer_id: "cus_1", customer_name: "Maria", valor: 100,
      descricao_servico: "Honorários", observacoes: null, municipal_service_code: "171401", municipal_service_id: null, municipal_service_name: null, impostos: {}, baixa_por: "u1", tentativas: 0 };
    const d: Deps = {
      asaas: async () => ({ ok: false, status: 500, data: null }), emitir, hoje: () => "2026-12-17",
      endereco: async () => ({ ok: false, motivo: aviso }),
      repo: {
        config: async () => ({ emissao_automatica: true, incluir_baixas_manuais: true }), lancamento: async () => null, clienteDoLancamento: async () => null,
        clienteAsaasPorDocumento: async () => null, mudarSeNaFila: async (_i, campos) => { Object.assign(linha, campos); return true; }, evento: async () => undefined,
      },
    };
    expect(await processarNota(nota, d)).toMatchObject({ acao: "falhou", motivo: aviso });
    expect(emitir).not.toHaveBeenCalled();
    expect(linha).toMatchObject({ status: "FALHA_ENVIO", erro: aviso, asaas_customer_id: "cus_1" });
  });
  it("baixa manual: endereço em ordem segue para a emissão", async () => {
    const emitir = vi.fn(async (_i: any, id: string) => ({ ok: true, nota_id: id }));
    const nota: any = { id: "n1", status: "AGENDADA_BAIXA", lancamento_id: null, asaas_payment_id: null, asaas_customer_id: "cus_1", valor: 100, tentativas: 0 };
    const d: any = { asaas: async () => ({ ok: true, status: 200, data: {} }), emitir, hoje: () => "2026-12-17", endereco: async () => ({ ok: true }),
      repo: { config: async () => ({ emissao_automatica: true, incluir_baixas_manuais: true }), mudarSeNaFila: async () => true, evento: async () => undefined } };
    expect((await processarNota(nota, d)).acao).toBe("emitida");
    expect(emitir).toHaveBeenCalledTimes(1);
  });
});
