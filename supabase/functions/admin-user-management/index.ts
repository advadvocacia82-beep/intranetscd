import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireApprovedUser, corsHeaders } from "../_shared/auth.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let ctx;
  try {
    ctx = await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  // Admin only (service-role also allowed)
  if (!ctx.isAdmin && !ctx.isServiceRole) {
    return json({ error: "Forbidden: admin only" }, 403);
  }

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let body: any = {};
  try { body = await req.json(); } catch { body = {}; }
  const action = body?.action as string;

  try {
    if (action === "list_emails") {
      // List all auth users (paginated, up to 1000 here is enough for an SMB intranet)
      const emails: Record<string, string> = {};
      let page = 1;
      const perPage = 200;
      while (true) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) throw error;
        for (const u of data.users) emails[u.id] = u.email ?? "";
        if (data.users.length < perPage) break;
        page += 1;
        if (page > 20) break; // safety cap
      }
      return json({ emails });
    }

    if (action === "set_password") {
      const userId = body?.user_id as string;
      const password = body?.password as string;
      if (!userId || !password || password.length < 6) {
        return json({ error: "user_id e senha (min 6) obrigatórios" }, 400);
      }
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) throw error;

      await admin.from("activity_logs").insert({
        admin_user_id: ctx.userId,
        target_user_id: userId,
        action: "password_reset",
        details: "Senha redefinida pelo administrador",
      });
      return json({ success: true });
    }

    if (action === "send_reset_email") {
      const email = body?.email as string;
      if (!email) return json({ error: "email obrigatório" }, 400);
      const { error } = await admin.auth.resetPasswordForEmail(email, {
        redirectTo: body?.redirect_to ?? undefined,
      });
      if (error) throw error;
      return json({ success: true });
    }

    return json({ error: "action inválida" }, 400);
  } catch (err: any) {
    console.error("admin-user-management error:", err);
    return json({ error: err?.message ?? String(err) }, 500);
  }
});
