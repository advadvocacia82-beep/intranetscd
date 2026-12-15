import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  podeGerarPix, botaoPixHabilitado, traduzirErroPix, MSG_SEM_CHAVE_PIX, valorAtualizado, valorDoCopiaECola,
  chaveEnvioPix, montarMensagemPix, validadeBR, validadeParaBanco, podeEnviarPix,
} from "../../supabase/functions/_shared/pix-regras";
import { gerarPixDaCobranca, enfileirarPixWhatsApp, pixAindaPodeSerEnviado, type DepsPix } from "../../supabase/functions/_shared/pix-cobranca";

// PNG 1x1 válido (nenhuma chamada real ao Asaas nem à Z-API nestes testes).
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PAYLOAD = "00020126580014br.gov.bcb.pix0136abc5204000053039865802BR5903ScD6008SAO LUIS62070503***6304ABCD";

/** Banco de mentira: guarda o que foi gravado e simula a chave única da fila. */
function bancoFalso(o: { charge?: any; cliente?: any; fila?: any[] } = {}) {
  const fila: any[] = o.fila ?? [];
  const updates: any[] = [];
  const tabela = (nome: string) => {
    const q: any = {
      select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: nome === "asaas_charges" ? o.charge ?? null : nome === "asaas_customers" ? o.cliente ?? null : null }),
      update: (v: any) => {
        if (nome === "whatsapp_send_queue") {
          const f: Record<string, unknown> = {};
          const u: any = { eq: (c: string, val: unknown) => { f[c] = val; return u; }, select: async () => {
            const alvo = fila.filter((x) => Object.entries(f).every(([c, val]) => x[c] === val));
            alvo.forEach((x) => Object.assign(x, v)); return { data: alvo.map((x) => ({ id: 1 })) };
          } };
          return u;
        }
        updates.push({ nome, v }); return { eq: async () => ({ error: null }) };
      },
      insert: async (v: any) => {
        if (fila.some((f) => f.dedupe_key === v.dedupe_key && f.status !== "cancelled")) return { error: { code: "23505" } };
        fila.push({ status: "pending", ...v }); return { error: null };
      },
    };
    return q;
  };
  return { from: tabela, fila, updates };
}

const pagamento = (extra: Record<string, unknown> = {}) => ({
  id: "pay_1", status: "PENDING", billingType: "BOLETO", value: 100, dueDate: "2026-12-20", customer: "cus_1",
  description: "Honorários", bankSlipUrl: "https://www.asaas.com/b/pdf/1", ...extra,
});
function deps(extra: Partial<DepsPix> = {}): DepsPix & { buscarQr: ReturnType<typeof vi.fn>; buscarPayment: ReturnType<typeof vi.fn> } {
  return {
    buscarPayment: vi.fn(async () => pagamento()),
    buscarQr: vi.fn(async () => ({ ok: true, http: 200, payload: PAYLOAD, encodedImage: PNG, expirationDate: "2026-12-21 23:59:59" })),
    hoje: () => "2026-12-15",
    agora: () => new Date("2026-12-15T20:00:00Z"),
    ...extra,
  } as any;
}
const cliente = { name: "Maria da Silva", mobile_phone: "98991234567", phone: null };

