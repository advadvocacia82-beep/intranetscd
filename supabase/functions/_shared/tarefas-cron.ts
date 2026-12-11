// Quem pode acionar as rotinas agendadas de tarefas (`tarefas-avisos`, `tarefas-assistente`):
//  - o agendamento do banco (cabeçalho x-tarefas-cron = código guardado em `tarefas_cron_token`);
//  - o agendador da plataforma (LOVABLE_CRON_SECRET) ou a chave de serviço.
// Nenhum secret novo: o código do agendamento vive só no banco, fora do alcance dos usuários.
import { authenticateCronRequest } from "./cron-auth.ts";

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function chamadaAgendada(req: Request, sb: any): Promise<boolean> {
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const servico = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (servico && (bearer === servico || req.headers.get("x-service-role-key") === servico)) return true;
  if (Deno.env.get("LOVABLE_CRON_SECRET") && authenticateCronRequest(req) === null) return true;
  const enviado = (req.headers.get("x-tarefas-cron") || "").trim();
  if (enviado.length < 32) return false;
  const { data } = await sb.from("tarefas_cron_token").select("token").eq("id", 1).maybeSingle();
  const guardado = String(data?.token || "");
  return guardado.length >= 32 && iguais(enviado, guardado);
}
