// Util compartilhado de paginação completa para o supabase-js.
// Resolve o cap silencioso do PostgREST (default 1000) ao agregar TODAS as linhas
// via `range(offset, offset+pageSize-1)` em loop até receber lote parcial/vazio.
//
// Uso:
//   const rows = await fetchAllPaginated((from, to) =>
//     supabase.from("fin_lancamentos").select("id,valor").eq("origem","advbox").range(from, to)
//   );
//
// Limites:
// - Não use para "primeiros N" — só quando precisar do conjunto completo (KPIs, exports, audit).
// - Para listagens com paginação visual, continue usando `.range()` direto com o pageSize da UI.

export const SUPABASE_PG_PAGE_SIZE = 1000;
const HARD_CAP_PAGES = 200; // defensivo: até 200k linhas

type RangeResult<T> = PromiseLike<{ data: T[] | null; error: any }>;

export async function fetchAllPaginated<T = any>(
  rangeFn: (from: number, to: number) => RangeResult<T>,
  pageSize = SUPABASE_PG_PAGE_SIZE,
): Promise<T[]> {

  const out: T[] = [];
  for (let page = 0; page < HARD_CAP_PAGES; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error } = await rangeFn(from, to);
    if (error) throw error;
    const batch = data ?? [];
    out.push(...batch);
    if (batch.length < pageSize) break;
  }
  return out;
}
