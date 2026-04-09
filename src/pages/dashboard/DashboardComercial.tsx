import { useMemo } from "react";
import { motion } from "framer-motion";
import { BarChart3, Users, Briefcase, TrendingUp, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAdvboxCustomers, useAdvboxAllLawsuits } from "@/hooks/useAdvbox";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format, parseISO, startOfMonth, isAfter, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";

export default function DashboardComercial() {
  const { data: customersData, isLoading: loadingCustomers, isError: errorCustomers } = useAdvboxCustomers({ limit: "500" });
  const { data: lawsuitsData, isLoading: loadingLawsuits, isError: errorLawsuits } = useAdvboxAllLawsuits();
  const queryClient = useQueryClient();

  const customers = customersData?.data || [];
  const totalCustomers = customersData?.totalCount || customers.length;
  const lawsuits = lawsuitsData?.data || [];
  const totalLawsuits = lawsuitsData?.totalCount || lawsuits.length;

  const isLoading = loadingCustomers || loadingLawsuits;

  console.log("Dashboard Comercial - Clientes:", customers.length, "Processos:", lawsuits.length);

  const now = new Date();
  const sixMonthsAgo = subMonths(startOfMonth(now), 5);

  // New clients this month
  const newClientsMonth = useMemo(() => {
    const monthStart = startOfMonth(now);
    return customers.filter((c: any) => {
      const created = c.created_at || c.date_created;
      return created && isAfter(parseISO(created), monthStart);
    }).length;
  }, [customers]);

  // Active lawsuits
  const activeLawsuits = useMemo(() => lawsuits.filter((l: any) => !l.status_closure).length, [lawsuits]);

  // New lawsuits this month
  const newLawsuitsMonth = useMemo(() => {
    const monthStart = startOfMonth(now);
    return lawsuits.filter((l: any) => {
      const created = l.created_at || l.date_created;
      return created && isAfter(parseISO(created), monthStart);
    }).length;
  }, [lawsuits]);

  // Clients grouped by month (last 6 months)
  const clientsByMonth = useMemo(() => {
    const months: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      months[format(d, "yyyy-MM")] = 0;
    }
    customers.forEach((c: any) => {
      const created = c.created_at || c.date_created;
      if (!created) return;
      const key = format(parseISO(created), "yyyy-MM");
      if (key in months) months[key]++;
    });
    return Object.entries(months).map(([key, count]) => ({
      mes: format(parseISO(key + "-01"), "MMM", { locale: ptBR }),
      clientes: count,
    }));
  }, [customers]);

  // Lawsuits grouped by month (last 6 months)
  const lawsuitsByMonth = useMemo(() => {
    const months: Record<string, number> = {};
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(now, i);
      months[format(d, "yyyy-MM")] = 0;
    }
    lawsuits.forEach((l: any) => {
      const created = l.created_at || l.date_created;
      if (!created) return;
      const key = format(parseISO(created), "yyyy-MM");
      if (key in months) months[key]++;
    });
    return Object.entries(months).map(([key, count]) => ({
      mes: format(parseISO(key + "-01"), "MMM", { locale: ptBR }),
      processos: count,
    }));
  }, [lawsuits]);

  // Last 5 clients
  const recentClients = useMemo(() => {
    return [...customers]
      .sort((a: any, b: any) => {
        const da = a.created_at || a.date_created || "";
        const db = b.created_at || b.date_created || "";
        return db.localeCompare(da);
      })
      .slice(0, 10);
  }, [customers]);

  const recentLawsuits = useMemo(() => {
    return [...lawsuits]
      .sort((a: any, b: any) => {
        const da = a.created_at || a.date_created || "";
        const db = b.created_at || b.date_created || "";
        return db.localeCompare(da);
      })
      .slice(0, 10);
  }, [lawsuits]);

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["advbox"] });
  };

  const kpis = [
    { label: "Total de Clientes", value: String(totalCustomers), icon: Users, color: "text-primary" },
    { label: "Novos Clientes (Mês)", value: String(newClientsMonth), icon: TrendingUp, color: "text-primary" },
    { label: "Processos Ativos", value: String(activeLawsuits), icon: Briefcase, color: "text-primary" },
    { label: "Novos Processos (Mês)", value: String(newLawsuitsMonth), icon: BarChart3, color: "text-primary" },
  ];

  return (
    <div className="max-w-[1400px] space-y-6">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-4">
        <div className="p-3 rounded-xl bg-primary/10 text-primary"><BarChart3 size={24} /></div>
        <div className="flex-1">
          <h1 className="text-2xl font-display font-bold text-foreground">Dashboard Comercial</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Captação de clientes e processos — dados reais do ADVBOX</p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} className="gap-2">
          <RefreshCw size={14} /> Atualizar
        </Button>
      </motion.div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div key={kpi.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Card className="bg-card border-border">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="p-2.5 rounded-xl bg-primary/10"><kpi.icon size={20} className={kpi.color} /></div>
                <div>
                  <p className="text-xs text-muted-foreground">{kpi.label}</p>
                  {isLoading ? <Skeleton className="h-7 w-16 mt-1" /> : <p className="text-xl font-bold text-foreground">{kpi.value}</p>}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {(errorCustomers || errorLawsuits) && (
        <Card className="border-destructive bg-destructive/5">
          <CardContent className="p-4 text-sm text-destructive">Erro ao carregar dados do ADVBOX. Verifique a integração.</CardContent>
        </Card>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Clientes por Mês</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            {isLoading ? (
              <div className="flex items-center justify-center h-full"><Skeleton className="h-[250px] w-full" /></div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={clientsByMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="clientes" name="Clientes" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader><CardTitle className="text-sm">Processos Novos por Mês</CardTitle></CardHeader>
          <CardContent className="h-[300px]">
            {isLoading ? (
              <div className="flex items-center justify-center h-full"><Skeleton className="h-[250px] w-full" /></div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lawsuitsByMonth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="mes" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                  <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="processos" name="Processos" fill="hsl(215, 80%, 42%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Clients */}
      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Users size={16} />Últimos Clientes Cadastrados</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : recentClients.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">Sem dados disponíveis</p>
          ) : (
            <div className="space-y-3">
              {recentClients.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div>
                    <p className="text-sm font-medium text-foreground">{c.name || c.nome || "Sem nome"}</p>
                    <p className="text-xs text-muted-foreground">{c.email || c.cpf_cnpj || ""}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {c.created_at || c.date_created ? format(parseISO(c.created_at || c.date_created), "dd/MM/yyyy") : "—"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Lawsuits */}
      <Card className="bg-card border-border">
        <CardHeader><CardTitle className="text-sm flex items-center gap-2"><Briefcase size={16} />Últimos Processos Cadastrados</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : recentLawsuits.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-4">Sem dados disponíveis</p>
          ) : (
            <div className="space-y-3">
              {recentLawsuits.map((l: any) => {
                const clientName = Array.isArray(l.customers) && l.customers.length > 0
                  ? l.customers.map((c: any) => c.name || c.nome || "").filter(Boolean).join(", ")
                  : "";
                return (
                  <div key={l.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <div>
                      <p className="text-sm font-medium text-foreground">{l.process_number || l.numero_processo || "Sem número"}</p>
                      {clientName && <p className="text-xs text-foreground/70">{clientName}</p>}
                      <p className="text-xs text-muted-foreground">{l.type || l.tipo || ""}</p>
                    </div>
                    <Badge variant="secondary" className="text-xs">
                      {l.created_at || l.date_created ? format(parseISO(l.created_at || l.date_created), "dd/MM/yyyy") : "—"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
