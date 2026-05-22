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
    staleTime: 1000 * 30,
    enabled,
  });
}

export function useDriveSearch(query: string, mimeKey: MimeFilterKey = "todos", enabled = true) {
  return useQuery({
    queryKey: ["drive", "search", query, mimeKey],
    queryFn: () => callProxy("search", { query, mimeType: MIME_FILTERS[mimeKey] || undefined }) as Promise<{ files: DriveFile[] }>,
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
