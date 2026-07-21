import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Card } from "@/components/ui/card";
import { Scale, FolderOpen, MessageSquare, Bell, ChevronRight, KeyRound } from "lucide-react";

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

  const processos = useCount(
    "portal_processos_vinculados",
    (q) => q.eq("portal_cliente_id", cliente?.id),
    !!cliente?.id,
    `proc-${cliente?.id}`,
  );
  const docs = useCount(
    "portal_documentos",
    (q) => q.eq("portal_cliente_id", cliente?.id).eq("autorizado", true),
    !!cliente?.id,
    `docs-${cliente?.id}`,
  );
  const msgs = useCount(
    "client_messages",
    (q) => q.eq("sender_type", "admin").is("read_at", null),
    !!user,
    `msgs-${user?.id}`,
  );
  const atualizacoes = useQuery({
    queryKey: ["portal-home-count", `mov-${cliente?.id}`],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data: processosCliente, error: procError } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("id")
        .eq("portal_cliente_id", cliente!.id);
      if (procError) return 0;
      const ids = (processosCliente || []).map((p: any) => p.id).filter(Boolean);
      if (!ids.length) return 0;
      const { count, error } = await supabase
        .from("portal_movimentacoes" as any)
        .select("id", { count: "exact", head: true })
        .in("processo_id", ids);
      if (error) return 0;
      return count || 0;
    },
  });

  const cards = [
    { title: "Meus Processos", desc: "Veja o andamento dos seus casos", icon: Scale, path: "/portal-cliente/processos", count: processos.data, color: "bg-primary/10 text-primary" },
    { title: "Atualizações", desc: "Movimentações recentes", icon: Bell, path: "/portal-cliente/processos", count: atualizacoes.data, color: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
    { title: "Documentos", desc: "Arquivos autorizados", icon: FolderOpen, path: "/portal-cliente/documentos", count: docs.data, color: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
    { title: "Mensagens", desc: "Fale com o escritório", icon: MessageSquare, path: "/portal-cliente/mensagens", count: msgs.data, color: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
    { title: "Alterar senha", desc: "Atualize sua senha de acesso", icon: KeyRound, path: "/portal-cliente/alterar-senha", count: undefined, color: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">Olá,</p>
        <h1 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
          {nome} 👋
        </h1>
        <p className="text-base text-muted-foreground mt-1">
          Como podemos te ajudar hoje?
        </p>
      </div>

      <div className="grid gap-3">
        {cards.map((c) => (
          <Link key={c.title} to={c.path} className="block focus:outline-none focus:ring-2 focus:ring-primary rounded-2xl">
            <Card className="p-5 flex items-center gap-4 hover:border-primary transition-colors active:scale-[0.99]">
              <div className={`p-3 rounded-2xl ${c.color}`}>
                <c.icon className="w-7 h-7" aria-hidden />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-lg font-semibold text-foreground truncate">{c.title}</h2>
                <p className="text-sm text-muted-foreground truncate">{c.desc}</p>
              </div>
              {typeof c.count === "number" && c.count > 0 && (
                <span className="text-sm font-bold text-primary bg-primary/10 rounded-full min-w-8 h-8 px-2 flex items-center justify-center">
                  {c.count}
                </span>
              )}
              <ChevronRight className="w-6 h-6 text-muted-foreground shrink-0" aria-hidden />
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
