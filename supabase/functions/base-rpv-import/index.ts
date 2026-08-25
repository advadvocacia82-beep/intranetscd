import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import dataset from "./dataset.json" with { type: "json" };

// Importação idempotente da base de RPV, Alvará e Precatório.
// Regras: um cliente (CPF > nome normalizado > similaridade), um processo por CNJ,
// nunca gravar vazio sobre preenchido, divergência vai para observação,
// "REVISÃO NECESSÁRIA" entra em quarentena e não sobrescreve nada.

type ClienteCsv = {
  id_cliente: string;
  nome: string;
  nome_normalizado: string;
  cpf: string | null;
  outras_grafias: string[];
  processos: string[];
};

type ProcessoCsv = {
  processo_cnj: string;
  processo_formatado: string;
  id_cliente: string | null;
  cliente_nome: string;
  cpf: string | null;
  data_autuacao: string | null;
  ano_autuacao: number | null;
  comarca: string | null;
  expediente: string | null;
  categorias: string[];
  tipo_beneficio: string | null;
  status_providencia: string | null;
  pendencias: string | null;
  prazo: string | null;
  datas_sem_ano: string | null;
  situacao: string | null;
  motivo_quarentena: string | null;
  secao: string | null;
};

const base = dataset as unknown as { clientes: ClienteCsv[]; processos: ProcessoCsv[] };

const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");

function normalizarNome(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\bE OUTROS?\b/g, " ")
    .replace(/-\s*FAZER CALCULO/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Similaridade de nomes por tokens + distância de edição (0..1). */
function similaridade(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = new Set(a.split(" ").filter((t) => t.length > 2));
  const tb = new Set(b.split(" ").filter((t) => t.length > 2));
  if (ta.size && tb.size) {
    let inter = 0;
    for (const t of ta) if (tb.has(t)) inter++;
    const jac = inter / (ta.size + tb.size - inter);
    if (jac >= 0.8) return 0.95;
  }
  const [s, t] = a.length >= b.length ? [a, b] : [b, a];
  const prev = new Array(t.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    let anterior = prev[0];
    prev[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, anterior + (s[i - 1] === t[j - 1] ? 0 : 1));
      anterior = tmp;
    }
  }
  return 1 - prev[t.length] / s.length;
}

interface ClienteRow {
  id: string;
  codigo_origem: string | null;
  nome: string;
  nome_normalizado: string;
  cpf: string | null;
  outras_grafias: string[];
  observacoes: string | null;
  pendente_conferencia: boolean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const runId = crypto.randomUUID();
  const log: Array<{ run_id: string; entidade: string; acao: string; origem_id: string | null; destino_id: string | null; detalhe: string | null }> = [];
  const registrar = (entidade: string, acao: string, origem_id: string | null, destino_id: string | null, detalhe: string | null) =>
    log.push({ run_id: runId, entidade, acao, origem_id, destino_id, detalhe });

  const relatorio = {
    run_id: runId,
    clientes: { criados: 0, atualizados: 0, fundidos: 0, ignorados: 0, quarentena: 0 },
    processos: { criados: 0, atualizados: 0, fundidos: 0, ignorados: 0, quarentena: 0 },
    fusoes: [] as Array<{ entidade: string; origem: string; destino: string; detalhe: string }>,
  };

