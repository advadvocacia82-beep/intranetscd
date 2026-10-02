// docai/search.ts — busca semântica + textual nos documentos de UM cliente e montagem do contexto.
import { adminClient } from "../drive-global.ts";
import { embed, vetorParaSql, GatewayBlocked } from "./ai.ts";

export interface Fonte {
  arquivo: string;
  caminho: string | null;
  pagina: number | null;
  aba: string | null;
  tipo: string | null;
  tipoDocumento: string | null;
  link: string | null;
  driveFileId: string;
  trechos: number;
}

export interface ResultadoBusca {
  contexto: string;
  fontes: Fonte[];
  trechosUsados: number;
  totalArquivosIndexados: number;
  totalTrechos: number;
  vetorial: boolean;
  arquivosPendentes?: number;
  totalArquivos?: number;
}

const MAX_CHARS_CONTEXTO = 90_000;

/** Quantos arquivos da pasta do cliente ainda faltam ler. */
export async function pendenciaLeitura(clientId: number): Promise<{ pendentes: number; total: number }> {
  const sb = adminClient();
  const [{ count: pendentes }, { count: total }] = await Promise.all([
    sb.from("docai_files").select("id", { count: "exact", head: true }).eq("client_id", clientId).in("status", ["pending", "processing", "error"]),
    sb.from("docai_files").select("id", { count: "exact", head: true }).eq("client_id", clientId),
  ]);
  return { pendentes: pendentes ?? 0, total: total ?? 0 };
}

/** Consulta os documentos indexados do cliente e devolve o contexto pronto para o prompt. */
export async function buscarDocumentos(
  clientId: number,
  consulta: string,
  opts: { limite?: number; tipos?: string[] } = {},
): Promise<ResultadoBusca> {
  const sb = adminClient();

  const [{ count: arquivos }, { count: trechos }] = await Promise.all([
    sb.from("docai_files").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("status", "indexed"),
    sb.from("docai_chunks").select("id", { count: "exact", head: true }).eq("client_id", clientId),
  ]);

  const vazio: ResultadoBusca = {
    contexto: "", fontes: [], trechosUsados: 0,
    totalArquivosIndexados: arquivos ?? 0, totalTrechos: trechos ?? 0, vetorial: false,
  };
  if (!trechos) return vazio;

  let vetorSql: string | null = null;
  try {
    const v = await embed([consulta.slice(0, 4000)]);
    if (v && v[0]) vetorSql = vetorParaSql(v[0]);
  } catch (e) {
    if (!(e instanceof GatewayBlocked)) console.warn("[docai/search] embedding da pergunta falhou:", (e as Error).message);
  }

  const { data, error } = await sb.rpc("docai_buscar", {
    p_client_id: clientId,
    p_query: consulta.slice(0, 1000),
    p_embedding: vetorSql,
    p_limit: opts.limite ?? 24,
    p_tipos: opts.tipos ?? null,
  });
  if (error) throw new Error(`Busca documental falhou: ${error.message}`);

  let linhas = (data ?? []) as any[];

  // Sem correspondência direta: usa o começo dos documentos mais relevantes para nunca responder "não achei nada".
  if (!linhas.length) {
    const { data: fallback } = await sb
      .from("docai_chunks")
      .select("id,drive_file_id,file_name,file_path,file_type,document_type,web_view_link,page_number,sheet_name,chunk_index,content")
      .eq("client_id", clientId)
      .lte("chunk_index", 1)
      .order("chunk_index", { ascending: true })
      .limit(16);
    linhas = (fallback ?? []).map((r: any) => ({ ...r, chunk_id: r.id, score_final: 0 }));
  }

  const porArquivo = new Map<string, Fonte>();
  const partes: string[] = [];
  let chars = 0, usados = 0;

  for (const l of linhas) {
    const cabecalho = [
      `Arquivo: ${l.file_name}`,
      l.file_path ? `Pasta: ${l.file_path}` : null,
      l.page_number ? `Página: ${l.page_number}` : null,
      l.sheet_name ? `Aba: ${l.sheet_name}` : null,
      l.document_type ? `Tipo: ${l.document_type}` : null,
    ].filter(Boolean).join(" | ");
    const bloco = `--- ${cabecalho} ---\n${l.content}`;
    if (chars + bloco.length > MAX_CHARS_CONTEXTO) break;
    partes.push(bloco);
    chars += bloco.length;
    usados++;

    const chave = l.drive_file_id;
    const atual = porArquivo.get(chave);
    if (atual) {
      atual.trechos++;
      if (l.page_number && !atual.pagina) atual.pagina = l.page_number;
    } else {
      porArquivo.set(chave, {
        arquivo: l.file_name,
        caminho: l.file_path ?? null,
        pagina: l.page_number ?? null,
        aba: l.sheet_name ?? null,
        tipo: l.file_type ?? null,
        tipoDocumento: l.document_type ?? null,
        link: l.web_view_link ?? null,
        driveFileId: chave,
        trechos: 1,
      });
    }
  }

  return {
    contexto: partes.join("\n\n"),
    fontes: [...porArquivo.values()],
    trechosUsados: usados,
    totalArquivosIndexados: arquivos ?? 0,
    totalTrechos: trechos ?? 0,
    vetorial: !!vetorSql,
  };
}

