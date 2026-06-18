import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

async function advboxFetch(endpoint: string, params?: Record<string, string>, method: string = "GET", body?: any) {
  // Onda 1 segurança: SEMPRE enviar o JWT do usuário logado (não anon key).
  // Usamos fetch com session.access_token porque advbox-proxy depende de query string ?endpoint=...
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token;
  if (!token) throw new Error("Sessão expirada. Faça login novamente.");
  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;

  const queryParams = new URLSearchParams({ endpoint, ...params });
  const url = `https://${projectId}.supabase.co/functions/v1/advbox-proxy?${queryParams.toString()}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (netErr: any) {
    console.error("[advboxFetch] network error", { url, method, message: netErr?.message });
    throw new Error(`Falha de rede ao chamar ADVBOX (${endpoint}): ${netErr?.message || netErr}`);
  }

  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");

  // Lê uma única vez — depois tenta parsear
  const raw = await response.text();
  let parsed: any = null;
  if (isJson && raw) {
    try { parsed = JSON.parse(raw); } catch { parsed = null; }
  }

  if (!response.ok || !isJson) {
    console.error("[advboxFetch] resposta inválida", {
      url, method, status: response.status, contentType,
      preview: raw.slice(0, 300),
    });
    const apiMsg = parsed?.error || parsed?.message;
    if (apiMsg) throw new Error(apiMsg);
    if (!isJson) {
      throw new Error(
        `ADVBOX retornou resposta não-JSON (status ${response.status}). ` +
        `Endpoint: ${endpoint}. Prévia: ${raw.slice(0, 200) || "(vazia)"}`,
      );
    }
    throw new Error(`Erro ADVBOX (${response.status}) em ${endpoint}`);
  }

  return parsed;
}

export function useAdvboxCustomers(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "customers", params],
    queryFn: () => advboxFetch("customers", { limit: "50", ...params }),
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxCustomerById(id?: string | number) {
  return useQuery({
    queryKey: ["advbox", "customers", id],
    queryFn: () => advboxFetch(`customers/${id}`),
    enabled: !!id,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxBirthdays(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "birthdays", params],
    queryFn: () => advboxFetch("customers/birthdays", params),
    staleTime: 1000 * 60 * 10,
  });
}

export function useAdvboxLawsuits(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "lawsuits", params],
    queryFn: () => advboxFetch("lawsuits", { limit: "50", ...params }),
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxLawsuitById(id?: string | number) {
  return useQuery({
    queryKey: ["advbox", "lawsuits", id],
    queryFn: () => advboxFetch(`lawsuits/${id}`),
    enabled: !!id,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxHistory(lawsuitId?: string | number) {
  return useQuery({
    queryKey: ["advbox", "history", lawsuitId],
    queryFn: () => advboxFetch(`history/${lawsuitId}`),
    enabled: !!lawsuitId,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxMovements(lawsuitId?: string | number) {
  return useQuery({
    queryKey: ["advbox", "movements", lawsuitId],
    queryFn: () => advboxFetch(`movements/${lawsuitId}`),
    enabled: !!lawsuitId,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxLastMovements(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "last_movements", params],
    queryFn: () => advboxFetch("last_movements", params),
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxPublications(lawsuitId?: string | number) {
  return useQuery({
    queryKey: ["advbox", "publications", lawsuitId],
    queryFn: () => advboxFetch(`publications/${lawsuitId}`),
    enabled: !!lawsuitId,
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxTransactions(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "transactions", params],
    queryFn: () => advboxFetch("transactions", { limit: "500", ...params }),
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxAllTransactions() {
  return useQuery({
    queryKey: ["advbox", "all-transactions"],
    queryFn: async () => {
      const first = await advboxFetch("transactions", { limit: "500", offset: "0" });
      const total = first.totalCount || 0;
      const seenIds = new Set<number>();
      const allData: any[] = [];

      // Deduplicate helper
      const addUnique = (items: any[]) => {
        for (const item of items) {
          if (item.id && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            allData.push(item);
          }
        }
      };

      addUnique(first.data || []);

      const pages = Math.ceil(total / 500);
      const promises = [];
      for (let i = 1; i < pages && i < 6; i++) {
        promises.push(advboxFetch("transactions", { limit: "500", offset: String(i * 500) }));
      }
      const results = await Promise.all(promises);
      results.forEach((r) => addUnique(r.data || []));

      return { data: allData, totalCount: total };
    },
    staleTime: 1000 * 60 * 10,
  });
}

export function useAdvboxSettings() {
  return useQuery({
    queryKey: ["advbox", "settings"],
    queryFn: () => advboxFetch("settings"),
    staleTime: 1000 * 60 * 30,
  });
}

export function useAdvboxAllLawsuits() {
  return useQuery({
    queryKey: ["advbox", "all-lawsuits"],
    queryFn: async () => {
      const first = await advboxFetch("lawsuits", { limit: "500", offset: "0" });
      const total = first.totalCount || 0;
      const seenIds = new Set<number>();
      const allData: any[] = [];

      const addUnique = (items: any[]) => {
        for (const item of items) {
          if (item.id && !seenIds.has(item.id)) {
            seenIds.add(item.id);
            allData.push(item);
          }
        }
      };

      addUnique(first.data || []);

      const pages = Math.ceil(total / 500);
      const promises = [];
      for (let i = 1; i < pages && i < 6; i++) {
        promises.push(advboxFetch("lawsuits", { limit: "500", offset: String(i * 500) }));
      }
      const results = await Promise.all(promises);
      results.forEach((r) => addUnique(r.data || []));

      return { data: allData, totalCount: total };
    },
    staleTime: 1000 * 60 * 10,
  });
}

// ─── Painel ADVBOX (rota /financeiro/painel-advbox) ────────────────────
// Lookups para preencher os selects do modal "Novo lançamento"
export function useAdvboxCategories(tipo?: "revenue" | "expense") {
  return useQuery({
    queryKey: ["advbox", "categories", tipo],
    queryFn: () => advboxFetch("categories", tipo ? { type: tipo } : undefined),
    staleTime: 1000 * 60 * 30,
  });
}

export function useAdvboxCostCenters() {
  return useQuery({
    queryKey: ["advbox", "cost-centers"],
    queryFn: () => advboxFetch("cost-centers"),
    staleTime: 1000 * 60 * 30,
  });
}

export function useAdvboxBanks() {
  return useQuery({
    queryKey: ["advbox", "banks"],
    queryFn: () => advboxFetch("banks"),
    staleTime: 1000 * 60 * 30,
  });
}

export function useAdvboxCreateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: any) => advboxFetch("transactions", undefined, "POST", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox", "transactions"] });
      qc.invalidateQueries({ queryKey: ["advbox", "all-transactions"] });
      qc.invalidateQueries({ queryKey: ["contas_financeiras"] });
    },
  });
}

export function useAdvboxUpdateTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string | number; body: any }) =>
      advboxFetch(`transactions/${id}`, undefined, "PUT", body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox", "transactions"] });
      qc.invalidateQueries({ queryKey: ["advbox", "all-transactions"] });
    },
  });
}

export function useAdvboxDeleteTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string | number) =>
      advboxFetch(`transactions/${id}`, undefined, "DELETE"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advbox", "transactions"] });
      qc.invalidateQueries({ queryKey: ["advbox", "all-transactions"] });
    },
  });
}

// Posts / Tasks
export function useAdvboxPosts(params?: Record<string, string>) {
  return useQuery({
    queryKey: ["advbox", "posts", params],
    queryFn: () => advboxFetch("posts", { limit: "50", ...params }),
    staleTime: 1000 * 60 * 5,
  });
}

export function useAdvboxCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: any) => advboxFetch("posts", undefined, "POST", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advbox", "posts"] }),
  });
}

export function useAdvboxCreateMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lawsuitId, body }: { lawsuitId: string | number; body: any }) =>
      advboxFetch(`movements/${lawsuitId}`, undefined, "POST", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["advbox"] }),
  });
}

// ADVBox Users (from settings)
export function useAdvboxUsers() {
  const settings = useAdvboxSettings();
  const users = settings.data?.data?.users || settings.data?.users || [];
  return {
    ...settings,
    data: Array.isArray(users) ? users : [],
  };
}

// Fetch history for ALL lawsuits (iterates /history/{id} with high concurrency)
export function useAdvboxAllHistory(statusFilter?: "pending" | "completed") {
  const { data: lawsuitsData, isLoading: lawsuitsLoading } = useAdvboxAllLawsuits();
  const allLawsuits = lawsuitsData?.data || [];

  return useQuery({
    queryKey: ["advbox", "all-history", allLawsuits.length, statusFilter],
    queryFn: async () => {
      if (allLawsuits.length === 0) return [];

      const CONCURRENCY = 25;
      const allHistory: any[] = [];

      for (let i = 0; i < allLawsuits.length; i += CONCURRENCY) {
        const batch = allLawsuits.slice(i, i + CONCURRENCY);
        const results = await Promise.allSettled(
          batch.map((l: any) => {
            const params: Record<string, string> = {};
            if (statusFilter) params.status = statusFilter;
            return advboxFetch(`history/${l.id}`, Object.keys(params).length ? params : undefined).then((res) => {
              const items = res?.data || res || [];
              const arr = Array.isArray(items) ? items : [];
              return arr.map((item: any) => ({
                ...item,
                _lawsuit_id: l.id,
                process_number: item.process_number || l.process_number || "",
                customers_display: typeof item.customers === "string"
                  ? item.customers
                  : Array.isArray(item.customers)
                    ? item.customers.map((c: any) => c.name || c.nome || c).filter(Boolean).join(", ")
                    : (l.customers?.[0]?.name || l.customers || ""),
              }));
            });
          })
        );
        results.forEach((r) => {
          if (r.status === "fulfilled") allHistory.push(...r.value);
        });
      }

      return allHistory;
    },
    enabled: !lawsuitsLoading && allLawsuits.length > 0,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
  });
}
