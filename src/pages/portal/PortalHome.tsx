import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card } from "@/components/ui/card";
import { Scale, FolderOpen, MessageSquare, Bell, ChevronRight, KeyRound, User } from "lucide-react";

function useCount(table: string, filter: (q: any) => any, enabled: boolean, key: string) {
  return useQuery({
    queryKey: ["portal-home-count", key],
    enabled,
    queryFn: async () => {
      let q: any = supabase.from(table as any).select("*", { count: "exact", head: true });
      q = filter(q);
      const { count, error } = await q;
      if (error) return 0;
      return count || 0;
    },
  });
}

export default function PortalHome() {
  const { user } = useAuth();
  const { cliente } = usePortalCliente();
  const nome = (user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Cliente").split(" ")[0];

  const processos = useCount("portal_processos_vinculados", (q) => q.eq("portal_cliente_id", cliente?.id), !!cliente?.id, `proc-${cliente?.id}`);
  const docs = useCount("portal_documentos", (q) => q.eq("portal_cliente_id", cliente?.id).eq("autorizado", true), !!cliente?.id, `docs-${cliente?.id}`);
  const msgs = useCount("client_messages", (q) => q.eq("recipient_id", user?.id).eq("sender_type", "admin").is("read_at", null), !!user, `msgs-${user?.id}`);
  const atualizacoes = useQuery({
    queryKey: ["portal-home-count", `mov-${cliente?.id}`],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data: pcs } = await supabase.from("portal_processos_vinculados" as any).select("id").eq("portal_cliente_id", cliente!.id);
      const ids = (pcs || []).map((p: any) => p.id).filter(Boolean);
      if (!ids.length) return 0;
      const { count } = await supabase.from("portal_movimentacoes" as any).select("id", { count: "exact", head: true }).in("processo_id", ids);
      return count || 0;
    },
  });

  const cards = [
    { title: "Meus Processos", desc: "Andamento dos seus casos", icon: Scale, path: "/portal-cliente/processos", count: processos.data, color: "bg-primary/10 text-primary" },
    { title: "Atualizações", desc: "Novas movimentações", icon: Bell, path: "/portal-cliente/processos", count: atualizacoes.data, color: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    { title: "Documentos", desc: "Arquivos autorizados", icon: FolderOpen, path: "/portal-cliente/documentos", count: docs.data, color: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
    { title: "Mensagens", desc: "Fale com o escritório", icon: MessageSquare, path: "/portal-cliente/mensagens", count: msgs.data, color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { title: "Meu Perfil", desc: "Seus dados de cadastro", icon: User, path: "/portal-cliente/perfil", count: undefined, color: "bg-slate-500/10 text-slate-600 dark:text-slate-400" },
    { title: "Alterar Senha", desc: "Atualize sua senha", icon: KeyRound, path: "/portal-cliente/alterar-senha", count: undefined, color: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs uppercase tracking-wide text-muted-foreground">Bem-vindo(a)</p>
        <h1 className="text-xl font-display font-bold text-foreground mt-0.5">{nome} 👋</h1>
        <p className="text-sm text-muted-foreground">Como podemos te ajudar hoje?</p>
      </div>

      <div className="grid gap-2.5">
        {cards.map((c) => (
          <Link key={c.title} to={c.path} className="block focus:outline-none focus:ring-2 focus:ring-primary rounded-xl">
            <Card className="p-3.5 flex items-center gap-3 hover:border-primary transition-colors active:scale-[0.99]">
              <div className={`p-2.5 rounded-xl ${c.color}`}>
                <c.icon className="w-5 h-5" aria-hidden />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-sm font-semibold text-foreground truncate">{c.title}</h2>
                <p className="text-xs text-muted-foreground truncate">{c.desc}</p>
              </div>
              {typeof c.count === "number" && c.count > 0 && (
                <span className="text-xs font-bold text-primary bg-primary/10 rounded-full min-w-7 h-7 px-2 flex items-center justify-center">
                  {c.count}
                </span>
              )}
              <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" aria-hidden />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