  try {
    // ---------- carrega estado atual ----------
    const { data: existentesRaw, error: errCli } = await supabase
      .from("base_clientes")
      .select("id, codigo_origem, nome, nome_normalizado, cpf, outras_grafias, observacoes, pendente_conferencia");
    if (errCli) throw errCli;
    const clientes: ClienteRow[] = (existentesRaw ?? []) as ClienteRow[];

    const porCpf = new Map<string, ClienteRow>();
    const porNome = new Map<string, ClienteRow>();
    const indexar = (c: ClienteRow) => {
      const d = digits(c.cpf);
      if (d) porCpf.set(d, c);
      porNome.set(c.nome_normalizado, c);
      for (const g of c.outras_grafias ?? []) porNome.set(normalizarNome(g), c);
    };
    clientes.forEach(indexar);

    const desindexar = (c: ClienteRow) => {
      const d = digits(c.cpf);
      if (d && porCpf.get(d)?.id === c.id) porCpf.delete(d);
      for (const [k, v] of porNome) if (v.id === c.id) porNome.delete(k);
    };

    function localizar(nomeNorm: string, cpf: string | null): ClienteRow | null {
      const d = digits(cpf);
      if (d && porCpf.has(d)) return porCpf.get(d)!;
      if (porNome.has(nomeNorm)) return porNome.get(nomeNorm)!;
      let melhor: ClienteRow | null = null;
      let score = 0;
      for (const c of clientes) {
        const s = similaridade(nomeNorm, c.nome_normalizado);
        if (s > score) {
          score = s;
          melhor = c;
        }
      }
      return score >= 0.9 ? melhor : null;
    }

    /** Funde duplicado no principal, migrando vínculos antes de remover. */
    async function fundir(principal: ClienteRow, duplicado: ClienteRow, detalhe: string) {
      await supabase.from("base_processos").update({ cliente_id: principal.id }).eq("cliente_id", duplicado.id);
      const grafias = new Set([...(principal.outras_grafias ?? []), ...(duplicado.outras_grafias ?? []), duplicado.nome]);
      grafias.delete(principal.nome);
      const obs = [principal.observacoes, `Cadastro fundido de "${duplicado.nome}" (${duplicado.id})`, duplicado.observacoes]
        .filter(Boolean)
        .join(" | ");
      await supabase
        .from("base_clientes")
        .update({
          outras_grafias: Array.from(grafias),
          cpf: digits(principal.cpf) ? principal.cpf : duplicado.cpf,
          observacoes: obs || null,
        })
        .eq("id", principal.id);
      await supabase.from("base_clientes").delete().eq("id", duplicado.id);
      desindexar(duplicado);
      const i = clientes.findIndex((c) => c.id === duplicado.id);
      if (i >= 0) clientes.splice(i, 1);
      principal.outras_grafias = Array.from(grafias);
      principal.cpf = digits(principal.cpf) ? principal.cpf : duplicado.cpf;
      principal.observacoes = obs || null;
      indexar(principal);
      relatorio.clientes.fundidos++;
      relatorio.fusoes.push({ entidade: "cliente", origem: duplicado.id, destino: principal.id, detalhe });
      registrar("cliente", "fundido", duplicado.id, principal.id, detalhe);
    }

    // ---------- 1. clientes ----------
    const mapaCodigo = new Map<string, ClienteRow>();
    for (const csv of base.clientes) {
      const nomeNorm = csv.nome_normalizado || normalizarNome(csv.nome);
      if (!nomeNorm) {
        relatorio.clientes.ignorados++;
        registrar("cliente", "ignorado", csv.id_cliente, null, "sem nome utilizável");
        continue;
      }
      const cpfCsv = digits(csv.cpf) || null;

      // duplicidade já existente: mesmo CPF em um registro e mesmo nome em outro
      const porCpfHit = cpfCsv ? porCpf.get(cpfCsv) ?? null : null;
      const porNomeHit = porNome.get(nomeNorm) ?? null;
      if (porCpfHit && porNomeHit && porCpfHit.id !== porNomeHit.id) {
        await fundir(porCpfHit, porNomeHit, `mesmo cliente com CPF ${cpfCsv} e nome ${nomeNorm}`);
      }

      const atual = localizar(nomeNorm, cpfCsv);
      if (atual) {
        const patch: Record<string, unknown> = {};
        const divergencias: string[] = [];
        if (!digits(atual.cpf) && cpfCsv) patch.cpf = cpfCsv;
        else if (cpfCsv && digits(atual.cpf) !== cpfCsv) divergencias.push(`CSV informa CPF ${cpfCsv}`);
        const grafias = new Set(atual.outras_grafias ?? []);
        for (const g of [csv.nome, ...(csv.outras_grafias ?? [])]) {
          if (g && normalizarNome(g) !== atual.nome_normalizado) grafias.add(g);
        }
        if (grafias.size !== (atual.outras_grafias ?? []).length) patch.outras_grafias = Array.from(grafias);
        if (!atual.codigo_origem && csv.id_cliente) patch.codigo_origem = csv.id_cliente;
        if (divergencias.length) {
          patch.observacoes = [atual.observacoes, ...divergencias].filter(Boolean).join(" | ");
        }
        if (Object.keys(patch).length) {
          const { error } = await supabase.from("base_clientes").update(patch).eq("id", atual.id);
          if (error) throw error;
          Object.assign(atual, patch);
          indexar(atual);
          relatorio.clientes.atualizados++;
          registrar("cliente", "atualizado", csv.id_cliente, atual.id, Object.keys(patch).join(", "));
        } else {
          registrar("cliente", "ignorado", csv.id_cliente, atual.id, "sem alteração");
          relatorio.clientes.ignorados++;
        }
        mapaCodigo.set(csv.id_cliente, atual);
        continue;
      }

      const { data: novo, error } = await supabase
        .from("base_clientes")
        .insert({
          codigo_origem: csv.id_cliente,
          nome: csv.nome,
          nome_normalizado: nomeNorm,
          cpf: cpfCsv,
          outras_grafias: csv.outras_grafias ?? [],
        })
        .select("id, codigo_origem, nome, nome_normalizado, cpf, outras_grafias, observacoes, pendente_conferencia")
        .single();
      if (error) throw error;
      const row = novo as ClienteRow;
      clientes.push(row);
      indexar(row);
      mapaCodigo.set(csv.id_cliente, row);
      relatorio.clientes.criados++;
      registrar("cliente", "criado", csv.id_cliente, row.id, null);
    }

    // ---------- 2. processos ----------
    const { data: procRaw, error: errProc } = await supabase
      .from("base_processos")
      .select("id, cnj_digitos, cliente_id, data_autuacao, ano_autuacao, comarca, expediente, categorias, tipo_beneficio, status_providencia, pendencias, prazo, datas_sem_ano, situacao, quarentena, secao, observacoes, numero_processo");
    if (errProc) throw errProc;
    const processos = new Map<string, any>();
    for (const p of procRaw ?? []) processos.set(String(p.cnj_digitos), p);

    for (const csv of base.processos) {
      if (!csv.processo_cnj || csv.processo_cnj.length !== 20) {
        relatorio.processos.ignorados++;
        registrar("processo", "ignorado", csv.processo_formatado || csv.cliente_nome, null, "sem número CNJ de 20 dígitos");
        continue;
      }
      const emQuarentena = (csv.situacao ?? "").toUpperCase().includes("REVIS");
      const cliente =
        (csv.id_cliente ? mapaCodigo.get(csv.id_cliente) : null) ??
        localizar(normalizarNome(csv.cliente_nome), csv.cpf);

      const atual = processos.get(csv.processo_cnj);

      if (atual) {
        if (emQuarentena) {
          // quarentena não sobrescreve nada; só marca para conferência
          const patch = { quarentena: true, situacao: "REVISÃO NECESSÁRIA", motivo_quarentena: csv.motivo_quarentena };
          await supabase.from("base_processos").update(patch).eq("id", atual.id);
          relatorio.processos.quarentena++;
          registrar("processo", "quarentena", csv.processo_formatado, atual.id, csv.motivo_quarentena);
          continue;
        }
        const patch: Record<string, unknown> = {};
        const divergencias: string[] = [];
        const preencher = (campo: string, valor: unknown) => {
          if (valor === null || valor === undefined || valor === "") return;
          const atualValor = (atual as Record<string, unknown>)[campo];
          if (atualValor === null || atualValor === undefined || atualValor === "") patch[campo] = valor;
          else if (String(atualValor) !== String(valor)) divergencias.push(`${campo} na planilha: ${valor}`);
        };
        preencher("numero_processo", csv.processo_formatado);
        preencher("data_autuacao", csv.data_autuacao);
        preencher("ano_autuacao", csv.ano_autuacao);
        preencher("comarca", csv.comarca);
        preencher("expediente", csv.expediente);
        preencher("tipo_beneficio", csv.tipo_beneficio);
        preencher("status_providencia", csv.status_providencia);
        preencher("pendencias", csv.pendencias);
        preencher("prazo", csv.prazo);
        preencher("datas_sem_ano", csv.datas_sem_ano);
        preencher("secao", csv.secao);
        if (!atual.cliente_id && cliente) patch.cliente_id = cliente.id;
        else if (cliente && atual.cliente_id !== cliente.id) {
          // mesmo CNJ com outra parte: fusão de vínculo mantendo o cadastro atual
          divergencias.push(`planilha vincula ao cliente ${cliente.nome}`);
        }
        const categorias = Array.from(new Set([...(atual.categorias ?? []), ...(csv.categorias ?? [])]));
        if (categorias.length !== (atual.categorias ?? []).length) patch.categorias = categorias;
        if (divergencias.length) patch.observacoes = [atual.observacoes, ...divergencias].filter(Boolean).join(" | ");

        if (Object.keys(patch).length) {
          const { error } = await supabase.from("base_processos").update(patch).eq("id", atual.id);
          if (error) throw error;
          relatorio.processos.atualizados++;
          registrar("processo", "atualizado", csv.processo_formatado, atual.id, Object.keys(patch).join(", "));
        } else {
          relatorio.processos.ignorados++;
          registrar("processo", "ignorado", csv.processo_formatado, atual.id, "sem alteração");
        }
        continue;
      }

      const { data: novo, error } = await supabase
        .from("base_processos")
        .insert({
          cliente_id: cliente?.id ?? null,
          cnj_digitos: csv.processo_cnj,
          numero_processo: csv.processo_formatado,
          data_autuacao: csv.data_autuacao,
          ano_autuacao: csv.ano_autuacao,
          comarca: csv.comarca,
          expediente: csv.expediente,
          categorias: csv.categorias ?? [],
          tipo_beneficio: csv.tipo_beneficio,
          status_providencia: csv.status_providencia,
          pendencias: csv.pendencias,
          prazo: csv.prazo,
          datas_sem_ano: csv.datas_sem_ano,
          situacao: emQuarentena ? "REVISÃO NECESSÁRIA" : null,
          quarentena: emQuarentena,
          motivo_quarentena: emQuarentena ? csv.motivo_quarentena : null,
          secao: csv.secao,
          raw: csv as unknown as Record<string, unknown>,
        })
        .select("id")
        .single();
      if (error) throw error;
      processos.set(csv.processo_cnj, { id: novo.id, cnj_digitos: csv.processo_cnj, categorias: csv.categorias ?? [] });
      if (emQuarentena) {
        relatorio.processos.quarentena++;
        registrar("processo", "quarentena", csv.processo_formatado, novo.id, csv.motivo_quarentena);
      } else {
        relatorio.processos.criados++;
        registrar("processo", "criado", csv.processo_formatado, novo.id, null);
      }
    }

    // ---------- 3. limpeza de duplicidades residuais de cliente ----------
    const vistos = new Map<string, ClienteRow>();
    for (const c of [...clientes]) {
      const chave = digits(c.cpf) || c.nome_normalizado;
      const principal = vistos.get(chave);
      if (principal && principal.id !== c.id) {
        await fundir(principal, c, `duplicidade residual por ${digits(c.cpf) ? "CPF" : "nome"}`);
      } else {
        vistos.set(chave, c);
      }
    }

    if (log.length) {
      for (let i = 0; i < log.length; i += 500) {
        await supabase.from("base_import_log").insert(log.slice(i, i + 500));
      }
    }

    const { count: totalClientes } = await supabase.from("base_clientes").select("id", { count: "exact", head: true });
    const { count: totalProcessos } = await supabase.from("base_processos").select("id", { count: "exact", head: true });

    return new Response(
      JSON.stringify({ ...relatorio, totais: { clientes: totalClientes ?? 0, processos: totalProcessos ?? 0 } }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e) {
    console.error("base-rpv-import falhou:", e);
    return new Response(JSON.stringify({ error: String((e as Error)?.message ?? e), run_id: runId }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
