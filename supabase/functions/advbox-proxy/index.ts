import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ADVBOX_BASE_URL = "https://app.advbox.com.br/api/v1";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Onda 1 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    // Validate user auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get ADVBOX token
    const advboxToken = Deno.env.get("ADVBOX_API_TOKEN");
    if (!advboxToken) {
      return new Response(JSON.stringify({ error: "ADVBOX API token not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse request
    const url = new URL(req.url);
    const endpoint = url.searchParams.get("endpoint");
    if (!endpoint) {
      return new Response(JSON.stringify({ error: "Missing endpoint parameter" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Whitelist of allowed endpoints
    const allowedPrefixes = [
      "customers",
      "lawsuits",
      "history",
      "movements",
      "last_movements",
      "publications",
      "transactions",
      "settings",
      "posts",
      "categories",
      "cost-centers",
      "banks",
    ];
    const endpointBase = endpoint.split("/")[0];

    // Gravações no ADVBox não podem ser desfeitas: leitura é livre para aprovados, mas gravar exige papel.
    if (req.method !== "GET") {
      const userId = String((claimsData.claims as any).sub || "");
      const [{ data: admin }, { data: papel }, { data: perfil }] = await Promise.all([
        supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
        supabase.rpc("get_financial_role", { _user_id: userId }),
        supabase.from("profiles").select("approved").eq("user_id", userId).maybeSingle(),
      ]);
      const aprovado = !!admin || !!(perfil as any)?.approved;
      const podeFinanceiro = !!admin || papel === "operator" || papel === "manager";
      const permitido =
        !!admin ||
        (aprovado && req.method === "POST" && endpointBase === "posts") ||            // criar tarefa
        (podeFinanceiro && endpointBase === "transactions" && req.method !== "DELETE"); // lançamento financeiro
      if (!permitido) {
        return new Response(JSON.stringify({ error: "Sem permissão para alterar dados no ADVBox." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }
    if (!allowedPrefixes.includes(endpointBase)) {
      return new Response(JSON.stringify({ error: "Endpoint not allowed" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build ADVBOX URL with forwarded query params
    const advboxUrl = new URL(`${ADVBOX_BASE_URL}/${endpoint}`);
    for (const [key, value] of url.searchParams.entries()) {
      if (key !== "endpoint") {
        advboxUrl.searchParams.set(key, value);
      }
    }

    // Forward the request
    const advboxResponse = await fetch(advboxUrl.toString(), {
      method: req.method === "GET" ? "GET" : req.method,
      headers: {
        Authorization: `Bearer ${advboxToken}`,
        "Content-Type": "application/json",
      },
      ...(req.method !== "GET" && req.body ? { body: await req.text() } : {}),
    });

    const responseData = await advboxResponse.text();

    return new Response(responseData, {
      status: advboxResponse.status,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("advbox-proxy error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
