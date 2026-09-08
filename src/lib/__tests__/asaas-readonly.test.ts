import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function source(path: string) {
  return readFileSync(resolve(root, path), "utf8");
}

describe("contrato somente leitura da segunda via e carnê", () => {
  const routes = [
    "supabase/functions/asaas-bank-slip-pdf/index.ts",
    "supabase/functions/asaas-conferir-cobranca/index.ts",
    "supabase/functions/asaas-carne-pendente/index.ts",
  ];

  it.each(routes)("%s não chama criação, atualização ou envio", (path) => {
    const code = source(path).replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/asaas-create-charge|asaas-update-charge|send-collection-message|whatsapp|sms/i);
    expect(code).not.toMatch(/method\s*:\s*["'](?:POST|PUT|PATCH|DELETE)["']/i);
  });

  it("usa a trava de GET para toda chamada ao Asaas", () => {
    const leitura = source("supabase/functions/_shared/asaas-leitura.ts");
    expect(leitura).toMatch(/METODOS_PROIBIDOS\s*=\s*\/\^\(POST\|PUT\|PATCH\|DELETE\)/);
    for (const path of routes) {
      const code = source(path);
      expect(code).not.toMatch(/asaasFetch\s*\(/);
    }
  });

  it("a rota de PDF da parcela não grava cobrança nem usa cache", () => {
    const code = source("supabase/functions/asaas-bank-slip-pdf/index.ts");
    expect(code).not.toMatch(/\.from\(["']asaas_charges["']\)\s*\.update/s);
    expect(code).not.toMatch(/service\.storage|pdf_storage_path|pdf_fingerprint/);
    expect(code).toMatch(/pago\.dueDate/);
  });

  it("o carnê reconfirma cada payment_id e compara dueDate antes do PDF", () => {
    const code = source("supabase/functions/asaas-carne-pendente/index.ts");
    expect(code).toMatch(/for \(const listada of selecionadas\)/);
    expect(code).toMatch(/await buscarPayment\(id\)/);
    expect(code).toMatch(/atual\.dueDate/);
    expect(code).toMatch(/VENCIMENTO_DIVERGENTE/);
    expect(code).toMatch(/PARCELA_DUPLICADA/);
  });

  it("não usa a data atual como dueDate", () => {
    const code = routes.map(source).join("\n");
    expect(code).not.toMatch(/dueDate\s*[:=]\s*(?:new Date|hoje|dataDeProcessamento)/i);
  });
});