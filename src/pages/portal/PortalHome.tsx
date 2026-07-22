import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { usePortalCliente } from "@/hooks/usePortalCliente";
import { Scale, FolderOpen, MessageSquare, Bell, KeyRound, User } from "lucide-react";

const SERIF = "'Libre Baskerville', Georgia, serif";
const SANS = "'IBM Plex Sans', system-ui, sans-serif";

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

const fmt = (n: number | undefined) =>
  typeof n === "number" && n > 0 ? String(n).padStart(2, "0") : null;

export default function PortalHome() {
  const { user } = useAuth();
  const { cliente } = usePortalCliente();
  const nome = (cliente?.nome || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Cliente").split(" ")[0];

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
    (q) => q.eq("recipient_id", user?.id).eq("sender_type", "admin").is("read_at", null),
    !!user,
    `msgs-${user?.id}`,
  );
  const atualizacoes = useQuery({
    queryKey: ["portal-home-count", `mov-${cliente?.id}`],
    enabled: !!cliente?.id,
    queryFn: async () => {
      const { data: pcs } = await supabase
        .from("portal_processos_vinculados" as any)
        .select("id")
        .eq("portal_cliente_id", cliente!.id);
      const ids = (pcs || []).map((p: any) => p.id).filter(Boolean);
      if (!ids.length) return 0;
      const { count } = await supabase
        .from("portal_movimentacoes" as any)
        .select("id", { count: "exact", head: true })
        .in("processo_id", ids);
      return count || 0;
    },
  });

  const mainCards = [
    {
      title: "Meus Processos",
      desc: "Acompanhe o andamento das suas causas",
      icon: Scale,
      path: "/portal-cliente/processos",
      badge: fmt(processos.data),
      badgeTone: "primary" as const,
    },
    {
      title: "Atualizações",
      desc: "Últimas movimentações importantes",
      icon: Bell,
      path: "/portal-cliente/processos",
      badge: fmt(atualizacoes.data),
      badgeTone: (atualizacoes.data && atualizacoes.data > 0 ? "alert" : "primary") as "alert" | "primary",
    },
    {
      title: "Documentos",
      desc: "Contratos, procurações e laudos",
      icon: FolderOpen,
      path: "/portal-cliente/documentos",
      badge: fmt(docs.data),
      badgeTone: "primary" as const,
    },
    {
      title: "Mensagens",
      desc: "Fale diretamente com seu advogado",
      icon: MessageSquare,
      path: "/portal-cliente/mensagens",
      badge: msgs.data && msgs.data > 0 ? "Novo" : null,
      badgeTone: "primary" as const,
    },
  ];

  const smallCards = [
    { title: "Meu Perfil", desc: "Dados cadastrais", icon: User, path: "/portal-cliente/perfil" },
    { title: "Segurança", desc: "Alterar minha senha", icon: KeyRound, path: "/portal-cliente/alterar-senha" },
  ];

  return (
    <div className="w-full max-w-[720px] mx-auto space-y-8 animate-in fade-in duration-500" style={{ fontFamily: SANS }}>
      {/* Greeting */}
      <section className="border-b border-[hsl(var(--border))] pb-6">
        <p className="text-[11px] tracking-[0.2em] text-muted-foreground font-medium uppercase">Portal do Cliente</p>
        <h1 className="mt-2 text-3xl text-foreground leading-tight" style={{ fontFamily: SERIF, fontWeight: 700 }}>
          Bem-vindo(a), {nome}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Acompanhe seus processos, documentos e mensagens de forma simples e segura.
        </p>
      </section>

      {/* Hub */}
      <div className="grid grid-cols-1 gap-4">
        {mainCards.map((c) => (
          <Link
            key={c.title}
            to={c.path}
            className="group flex items-center p-5 bg-[hsl(var(--muted))] hover:bg-card border-2 border-transparent hover:border-primary/25 rounded-2xl transition-all duration-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            <div className="w-12 h-12 bg-card rounded-xl flex items-center justify-center shadow-sm group-hover:bg-primary transition-colors shrink-0">
              <c.icon className="w-6 h-6 text-primary group-hover:text-primary-foreground" aria-hidden />
            </div>
            <div className="ml-4 flex-1 min-w-0">
              <h2 className="text-lg text-foreground leading-tight" style={{ fontFamily: SERIF, fontWeight: 700 }}>
                {c.title}
              </h2>
              <p className="text-sm text-muted-foreground truncate">{c.desc}</p>
            </div>
            {c.badge && (
              <span
                className={`ml-3 shrink-0 px-3 py-1 rounded-full text-xs font-bold ${
                  c.badgeTone === "alert"
                    ? "bg-destructive text-destructive-foreground"
                    : "bg-primary text-primary-foreground"
                }`}
              >
                {c.badge}
              </span>
            )}
          </Link>
        ))}

        <div className="grid grid-cols-2 gap-4">
          {smallCards.map((c) => (
            <Link
              key={c.title}
              to={c.path}
              className="group flex flex-col p-5 bg-[hsl(var(--muted))] hover:bg-card border-2 border-transparent hover:border-primary/25 rounded-2xl transition-all duration-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              <div className="w-10 h-10 bg-card rounded-lg flex items-center justify-center mb-3 shadow-sm group-hover:bg-primary transition-colors">
                <c.icon className="w-5 h-5 text-primary group-hover:text-primary-foreground" aria-hidden />
              </div>
              <h2 className="text-base text-foreground" style={{ fontFamily: SERIF, fontWeight: 700 }}>
                {c.title}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">{c.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
