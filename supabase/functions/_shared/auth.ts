// Helper centralizado de autenticação para Edge Functions.
// Uso: const { userId, isAdmin, approved } = await requireApprovedUser(req);
// Lança Response (401/403) em caso de falha — chamador deve fazer try/catch
// e retornar o erro diretamente, ex:
//   try { ctx = await requireApprovedUser(req); }
//   catch (resp) { if (resp instanceof Response) return resp; throw resp; }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-service-role-key, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

export interface AuthContext {
  userId: string;
  email: string | null;
  isAdmin: boolean;
  approved: boolean;
  isServiceRole: boolean;
}

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Valida JWT, retorna userId. Lança 401 se inválido.
 * Aceita bypass via header x-service-role-key (para chamadas internas/cron).
 */
export async function requireUser(req: Request): Promise<AuthContext> {
  // Bypass para chamadas internas (cron, outras edge functions)
  const serviceKey = req.headers.get("x-service-role-key");
  if (serviceKey && serviceKey === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) {
    return {
      userId: "service-role",
      email: null,
      isAdmin: true,
      approved: true,
      isServiceRole: true,
    };
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw jsonResponse({ error: "Unauthorized: missing bearer token" }, 401);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );

  const token = authHeader.replace("Bearer ", "");
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) {
    throw jsonResponse({ error: "Unauthorized: invalid token" }, 401);
  }

  return {
    userId: data.claims.sub as string,
    email: (data.claims.email as string) ?? null,
    isAdmin: false,
    approved: false,
    isServiceRole: false,
  };
}

/**
 * Valida JWT + checa profiles.approved=true OU role=admin.
 * 401 se token inválido. 403 se não aprovado e não admin.
 */
export async function requireApprovedUser(req: Request): Promise<AuthContext> {
  const base = await requireUser(req);
  if (base.isServiceRole) return base;

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const [{ data: profile }, { data: roles }] = await Promise.all([
    admin.from("profiles").select("approved").eq("user_id", base.userId).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", base.userId),
  ]);

  const isAdmin = !!roles?.some((r: any) => r.role === "admin");
  const approved = !!profile?.approved;

  if (!isAdmin && !approved) {
    throw jsonResponse(
      { error: "Forbidden: account pending admin approval" },
      403
    );
  }

  return { ...base, isAdmin, approved };
}