/** Bloco de instrução + contexto documental para injetar no prompt do agente. */
export function blocoContextoDocumental(
  nomeCliente: string,
  r: ResultadoBusca,
): string {
  if (!r.contexto) {
    if ((r.totalArquivos ?? 0) > 0) {
      return `\n\n### DOCUMENTOS DO CLIENTE: ${nomeCliente}\n` +
        `A pasta deste cliente tem ${r.totalArquivos} arquivos e a leitura ainda está em andamento ` +
        `(${r.arquivosPendentes ?? 0} arquivo(s) na fila). NÃO peça upload de arquivos e NÃO oriente o usuário a indexar nada: ` +
        `os arquivos já estão no Drive do escritório e são lidos automaticamente. ` +
        `Diga apenas, em uma frase curta, que a leitura dos documentos deste cliente está em andamento e que ele pode repetir o pedido em instantes. Não invente conteúdo.\n`;
    }
    return `\n\n### DOCUMENTOS DO CLIENTE: ${nomeCliente}\n` +
      `Nenhum documento foi recuperado para este cliente. Responda exatamente: ` +
      `"Não foram encontrados documentos vinculados a este cliente." e, se útil, sugira conferir a pasta dele em Documentos dos Clientes. ` +
      `NÃO afirme ter analisado documentos. NÃO peça upload pelo chat nem descreva passos de indexação. Não invente conteúdo.\n`;
  }
  return `
### DOCUMENTOS REAIS DO CLIENTE: ${nomeCliente}
Abaixo está o conteúdo REAL extraído dos arquivos da pasta deste cliente (${r.totalArquivosIndexados} arquivos indexados, ${r.trechosUsados} trechos selecionados para esta pergunta).

REGRAS OBRIGATÓRIAS:
1. Responda usando SOMENTE o conteúdo abaixo. Nunca invente fatos, datas, valores ou nomes.
2. Cite sempre a origem no formato "Fonte: <arquivo> — página <n>" (ou "aba <nome>" em planilhas). Cite todas as fontes utilizadas.
3. Se a informação pedida não estiver nos trechos, diga exatamente o que falta e em qual documento provavelmente estaria.
4. Nunca liste apenas nomes de arquivos como resposta: interprete o conteúdo.
5. Nunca misture dados de outro cliente.

CONTEÚDO DOS DOCUMENTOS:
${r.contexto}
`;
}

/** Registra a consulta para auditoria. */
export async function registrarConsulta(params: {
  userId: string | null;
  clientId: number;
  agentId: string | null;
  query: string;
  fontes: Fonte[];
  trechos: number;
}) {
  try {
    await adminClient().from("docai_query_log").insert({
      user_id: params.userId && params.userId !== "service-role" ? params.userId : null,
      client_id: params.clientId,
      agent_id: params.agentId,
      query: params.query.slice(0, 2000),
      files_accessed: params.fontes.map((f) => ({ arquivo: f.arquivo, driveFileId: f.driveFileId, pagina: f.pagina })),
      chunks_used: params.trechos,
    });
  } catch (e) {
    console.warn("[docai/search] falha ao registrar consulta:", (e as Error).message);
  }
}
