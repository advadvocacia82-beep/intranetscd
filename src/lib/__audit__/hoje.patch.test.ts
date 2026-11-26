/** Mede o ganho do cache do Intl.DateTimeFormat em hojeFortaleza (patch 1) simulando-o via mock; saída idêntica. */
import { expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" });
vi.mock("@/lib/inadimplencia", async (orig) => ({ ...(await orig<any>()), hojeFortaleza: () => FMT.format(new Date()) }));
import { buildUnifiedTransacoes } from "@/lib/unified-transacoes";
import { hojeFortaleza } from "@/lib/inadimplencia";
import { gerarSintetico } from "./synth";
it("buildUnified com hojeFortaleza em cache", () => {
  const s = gerarSintetico(100_000);
  const t0 = performance.now();
  const u = buildUnifiedTransacoes({ internals: s.internals, asaas: s.asaas, asaasMap: s.asaasMap, asaasChargeMap: s.asaasChargeMap, advboxMap: s.advboxMap });
  const ms = performance.now() - t0;
  console.log("buildUnified@100k com cache:", Math.round(ms), "ms; linhas", u.length);
  expect(hojeFortaleza()).toBe(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date()));
}, 60000);
