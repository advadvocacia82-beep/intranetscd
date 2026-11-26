import React, { useMemo } from "react";
import { MessageCircle, Bot, TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { useConversations } from "@/hooks/useWhatsapp";
import { supabase } from "@/integrations/supabase/client";
import { subDays, format, isAfter } from "date-fns";
import { ptBR } from "date-fns/locale";

function KpiCard({ title, value, icon: Icon, description }: { title: string; value: string | number; icon: any; description?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
          <Icon size={18} className="text-muted-foreground" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-bold">{value}</p>
        {description && <p className="text-xs text-muted-foreground mt-1">{description}</p>}
      </CardContent>
    </Card>
  );
}

export default function AnalyticsTab() {
  const { data: allConvs = [] } = useConversations("atendimento");
  const { data: waConvs = [] } = useConversations("atendimento", "whatsapp");
  const [aiStats, setAiStats] = React.useState<{ total: number; aiResponded: number } | null>(null);

  const last30 = subDays(new Date(), 30);

  const recentConvs = allConvs.filter((c) => c.last_message_at && isAfter(new Date(c.last_message_at), last30));

  React.useEffect(() => {
    const load = async () => {
      // whatsapp_messages tem dezenas de milhares de linhas — usar HEAD count em vez de baixar tudo
      const baseFilter = supabase
        .from("whatsapp_messages")
        .select("*", { count: "exact", head: true })
        .eq("sector", "atendimento") // só a conta do Escritório (antes somava também o Comercial)
        .eq("is_from_contact", false);
      const [{ count: total }, { count: aiResponded }] = await Promise.all([
        baseFilter,
        supabase
          .from("whatsapp_messages")
          .select("*", { count: "exact", head: true })
          .eq("sector", "atendimento")
          .eq("is_from_contact", false)
          .eq("is_ai_response", true),
      ]);
      setAiStats({ total: total ?? 0, aiResponded: aiResponded ?? 0 });
    };
    load();
  }, []);

  const aiRate = aiStats && aiStats.total > 0 ? Math.round((aiStats.aiResponded / aiStats.total) * 100) : 0;

  // Build daily data
  const dailyData = useMemo(() => {
    const days: { date: string; mensagens: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = subDays(new Date(), i);
      const dayStr = format(d, "dd/MM", { locale: ptBR });
      const count = allConvs.filter((c) => {
        if (!c.last_message_at) return false;
        const cd = new Date(c.last_message_at);
        return format(cd, "dd/MM") === dayStr;
      }).length;
      days.push({ date: dayStr, mensagens: count });
    }
    return days;
  }, [allConvs]);

  const channelData = [
    { name: "WhatsApp", value: waConvs.length, color: "#22c55e" },
  ].filter((d) => d.value > 0);

  return (
    <div className="p-4 space-y-6 text-[hsl(var(--wa-text-primary))]">
      <h2 className="font-semibold text-lg" style={{ fontFamily: "'Syne', sans-serif" }}>Analytics</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard title="Total de Conversas" value={allConvs.length} icon={MessageCircle} />
        <KpiCard title="Ativas (30 dias)" value={recentConvs.length} icon={TrendingUp} description="Com mensagem recente" />
        <KpiCard title="WhatsApp" value={waConvs.length} icon={MessageCircle} />
        <KpiCard title="Mensagens enviadas pela IA" value={`${aiRate}%`} icon={Bot} description={`${aiStats?.aiResponded || 0} de ${aiStats?.total || 0} mensagens`} />
      </div>
      <Card>
        <CardHeader><CardTitle className="text-sm">Conversas por Dia (30 dias)</CardTitle></CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={dailyData}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} interval={6} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="mensagens" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      {channelData.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm">Divisão por Canal</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-6">
            <PieChart width={140} height={140}>
              <Pie data={channelData} cx={65} cy={65} innerRadius={40} outerRadius={65} dataKey="value">
                {channelData.map((entry, index) => <Cell key={index} fill={entry.color} />)}
              </Pie>
            </PieChart>
            <div className="space-y-2">
              {channelData.map((d) => (
                <div key={d.name} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-sm">{d.name}: <strong>{d.value}</strong></span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
