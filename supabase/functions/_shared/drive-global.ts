// Helper para acessar a conexão GLOBAL do Google Drive (compartilhada por todos os usuários).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;

export function adminClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

export async function isUserAdmin(userId: string): Promise<boolean> {
  const sb = adminClient();
  const { data } = await sb.from("user_roles").select("role").eq("user_id", userId);
  return !!data?.some((r: any) => r.role === "admin");
}

/**
 * Retorna um access_token válido da conexão GLOBAL.
 * Faz refresh automático e atualiza a linha global.
 */
export async function getGlobalDriveAccessToken(): Promise<string> {
  const sb = adminClient();
  const { data: row, error } = await sb
    .from("system_integrations")
    .select("access_token, refresh_token, expires_at")
    .eq("provider", "google_drive")
    .maybeSingle();
  if (error || !row || !row.refresh_token) {
    throw new Error("Google Drive não está conectado pelo administrador");
  }

  const expiresAt = row.expires_at ? new Date(row.expires_at).getTime() : 0;
  if (row.access_token && expiresAt > Date.now() + 60_000) {
    return row.access_token as string;
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      client_secret: GOOGLE_CLIENT_SECRET,
      refresh_token: row.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    console.error("[drive-global] refresh error:", data);
    throw new Error("Falha ao renovar token global do Drive. O admin precisa reconectar.");
  }
  const newExpiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
  await sb.from("system_integrations").update({
    access_token: data.access_token,
    expires_at: newExpiresAt,
  }).eq("provider", "google_drive");
  return data.access_token as string;
}
