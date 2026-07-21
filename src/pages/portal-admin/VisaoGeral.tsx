import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Users, ShieldCheck, Ban, MessageSquare, FileText, Clock, Send } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function VisaoGeral() {
  const { data, isLoading } = useQuery({
    queryKey: ["portal-admin-overview"],
    queryFn: async () => {
      const [clientes, ativos, bloq, convites, movs, docs] = await Promise.all([
        supabase.from("portal_clientes" as any).select("id", { count: "exact", head: true }),
        supabase.from("portal_clientes" as any).select("id", { count: "exact", head: true }).eq("status", "ativo").eq("bloqueado", false),
        supabase.from("portal_clientes" as any).select("id", { count: "exact", head: true }).eq("bloqueado", true),
        supabase.from("portal_convites" as any).select("id", { count: "exact", head: true }).in("status", ["enviado", "visualizado", "iniciado"]),
        supabase.from("portal_movimentacoes" as any).select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
        supabase.from("portal_documentos" as any).select("id", { count: "exact", head: true }),
      ]);
      return {
        total: clientes.count ?? 0,
        ativos: ativos.count ?? 0,
        bloqueados: bloq.count ?? 0,
        convitesAbertos: convites.count ?? 0,
        movs7d: movs.count ?? 0,
        docs: docs.count ?? 0,
      };
    },
  });

  const kpis = [
    { icon: Users, label: "Clientes cadastrados", value: data?.total ?? 0, color: "text-primary" },
    { icon: ShieldCheck, label: "Ativos", value: data?.ativos ?? 0, color: "text-green-600" },
    { icon: Ban, label: "Bloqueados", value: data?.bloqueados ?? 0, color: "text-red-600" },
    { icon: Send, label: "Convites abertos", value: data?.convitesAbertos ?? 0, color: "text-blue-600" },
    { icon: MessageSquare, label: "Atualizações (7 dias)", value: data?.movs7d ?? 0, color: "text-amber-600" },
    { icon: FileText, label: "Documentos", value: data?.docs ?? 0, color: "text-purple-600" },
  ];

  if (isLoading) return <div className="grid grid-cols-2 md:grid-cols-3 gap-4">{Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <div className={`p-2 rounded-lg bg-muted ${k.color}`}><k.icon size={22} /></div>
              <div>
                <p className="text-xs text-muted-foreground">{k.label}</p>
                <p className="text-2xl font-bold">{k.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="p-4 flex items-start gap-3 text-sm">
          <Clock className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Automação horária ativa</p>
            <p className="text-muted-foreground">O sistema sincroniza processos, detecta novas movimentações e envia atualizações pelo WhatsApp automaticamente a cada hora. Use as abas acima para gerenciar o portal manualmente.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
