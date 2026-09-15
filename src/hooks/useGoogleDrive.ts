import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  iconLink?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  parents?: string[];
  trashed?: boolean;
  owners?: { displayName: string; emailAddress: string }[];
}

export const FOLDER_MIME = "application/vnd.google-apps.folder";

export const MIME_FILTERS = {
  todos: null,
  pdf: "application/pdf",
  word: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  imagem: "image/",
  planilha: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;
export type MimeFilterKey = keyof typeof MIME_FILTERS;

async function callProxy(op: string, params: Record<string, any> = {}) {
  const { data, error } = await supabase.functions.invoke("google-drive-proxy", {
    body: { op, params },
  });
  if (error) throw new Error(error.message || "Erro ao chamar Google Drive");
  if (data?.error) throw new Error(data.error);
  return data;
}

export interface DriveStatus {
  connected: boolean;
  email?: string | null;
  folder_id?: string | null;
  is_admin?: boolean;
}

export function useDriveStatus() {
  return useQuery<DriveStatus>({
    queryKey: ["drive-status"],
    queryFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return { connected: false };
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive-auth?action=status`,
        {
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
        }
      );
      return (await res.json()) as DriveStatus;
    },
    staleTime: 1000 * 60,
  });
}

function getRedirectUri() {
  return `${window.location.origin}/auth/google/drive/callback`;
}

export async function startDriveAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Faça login para conectar");
  const res = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive-auth?action=authorize`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ redirect_uri: getRedirectUri() }),
    }
  );
  const data = await res.json();
  if (!res.ok || !data.url) throw new Error(data.error || "Falha ao obter URL de autorização");
  window.location.href = data.url;
}

export { getRedirectUri };

