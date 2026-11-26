/**
 * CORREÇÃO PROPOSTA (executável) para a tela Inadimplência — NÃO aplicada ao código do app.
 * Lê src/pages/financeiro/Inadimplencia.tsx, aplica os pares [antes → depois] abaixo em memória, grava a cópia em
 * __gen__/InadimplenciaPatched.tsx (apagada no fim do teste) e devolve o módulo para o teste de carga medir o ganho.
 * Se o arquivo original mudar e algum par deixar de casar UMA vez, `aplicarPatch()` devolve null (o teste só avisa; nada quebra).
 *
 * O que a correção faz:
 *  (1) JANELA DE RENDERIZAÇÃO: só monta os primeiros 200 clientes/títulos + botão "Mostrar mais 200" (hoje monta TODOS: 923 clientes = ~20 mil nós
 *      DOM; "Por título" = 5.055 linhas = ~137 mil nós e ~10 s em jsdom). KPIs, faixas, exportações e totais continuam usando a lista completa.
 *  (1b) SELECT "Cliente" (923 itens): o Radix monta TODOS os SelectItem mesmo fechado (~0,8 s do tempo de abertura); passa a montar só o selecionado
 *       e, aberto, a lista inteira (comportamento idêntico para o usuário).
 *  (2) React.memo em GrupoRows/InadRow com callbacks ESTÁVEIS (alternar/setDetalhe/setHistorico passados direto, e a linha chama onX(r)),
 *      senão expandir 1 cliente ou digitar re-renderiza todas as linhas (hoje ~300 ms por clique, ~540 ms ao limpar a busca).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, "../../../../..");
export const ORIGINAL = path.join(REPO, "src/pages/financeiro/Inadimplencia.tsx");
export const GEN_DIR = path.join(AQUI, "__gen__");
export const GEN_FILE = path.join(GEN_DIR, "InadimplenciaPatched.tsx");

export const PATCHES: Array<[string, string]> = [
  [`import { useMemo, useState } from "react";`, `import { memo, useEffect, useMemo, useState } from "react";`],
  [`  const [abertos, setAbertos] = useState<Set<string>>(new Set());\n`, `  const [abertos, setAbertos] = useState<Set<string>>(new Set());\n  const [limite, setLimite] = useState(200); // janela de renderização\n  const [clienteOpen, setClienteOpen] = useState(false); // itens do Select de clientes só montam quando aberto\n`],
  [`<Select value={clienteFilter} onValueChange={setClienteFilter}>`, `<Select value={clienteFilter} onValueChange={setClienteFilter} open={clienteOpen} onOpenChange={setClienteOpen}>`],
  [`{clientesDisp.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}`, `{clientesDisp.filter((c) => clienteOpen || c === clienteFilter).map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}`],
  [`  const alternar = (key: string) =>\n    setAbertos((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });\n`,
   `  const alternar = useCallback((key: string) =>\n    setAbertos((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; }), []);\n  useEffect(() => { setLimite(200); }, [filtered, visao]);\n`],
  [`import { memo, useEffect, useMemo, useState } from "react";`, `import { memo, useCallback, useEffect, useMemo, useState } from "react";`],
  [`                  filtered.map((r) => (\n                    <InadRow key={r.id} r={r} onView={() => setDetalhe(r)} onHist={() => setHistorico(r)} />\n                  ))`,
   `                  filtered.slice(0, limite).map((r) => (\n                    <InadRow key={r.id} r={r} onView={setDetalhe} onHist={setHistorico} />\n                  ))`],
  [`                  grupos.map((g) => (\n                    <GrupoRows\n                      key={g.key}\n                      g={g}\n                      aberto={abertos.has(g.key)}\n                      onToggle={() => alternar(g.key)}\n                      onView={(r) => setDetalhe(r)}\n                      onHist={(r) => setHistorico(r)}\n                    />\n                  ))`,
   `                  grupos.slice(0, limite).map((g) => (\n                    <GrupoRows\n                      key={g.key}\n                      g={g}\n                      aberto={abertos.has(g.key)}\n                      onToggle={alternar}\n                      onView={setDetalhe}\n                      onHist={setHistorico}\n                    />\n                  ))`],
  [`          {filtered.length > 0 && (\n            <div className="flex items-center justify-end gap-4 border-t px-4 py-3 text-sm">`,
   `          {(visao === "titulo" ? filtered.length : grupos.length) > limite && (\n            <div className="flex justify-center border-t py-3">\n              <Button variant="outline" size="sm" onClick={() => setLimite((l) => l + 200)}>\n                Mostrar mais 200 ({(visao === "titulo" ? filtered.length : grupos.length) - limite} restantes)\n              </Button>\n            </div>\n          )}\n          {filtered.length > 0 && (\n            <div className="flex items-center justify-end gap-4 border-t px-4 py-3 text-sm">`],
  [`function GrupoRows({\n  g, aberto, onToggle, onView, onHist,\n}: { g: GrupoCliente<Row>; aberto: boolean; onToggle: () => void; onView: (r: Row) => void; onHist: (r: Row) => void }) {`,
   `const GrupoRows = memo(function GrupoRows({\n  g, aberto, onToggle, onView, onHist,\n}: { g: GrupoCliente<Row>; aberto: boolean; onToggle: (k: string) => void; onView: (r: Row) => void; onHist: (r: Row) => void }) {`],
  [`<TableRow className="cursor-pointer bg-muted/30 text-sm hover:bg-muted/60" onClick={onToggle}>`, `<TableRow className="cursor-pointer bg-muted/30 text-sm hover:bg-muted/60" onClick={() => onToggle(g.key)}>`],
  [`<InadRow key={t.id} r={t} filho onView={() => onView(t)} onHist={() => onHist(t)} />\n      ))}\n    </>\n  );\n}`,
   `<InadRow key={t.id} r={t} filho onView={onView} onHist={onHist} />\n      ))}\n    </>\n  );\n});`],
  [`function InadRow({ r, onView, onHist, filho = false }: { r: Row; onView: () => void; onHist: () => void; filho?: boolean }) {`,
   `const InadRow = memo(function InadRow({ r, onView, onHist, filho = false }: { r: Row; onView: (r: Row) => void; onHist: (r: Row) => void; filho?: boolean }) {`],
  [`<DropdownMenuItem onClick={onView}>`, `<DropdownMenuItem onClick={() => onView(r)}>`],
  [`<DropdownMenuItem onClick={onHist}>`, `<DropdownMenuItem onClick={() => onHist(r)}>`],
  [`    </TableRow>\n  );\n}\n\nfunction DetalheDialog(`, `    </TableRow>\n  );\n});\n\nfunction DetalheDialog(`],
];

export function aplicarPatch(): { ok: boolean; motivo?: string } {
  let src = fs.readFileSync(ORIGINAL, "utf8");
  for (const [i, [antes, depois]] of PATCHES.entries()) {
    const n = src.split(antes).length - 1;
    if (n !== 1) return { ok: false, motivo: `par #${i} casa ${n}x (esperado 1): ${antes.slice(0, 70).replace(/\n/g, "⏎")}…` };
    src = src.replace(antes, () => depois);
  }
  fs.mkdirSync(GEN_DIR, { recursive: true });
  fs.writeFileSync(GEN_FILE, `// GERADO por inadimplencia.patch.ts — não editar, não commitar.\n${src}`);
  return { ok: true };
}
export const limparPatch = () => { try { fs.rmSync(GEN_DIR, { recursive: true, force: true }); } catch { /* ignore */ } };