describe("Pix — quais cobranças podem gerar", () => {
  it("libera cobrança pendente e vencida, inclusive boleto", () => {
    expect(podeGerarPix("PENDING").pode).toBe(true);
    expect(podeGerarPix("OVERDUE").pode).toBe(true);
  });
  it("bloqueia cobrança paga ou cancelada", () => {
    for (const s of ["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]) expect(podeGerarPix(s).codigo).toBe("COBRANCA_PAGA");
    expect(podeGerarPix("DELETED").pode).toBe(false);
    expect(podeGerarPix("PENDING", true).codigo).toBe("COBRANCA_CANCELADA");
    expect(podeGerarPix("REFUNDED").pode).toBe(false);
  });
  it("o botão fica desabilitado para lançamento pago, recebido ou cancelado", () => {
    expect(botaoPixHabilitado("recebido").pode).toBe(false);
    expect(botaoPixHabilitado("pago").pode).toBe(false);
    expect(botaoPixHabilitado("cancelado").pode).toBe(false);
    expect(botaoPixHabilitado("pendente").pode).toBe(true);
    expect(botaoPixHabilitado("atrasado").pode).toBe(true);
    expect(botaoPixHabilitado(null).pode).toBe(true);
  });
});

describe("Pix — recusa do Asaas em português", () => {
  it("falta de chave Pix mostra a orientação de cadastrar a chave", () => {
    const t = traduzirErroPix(400, { errors: [{ code: "invalid_action", description: "Não há nenhuma chave Pix cadastrada." }] });
    expect(t.codigo).toBe("SEM_CHAVE_PIX");
    expect(t.mensagem).toBe("Cadastre uma chave Pix no Asaas (Pix → Minhas chaves) para gerar Pix nas cobranças.");
    expect(MSG_SEM_CHAVE_PIX).toBe(t.mensagem);
  });
  it("mostra o motivo informado pelo Asaas", () => {
    expect(traduzirErroPix(400, { errors: [{ description: "Cobrança não permite Pix." }] }).mensagem).toContain("Cobrança não permite Pix.");
  });
  it("sem motivo, explica em português", () => {
    expect(traduzirErroPix(500, null).mensagem).toMatch(/fora do ar/);
    expect(traduzirErroPix(404, {}).codigo).toBe("COBRANCA_INEXISTENTE");
    expect(traduzirErroPix(400, {}).mensagem).toMatch(/não gerou o Pix/);
  });
});

describe("Pix — valor atualizado", () => {
  it("antes do vencimento é o valor da cobrança", () => {
    expect(valorAtualizado({ value: 100, dueDate: "2026-12-20" }, "2026-12-15").valor).toBe(100);
  });
  it("depois do vencimento soma multa e juros ao mês por dia de atraso", () => {
    const v = valorAtualizado({ value: 1000, dueDate: "2026-12-05", fine: { value: 2 }, interest: { value: 1 } }, "2026-12-15");
    expect(v.diasAtraso).toBe(10);
    expect(v.valor).toBe(1023.33); // 1000 + 20 de multa + 3,33 de juros (1% ao mês, 10 dias)
    expect(v.estimado).toBe(true);
  });
  it("usa o valor que estiver dentro do próprio código Pix", () => {
    const comValor = "00020101021226300014br.gov.bcb.pix0108abcdefgh52040000530398654061050.505802BR6304ABCD";
    expect(valorDoCopiaECola(comValor)).toBe(1050.5);
    expect(valorAtualizado({ value: 1000, dueDate: "2026-12-05" }, "2026-12-15", comValor)).toMatchObject({ valor: 1050.5, estimado: false, atualizado: true });
    expect(valorDoCopiaECola(PAYLOAD)).toBeNull();
  });
});

describe("Pix — gerar pelo servidor", () => {
  it("busca um QR novo a cada clique e grava código, imagem e validade na cobrança", async () => {
    const sb = bancoFalso({ charge: { customer_name: "MARIA", customer_phone: null }, cliente });
    const d = deps();
    const r1 = await gerarPixDaCobranca(sb, d, "pay_1");
    await gerarPixDaCobranca(sb, d, "pay_1");
    expect(d.buscarQr).toHaveBeenCalledTimes(2);
    expect(r1.ok).toBe(true);
    if (r1.ok === false) return;
    expect(r1.pix).toMatchObject({ payload: PAYLOAD, qr_image: PNG, valor: 100, vencimento: "2026-12-20", cliente_nome: "Maria da Silva", tem_boleto: true });
    expect(sb.updates[0]).toMatchObject({ nome: "asaas_charges", v: { pix_qr_code: PAYLOAD, pix_qr_image: PNG, pix_expiration_date: "2026-12-22T02:59:59.000Z" } });
    // Só os campos do Pix são gravados: nada de status nem de baixa.
    expect(Object.keys(sb.updates[0].v).sort()).toEqual(["pix_copia_cola", "pix_expiration_date", "pix_gerado_em", "pix_qr_code", "pix_qr_image"]);
  });
  it("cobrança paga ou cancelada não consulta o Pix", async () => {
    for (const p of [pagamento({ status: "RECEIVED" }), pagamento({ deleted: true })]) {
      const d = deps({ buscarPayment: vi.fn(async () => p) });
      const r = await gerarPixDaCobranca(bancoFalso(), d, "pay_1");
      expect(r.ok).toBe(false);
      expect(d.buscarQr).not.toHaveBeenCalled();
    }
  });
  it("cobrança que não existe no Asaas é recusada", async () => {
    const r = await gerarPixDaCobranca(bancoFalso(), deps({ buscarPayment: vi.fn(async () => null) }), "pay_x");
    expect(r).toMatchObject({ ok: false, codigo: "COBRANCA_INEXISTENTE" });
  });
  it("devolve o motivo quando o Asaas recusa", async () => {
    const d = deps({ buscarQr: vi.fn(async () => ({ ok: false, http: 400, payload: null, encodedImage: null, expirationDate: null, codigo: "SEM_CHAVE_PIX", mensagem: MSG_SEM_CHAVE_PIX })) });
    const sb = bancoFalso();
    const r = await gerarPixDaCobranca(sb, d, "pay_1");
    expect(r).toMatchObject({ ok: false, codigo: "SEM_CHAVE_PIX", erro: MSG_SEM_CHAVE_PIX });
    expect(sb.updates).toHaveLength(0);
  });
});

describe("Pix — envio pelo WhatsApp", () => {
  it("coloca na fila do escritório a imagem do QR e a mensagem com o Copia e Cola", async () => {
    const sb = bancoFalso({ cliente });
    const r = await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1", userId: "u1" });
    expect(r.ok).toBe(true);
    expect(sb.fila).toHaveLength(1);
    expect(sb.fila[0]).toMatchObject({
      phone: "5598991234567", message_type: "image", sector: "atendimento", category: "pix_cobranca",
      origin_table: "asaas_charges", origin_id: "pay_1", dedupe_key: "pix:pay_1:2026-12-15", media_url: `data:image/png;base64,${PNG}`,
    });
    expect(sb.fila[0].caption).toContain(PAYLOAD);
    expect(sb.fila[0].caption).toContain("R$ 100,00");
  });
  it("não envia duas vezes no mesmo dia para a mesma cobrança, mas libera no dia seguinte", async () => {
    const sb = bancoFalso({ cliente });
    await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" });
    const repetido = await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" });
    expect(repetido).toMatchObject({ ok: false, codigo: "JA_ENVIADO_HOJE" });
    expect(sb.fila).toHaveLength(1);
    const amanha = await enfileirarPixWhatsApp(sb, deps({ hoje: () => "2026-12-16" }), { asaasId: "pay_1" });
    expect(amanha.ok).toBe(true);
    expect(chaveEnvioPix("pay_1", "2026-12-16")).toBe("pix:pay_1:2026-12-16");
  });
  it("envio que falhou hoje pode ser tentado de novo; enviado ou na fila, não", async () => {
    const sb = bancoFalso({ cliente });
    await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" });
    sb.fila[0].status = "failed";
    expect((await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" })).ok).toBe(true);
    expect(sb.fila.map((f) => f.status)).toEqual(["cancelled", "pending"]);
    sb.fila[1].status = "sent";
    expect(await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" })).toMatchObject({ ok: false, codigo: "JA_ENVIADO_HOJE" });
    expect(sb.fila).toHaveLength(2);
  });
  it("sem telefone válido ou sem WhatsApp não entra na fila", async () => {
    const sb = bancoFalso({ cliente: { name: "Maria", mobile_phone: null, phone: null } });
    expect(await enfileirarPixWhatsApp(sb, deps(), { asaasId: "pay_1" })).toMatchObject({ ok: false, codigo: "SEM_TELEFONE" });
    const sb2 = bancoFalso({ cliente });
    expect(await enfileirarPixWhatsApp(sb2, deps({ validarTelefone: async () => false }), { asaasId: "pay_1" })).toMatchObject({ ok: false, codigo: "SEM_WHATSAPP" });
    expect(sb.fila.length + sb2.fila.length).toBe(0);
  });
  it("cobrança paga não é enviada, nem na hora do disparo", async () => {
    const sb = bancoFalso({ cliente });
    const r = await enfileirarPixWhatsApp(sb, deps({ buscarPayment: vi.fn(async () => pagamento({ status: "RECEIVED" })) }), { asaasId: "pay_1" });
    expect(r.ok).toBe(false);
    expect(sb.fila).toHaveLength(0);
    expect((await pixAindaPodeSerEnviado(bancoFalso({ charge: { status: "RECEIVED" } }), "pay_1")).ok).toBe(false);
    expect((await pixAindaPodeSerEnviado(bancoFalso({ charge: { status: "OVERDUE" } }), "pay_1")).ok).toBe(true);
  });
  it("só operador ou gestor financeiro envia", () => {
    expect(podeEnviarPix("operator")).toBe(true);
    expect(podeEnviarPix("manager")).toBe(true);
    expect(podeEnviarPix("viewer")).toBe(false);
    expect(podeEnviarPix("none")).toBe(false);
  });
  it("a mensagem traz nome, valor, vencimento e validade", () => {
    const m = montarMensagemPix({ nome: "Maria da Silva", descricao: "Honorários", valor: 1023.33, vencimento: "2026-12-05", payload: PAYLOAD, validade: "2026-12-21 23:59:59" });
    expect(m).toContain("Olá, Maria!");
    expect(m).toContain("R$ 1.023,33");
    expect(m).toContain("05/12/2026");
    expect(m).toContain("21/12/2026 às 23:59");
    expect(validadeBR("2026-12-21 23:59:59")).toBe("21/12/2026 às 23:59");
    expect(validadeParaBanco("2026-12-21 23:59:59")).toBe("2026-12-22T02:59:59.000Z");
  });
});

describe("Pix — contrato da função do servidor", () => {
  const ler = (p: string) => readFileSync(resolve(process.cwd(), p), "utf8").replace(/\/\/.*$/gm, "");
  it("só lê o Asaas: não cria cobrança, não dá baixa e não usa chave avulsa/estática", () => {
    const codigo = [ler("supabase/functions/asaas-pix-cobranca/index.ts"), ler("supabase/functions/_shared/pix-cobranca.ts")].join("\n");
    expect(codigo).not.toMatch(/asaasFetch\s*\(/);
    expect(codigo).not.toMatch(/method\s*:\s*["'](?:POST|PUT|PATCH|DELETE)["']/i);
    expect(codigo).not.toMatch(/qrCodes\/static|addressKeys|asaas-create-charge|fin_lancamentos/i);
    expect(ler("supabase/functions/_shared/asaas-cobranca.ts")).toMatch(/asaasLer\(`\/payments\/\$\{encodeURIComponent\(asaasId\)\}\/pixQrCode`\)/);
  });
  it("a criação de cobrança busca o QR Pix também para boleto", () => {
    expect(ler("supabase/functions/asaas-create-charge/index.ts")).toMatch(/billing_type === "PIX" \|\| billing_type === "UNDEFINED" \|\| billing_type === "BOLETO"/);
  });
});