export function useDriveDisconnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sem sessão");
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive-auth?action=disconnect`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
        }
      );
      return res.json();
    },
    onSuccess: () => {
      toast.success("Google Drive desconectado");
      qc.invalidateQueries({ queryKey: ["drive-status"] });
      qc.invalidateQueries({ queryKey: ["drive"] });
    },
  });
}

export function useDriveList(folderId: string, mimeKey: MimeFilterKey = "todos", search = "", enabled = true) {
  return useQuery({
    queryKey: ["drive", "list", folderId, mimeKey, search],
    queryFn: () => callProxy("list", {
      folderId,
      mimeType: MIME_FILTERS[mimeKey] || undefined,
      q: search || undefined,
    }) as Promise<{ files: DriveFile[]; nextPageToken?: string }>,
    // Metadados ficam em cache por 2 minutos e a pasta anterior continua na tela
    // enquanto a nova carrega — sem tela branca e sem repetir a mesma chamada.
    staleTime: 1000 * 120,
    gcTime: 1000 * 60 * 10,
    placeholderData: (anterior) => anterior,
    enabled,
  });
}

export function useDriveSearch(query: string, mimeKey: MimeFilterKey = "todos", enabled = true, folderId?: string) {
  return useQuery({
    queryKey: ["drive", "search", query, mimeKey, folderId],
    queryFn: () => callProxy("search", {
      query,
      mimeType: MIME_FILTERS[mimeKey] || undefined,
      inParent: folderId || undefined,
    }) as Promise<{ files: DriveFile[] }>,
    enabled: !!query && enabled,
    staleTime: 1000 * 30,
  });
}

export function useDriveRecent(enabled = true) {
  return useQuery({
    queryKey: ["drive", "recent"],
    queryFn: () => callProxy("recent") as Promise<{ files: DriveFile[] }>,
    staleTime: 1000 * 30,
    enabled,
  });
}

export function useDriveTrash(enabled = true) {
  return useQuery({
    queryKey: ["drive", "trash"],
    queryFn: () => callProxy("trash") as Promise<{ files: DriveFile[] }>,
    staleTime: 1000 * 30,
    enabled,
  });
}

export function useDriveFolderTree(enabled = true) {
  return useQuery({
    queryKey: ["drive", "folder-tree"],
    queryFn: () => callProxy("getFolderTree") as Promise<{ files: { id: string; name: string; parents?: string[] }[] }>,
    staleTime: 1000 * 60 * 2,
    enabled,
  });
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ["drive"] });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { name: string; parentId?: string }) => callProxy("createFolder", params),
    onSuccess: () => {
      toast.success("Pasta criada");
      invalidateAll(qc);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useCreateClientFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { clientName: string; cpf: string; parentId?: string }) => callProxy("createClientFolder", params),
    onSuccess: () => {
      toast.success("Pasta de cliente criada com 8 subpastas");
      invalidateAll(qc);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export interface ClienteEncontrado {
  client_id: number;
  nome: string;
  cpf: string | null;
  cidade: string | null;
  processo: string | null;
  folder_id: string | null;
  folder_name: string | null;
  homonimos: number | null;
}

export const SUBPASTAS_PADRAO = [
  "Contratos", "Documentos", "Financeiro", "Petições",
  "Processo", "Procuração", "Recursos", "Sentenças",
];

export interface ResultadoSubpastas {
  criadas: string[];
  existentes: string[];
  erros: Array<{ nome: string; erro: string }>;
  subpastas: Array<{ id: string; name: string }>;
}

export interface PastaClienteResultado {
  clientId: number;
  folderId: string;
  folderName: string;
  criada: boolean;
  vinculoCriado: boolean;
  subpastas: ResultadoSubpastas;
  duplicadaInterna: Array<{ id: string; name: string }>;
  renomeada?: boolean;
}

export interface EstruturaPasta {
  folderId: string;
  folderName: string;
  parentId: string | null;
  subpastas: Array<{ id: string; name: string }>;
  faltantes: string[];
  duplicadaInterna: Array<{ id: string; name: string }>;
  vinculo: { client_id: number; client_name: string | null; client_cpf: string | null } | null;
  ehPastaCliente: boolean;
  precisaReparo: boolean;
}

/**
 * Abre ou cria a pasta do cliente (nome + CPF) já com as 8 subpastas padrão.
 * Tudo é resolvido no servidor pelo identificador do cliente, então cliques
 * repetidos nunca geram pastas duplicadas e nada existente é apagado.
 */
export function useResolverPastaCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ cliente, parentId }: { cliente: ClienteEncontrado; parentId?: string }) =>
      (await callProxy("ensureClientFolder", {
        clientId: cliente.client_id,
        parentId: parentId || undefined,
      })) as PastaClienteResultado,
    onSuccess: (r) => {
      const novas = r.subpastas?.criadas?.length ?? 0;
      toast.success(
        r.criada
          ? `Pasta criada com ${novas} subpasta${novas === 1 ? "" : "s"}`
          : novas > 0
            ? `Pasta aberta — ${novas} subpasta${novas === 1 ? "" : "s"} que faltava${novas === 1 ? "" : "m"} foi criada`
            : "Pasta do cliente aberta",
      );
      if (r.subpastas?.erros?.length) {
        toast.warning(`Não foi possível criar: ${r.subpastas.erros.map((e) => e.nome).join(", ")}`);
      }
      if (r.duplicadaInterna?.length) {
        toast.warning("Existe uma pasta repetida dentro da pasta deste cliente. Use “Corrigir estrutura” para revisar.");
      }
      invalidateAll(qc);
    },
  });
}

/** Diagnóstico da pasta aberta: subpastas presentes, faltantes e vínculo. */
export function useEstruturaPasta(folderId?: string, enabled = true) {
  return useQuery({
    queryKey: ["drive-estrutura", folderId],
    queryFn: () => callProxy("folderStructure", { folderId }) as Promise<EstruturaPasta>,
    enabled: !!folderId && enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** Cria só as subpastas ausentes (padrão, sugeridas pela IA ou uma única). */
export function useGarantirSubpastas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { folderId: string; nomes?: string[]; clientId?: number; source?: "manual" | "ia" }) =>
      callProxy("ensureSubfolders", params) as Promise<ResultadoSubpastas>,
    onSuccess: (r) => {
      if (r.criadas.length) toast.success(`Criada${r.criadas.length === 1 ? "" : "s"}: ${r.criadas.join(", ")}`);
      else toast.info("Todas as subpastas já existiam");
      if (r.erros.length) toast.warning(`Não foi possível criar: ${r.erros.map((e) => e.nome).join(", ")}`);
      invalidateAll(qc);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Sugestões de subpastas com IA, a partir dos processos do cliente. */
export function useSugerirSubpastas() {
  return useMutation({
    mutationFn: (params: { folderId: string; clientId?: number }) =>
      callProxy("suggestSubfolders", params) as Promise<{
        faltantesPadrao: string[];
        sugestoes: string[];
        existentes: string[];
      }>,
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Reparo individual de pasta antiga: padroniza o nome, vincula e completa subpastas. */
export function useRepararPastaCliente() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { folderId: string; folderName?: string; clientId: number; parentId?: string }) =>
      callProxy("repairClientFolder", params) as Promise<PastaClienteResultado>,
    onSuccess: (r) => {
      toast.success(
        r.renomeada
          ? `Pasta corrigida para “${r.folderName}”`
          : "Pasta vinculada ao cliente e estrutura conferida",
      );
      if (r.duplicadaInterna?.length) {
        toast.warning(`Pasta repetida encontrada dentro: ${r.duplicadaInterna.map((d) => d.name).join(", ")}. Nada foi apagado.`);
      }
      invalidateAll(qc);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRenameFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { fileId: string; name: string }) => callProxy("rename", params),
    onSuccess: () => { toast.success("Renomeado"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useMoveFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: { fileId: string; addParents: string; removeParents: string }) => callProxy("move", params),
    onSuccess: () => { toast.success("Movido"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useTrashFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => callProxy("trashFile", { fileId }),
    onSuccess: () => { toast.success("Movido para a Lixeira"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useRestoreFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => callProxy("restore", { fileId }),
    onSuccess: () => { toast.success("Restaurado"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteForever() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: string) => callProxy("delete", { fileId }),
    onSuccess: () => { toast.success("Excluído permanentemente"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useEmptyTrash() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => callProxy("emptyTrash"),
    onSuccess: () => { toast.success("Lixeira esvaziada"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUploadFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { file: File; parentId?: string }) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Sem sessão");
      const form = new FormData();
      form.append("file", params.file);
      if (params.parentId) form.append("parentId", params.parentId);
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-drive-upload`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: form,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload falhou");
      return data;
    },
    onSuccess: () => { toast.success("Upload concluído"); invalidateAll(qc); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export async function downloadDriveFile(file: DriveFile) {
  const data = await callProxy("downloadUrl", { fileId: file.id });
  const res = await fetch(data.url, { headers: { Authorization: `Bearer ${data.accessToken}` } });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Lista recursivamente todos os arquivos (não-pastas) de uma pasta do Drive,
 * preservando o caminho relativo de subpastas.
 */
export interface DriveWalkItem {
  file: DriveFile;
  /** Caminho relativo dentro da pasta (ex.: "Contratos/Procuração") — vazio na raiz. */
  path: string;
}

export async function walkDriveFolder(folderId: string, maxDepth = 8, maxFiles = 1500): Promise<DriveWalkItem[]> {
  const itens: DriveWalkItem[] = [];
  const fila: { id: string; path: string; depth: number }[] = [{ id: folderId, path: "", depth: 0 }];
  const vistos = new Set([folderId]);
  while (fila.length && itens.length < maxFiles) {
    const no = fila.shift()!;
    const res = (await callProxy("list", { folderId: no.id })) as { files: DriveFile[] };
    for (const f of res.files ?? []) {
      if (f.mimeType === FOLDER_MIME) {
        if (no.depth < maxDepth && !vistos.has(f.id)) {
          vistos.add(f.id);
          fila.push({ id: f.id, path: no.path ? `${no.path}/${f.name}` : f.name, depth: no.depth + 1 });
        }
        continue;
      }
      itens.push({ file: f, path: no.path });
    }
  }
  return itens;
}

/**
 * Baixa TODOS os arquivos de uma pasta do Drive (incluindo subpastas) um a um,
 * do jeito que estão no Drive — sem zip. Nomes levam o prefixo da subpasta.
 * Arquivos nativos do Google (Docs/Sheets/Slides) são ignorados e reportados.
 */
export async function downloadDriveFolder(
  folder: { id: string; name: string },
  onProgress?: (info: { done: number; total: number; current: string }) => void,
): Promise<{ arquivos: number; ignorados: string[] }> {
  const itens = await walkDriveFolder(folder.id);
  const ignorados: string[] = [];
  let done = 0;
  let baixados = 0;
  const lote = 3;

  for (let i = 0; i < itens.length; i += lote) {
    await Promise.all(
      itens.slice(i, i + lote).map(async ({ file, path }) => {
        onProgress?.({ done, total: itens.length, current: file.name });
        if (file.mimeType.startsWith("application/vnd.google-apps.")) {
          ignorados.push(file.name);
          done++;
          return;
        }
        try {
          const data = await callProxy("downloadUrl", { fileId: file.id });
          const res = await fetch(data.url, { headers: { Authorization: `Bearer ${data.accessToken}` } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          const prefixo = path ? `${path.replace(/[\\/:*?"<>|]/g, "-").split("/").join(" - ")} - ` : "";
          a.download = prefixo + file.name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10_000);
          baixados++;
        } catch {
          ignorados.push(file.name);
        }
        done++;
        onProgress?.({ done, total: itens.length, current: file.name });
      }),
    );
    // pequeno intervalo entre lotes para o navegador não descartar downloads
    if (i + lote < itens.length) await new Promise((r) => setTimeout(r, 400));
  }

  if (baixados === 0) throw new Error("Nenhum arquivo pôde ser baixado desta pasta");
  return { arquivos: baixados, ignorados };
}

/**
 * Baixa TODOS os arquivos de uma pasta do Drive (incluindo subpastas) em um único .zip.
 * Arquivos nativos do Google (Docs/Sheets/Slides) são ignorados e reportados.
 */
export async function zipDriveFolder(
  folder: { id: string; name: string },
  onProgress?: (info: { done: number; total: number; current: string }) => void,
): Promise<{ arquivos: number; ignorados: string[] }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const itens = await walkDriveFolder(folder.id);

  // 2) baixa em lotes
  const ignorados: string[] = [];
  let done = 0;
  let baixados = 0;
  const lote = 4;
  for (let i = 0; i < itens.length; i += lote) {
    await Promise.all(
      itens.slice(i, i + lote).map(async ({ file, path }) => {
        onProgress?.({ done, total: itens.length, current: file.name });
        if (file.mimeType.startsWith("application/vnd.google-apps.")) {
          ignorados.push(file.name);
          done++;
          return;
        }
        try {
          const data = await callProxy("downloadUrl", { fileId: file.id });
          const res = await fetch(data.url, { headers: { Authorization: `Bearer ${data.accessToken}` } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          zip.file(path ? `${path}/${file.name}` : file.name, await res.blob());
          baixados++;
        } catch {
          ignorados.push(file.name);
        }
        done++;
        onProgress?.({ done, total: itens.length, current: file.name });
      }),
    );
  }

  if (baixados === 0) throw new Error("Nenhum arquivo pôde ser baixado desta pasta");

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${folder.name.replace(/[\\/:*?"<>|]/g, "-")}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  return { arquivos: baixados, ignorados };
}

// ══════════════════════════════════════════════════════════
// Pasta OFICIAL do escritório (ESCRITÓRIO SCD)
// Nunca é criada pelo sistema — apenas localizada e memorizada por ID.
// ══════════════════════════════════════════════════════════
export interface OfficialFolder {
  folderId: string | null;
  folderName: string;
  configured: boolean;
}

export function useOfficialFolder(enabled = true) {
  return useQuery<OfficialFolder>({
    queryKey: ["drive", "official-folder"],
    queryFn: () => callProxy("getOfficialFolder") as Promise<OfficialFolder>,
    staleTime: 1000 * 60 * 30,
    enabled,
  });
}

export function useRefreshOfficialFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => callProxy("refreshOfficialFolder"),
    onSuccess: (d: any) => {
      if (d?.configured) toast.success(`Pasta oficial vinculada: ${d.folderName}`);
      else toast.error("Pasta oficial não encontrada no Drive conectado");
      qc.invalidateQueries({ queryKey: ["drive", "official-folder"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useSetOfficialFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (folderId: string) => callProxy("setOfficialFolder", { folderId }),
    onSuccess: (d: any) => {
      toast.success(`Pasta oficial definida: ${d.folderName}`);
      qc.invalidateQueries({ queryKey: ["drive", "official-folder"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

// ══════════════════════════════════════════════════════════
// Classificação documental com IA
// ══════════════════════════════════════════════════════════
async function callClassify(op: string, params: Record<string, any> = {}) {
  const { data, error } = await supabase.functions.invoke("drive-classify", { body: { op, params } });
  if (error) {
    const ctx = (error as any)?.context;
    let details = error.message;
    try { if (ctx?.text) details = await ctx.text(); } catch { /* noop */ }
    console.error("[drive-classify] falha:", details);
    throw new Error(details || "Erro na classificação");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export interface Classification {
  ok: boolean;
  moved?: boolean;
  needsReview?: boolean;
  pending?: boolean;
  busy?: boolean;
  logId?: string;
  document_type?: string;
  category?: string;
  confidence?: number;
  reason?: string;
  destinationFolderId?: string;
  destinationFolderName?: string;
  error?: string;
}

export function useClassifyFile() {
  const qc = useQueryClient();
  return useMutation<Classification, Error, { fileId: string; clientFolderId?: string; clientFolderName?: string; apply?: boolean; manual?: boolean }>({
    mutationFn: (params) => callClassify("classify", params) as Promise<Classification>,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["drive"] }); qc.invalidateQueries({ queryKey: ["drive-class-log"] }); },
  });
}

export function useApplyCategory() {
  const qc = useQueryClient();
  return useMutation<any, Error, {
    fileId: string; category: string; clientFolderId?: string; clientFolderName?: string;
    confidence?: number; documentType?: string; reason?: string; source?: string; replaceLogId?: string;
  }>({
    mutationFn: (params) => callClassify("applyCategory", params),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["drive"] }); qc.invalidateQueries({ queryKey: ["drive-class-log"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUndoMove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (logId: string) => callClassify("undo", { logId }),
    onSuccess: () => {
      toast.success("Movimentação desfeita");
      qc.invalidateQueries({ queryKey: ["drive"] });
      qc.invalidateQueries({ queryKey: ["drive-class-log"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export interface OrganizeProposal {
  fileId: string;
  fileName: string;
  mimeType: string;
  category: string | null;
  confidence: number;
  document_type?: string | null;
  folderName?: string;
  error?: string;
}

export function useOrganizeFolder() {
  return useMutation<{ total: number; proposals: OrganizeProposal[] }, Error, { folderId: string }>({
    mutationFn: (params) => callClassify("organizeFolder", params),
    onError: (e: Error) => toast.error(e.message),
  });
}

export interface ClassificationLog {
  id: string;
  action: string;
  file_id: string;
  file_name: string | null;
  document_type: string | null;
  category: string | null;
  confidence: number | null;
  reason: string | null;
  source_folder_id: string | null;
  source_folder_name: string | null;
  destination_folder_id: string | null;
  destination_folder_name: string | null;
  status: string;
  moved: boolean;
  undone: boolean;
  performed_by: string;
  error: string | null;
  created_at: string;
}

export function useClassificationLog(fileId?: string) {
  return useQuery<ClassificationLog[]>({
    queryKey: ["drive-class-log", fileId ?? "all"],
    queryFn: async () => {
      let q = supabase
        .from("drive_classification_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (fileId) q = q.eq("file_id", fileId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as ClassificationLog[];
    },
    staleTime: 1000 * 30,
  });
}

/** Mapa fileId → categoria já classificada (para badges na listagem) */
export function useFileCategoryBadges(fileIds: string[]) {
  const key = [...fileIds].sort().join(",");
  return useQuery<Record<string, { category: string; confidence: number | null; performed_by: string }>>({
    queryKey: ["drive-class-log", "badges", key],
    queryFn: async () => {
      if (!fileIds.length) return {};
      const { data, error } = await supabase
        .from("drive_classification_log")
        .select("file_id, category, confidence, performed_by, created_at, moved")
        .in("file_id", fileIds)
        .eq("moved", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const map: Record<string, any> = {};
      for (const row of data ?? []) {
        if (row.category && !map[row.file_id]) {
          map[row.file_id] = { category: row.category, confidence: row.confidence, performed_by: row.performed_by };
        }
      }
      return map;
    },
    enabled: fileIds.length > 0,
    staleTime: 1000 * 30,
  });
}

