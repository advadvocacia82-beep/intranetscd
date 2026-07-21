import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import ModulePage from "@/components/layout/ModulePage";
import { Activity, Users, Clock, TrendingUp, Download } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import ExportMenu from "@/components/financeiro/ExportMenu";

type PeriodKey = "hoje" | "ontem" | "7d" | "30d";

function periodRange(p: PeriodKey): { start: Date; end: Date } {
  const end = new Date();
  const start = new Date();
  if (p === "hoje") start.setHours(0, 0, 0, 0);
  else if (p === "ontem") {
    start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() - 1); end.setHours(23, 59, 59, 999);
  } else if (p === "7d") start.setDate(start.getDate() - 7);
  else if (p === "30d") start.setDate(start.getDate() - 30);
  return { start, end };
}

function fmtDuration(sec: number): string {
  if (!sec || sec < 60) return `${Math.round(sec || 0)}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m}min`;
}

const COLORS = ["hsl(var(--primary))", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#6366f1", "#ec4899", "#14b8a6"];

export default function ProdutividadeUsuarios() {
  const [period, setPeriod] = useState<PeriodKey>("hoje");
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const { start, end } = periodRange(period);

  const { data: profiles = [] } = useQuery({
    queryKey: ["all-profiles-basic"],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("user_id, full_name, avatar_url, approved");
      return data ?? [];
    },
  });

  const { data: sessions = [] } = useQuery({
    queryKey: ["prod-sessions", period],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_sessions")
        .select("*")
        .gte("started_at", start.toISOString())
        .lte("started_at", end.toISOString())
        .order("started_at", { ascending: false })
        .limit(5000);
      return data ?? [];
    },
  });

  const { data: events = [] } = useQuery({
    queryKey: ["prod-events", period],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_activity_events")
        .select("*")
        .gte("created_at", start.toISOString())
        .lte("created_at", end.toISOString())
        .order("created_at", { ascending: false })
        .limit(10000);
      return data ?? [];
    },
  });

  const profileMap = useMemo(() => {
    const m = new Map<string, any>();
    profiles.forEach((p: any) => m.set(p.user_id, p));
    return m;
  }, [profiles]);

  // Aggregate per user
  const perUser = useMemo(() => {
    const map = new Map<string, { user_id: string; active: number; idle: number; events: number; sessions: number; lastSeen: string | null }>();
    sessions.forEach((s: any) => {
      const cur = map.get(s.user_id) ?? { user_id: s.user_id, active: 0, idle: 0, events: 0, sessions: 0, lastSeen: null };
      cur.active += s.active_seconds || 0;
      cur.idle += s.idle_seconds || 0;
      cur.sessions += 1;
      if (!cur.lastSeen || s.last_seen_at > cur.lastSeen) cur.lastSeen = s.last_seen_at;
      map.set(s.user_id, cur);
    });
    events.forEach((e: any) => {
      const cur = map.get(e.user_id) ?? { user_id: e.user_id, active: 0, idle: 0, events: 0, sessions: 0, lastSeen: null };
      cur.events += 1;
      map.set(e.user_id, cur);
    });
    return Array.from(map.values())
      .map((r) => ({ ...r, name: profileMap.get(r.user_id)?.full_name || "Sem nome" }))
      .sort((a, b) => b.active - a.active);
  }, [sessions, events, profileMap]);

  const filteredUsers = perUser.filter((u) =>
    !search || u.name.toLowerCase().includes(search.toLowerCase()),
  );

  const totalActive = perUser.reduce((s, u) => s + u.active, 0);
  const totalEvents = perUser.reduce((s, u) => s + u.events, 0);
  const onlineThreshold = Date.now() - 2 * 60 * 1000;
  const online = sessions.filter((s: any) => !s.ended_at && new Date(s.last_seen_at).getTime() > onlineThreshold);
  const onlineUserIds = new Set(online.map((s: any) => s.user_id));

  // Chart: hours per module
  const byModule = useMemo(() => {
    const map: Record<string, number> = {};
    events.forEach((e: any) => {
      if (!e.module) return;
      map[e.module] = (map[e.module] || 0) + 1;
    });
    return Object.entries(map).map(([mod, count]) => ({ mod, count })).sort((a, b) => b.count - a.count);
  }, [events]);

  // Chart: events per day
  const byDay = useMemo(() => {
    const map: Record<string, number> = {};
    events.forEach((e: any) => {
      const d = format(new Date(e.created_at), "dd/MM");
      map[d] = (map[d] || 0) + 1;
    });
    return Object.entries(map).map(([d, count]) => ({ d, count }));
  }, [events]);

  // Detail per selected user
  const userSessions = useMemo(() => sessions.filter((s: any) => s.user_id === selectedUser), [sessions, selectedUser]);
  const userEvents = useMemo(() => events.filter((e: any) => e.user_id === selectedUser).slice(0, 200), [events, selectedUser]);
  const userModules = useMemo(() => {
    const map: Record<string, number> = {};
    userEvents.forEach((e: any) => { if (e.module) map[e.module] = (map[e.module] || 0) + 1; });
    return Object.entries(map).map(([mod, count]) => ({ mod, count })).sort((a, b) => b.count - a.count);
  }, [userEvents]);

  const exportRows = filteredUsers.map((u, i) => ({
    posicao: i + 1,
    usuario: u.name,
    online: onlineUserIds.has(u.user_id) ? "Sim" : "Não",
    tempo_ativo: fmtDuration(u.active),
    tempo_ocioso: fmtDuration(u.idle),
    sessoes: u.sessions,
    atividades: u.events,
    ultimo_acesso: u.lastSeen ? format(new Date(u.lastSeen), "dd/MM/yyyy HH:mm") : "—",
  }));

  return (
    <ModulePage
      title="Produtividade dos Usuários"
      description="Monitoramento de tempo de uso, atividades e produtividade da equipe"
      icon={Activity}
      headerAction={
        <ExportMenu
          data={exportRows}
          columns={[
            { key: "posicao", label: "#" },
            { key: "usuario", label: "Usuário" },
            { key: "online", label: "Online" },
            { key: "tempo_ativo", label: "Tempo Ativo" },
            { key: "tempo_ocioso", label: "Ocioso" },
            { key: "sessoes", label: "Sessões" },
            { key: "atividades", label: "Atividades" },
            { key: "ultimo_acesso", label: "Último Acesso" },
          ]}
          filename={`produtividade-${period}`}
          title={`Produtividade dos Usuários — ${period}`}
        />
      }
    >
      <div className="space-y-6">
        {/* Period */}
        <div className="flex flex-wrap gap-2 items-center justify-between">
          <div className="flex gap-2">
            {(["hoje", "ontem", "7d", "30d"] as PeriodKey[]).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={period === p ? "default" : "outline"}
                onClick={() => setPeriod(p)}
              >
                {p === "hoje" ? "Hoje" : p === "ontem" ? "Ontem" : p === "7d" ? "Últimos 7 dias" : "Últimos 30 dias"}
              </Button>
            ))}
          </div>
          <Input
            placeholder="Buscar usuário..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-500/10"><Users size={20} className="text-green-600" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Online agora</p>
                <p className="text-xl font-bold">{onlineUserIds.size}</p>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10"><Users size={20} className="text-blue-600" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Usuários ativos</p>
                <p className="text-xl font-bold">{perUser.length}</p>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10"><Clock size={20} className="text-primary" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Tempo total ativo</p>
                <p className="text-xl font-bold">{fmtDuration(totalActive)}</p>
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-yellow-500/10"><TrendingUp size={20} className="text-yellow-600" /></div>
              <div>
                <p className="text-xs text-muted-foreground">Atividades</p>
                <p className="text-xl font-bold">{totalEvents}</p>
              </div>
            </div>
          </Card>
        </div>

        <Tabs defaultValue="ranking">
          <TabsList>
            <TabsTrigger value="ranking">Ranking</TabsTrigger>
            <TabsTrigger value="modulos">Por Módulo</TabsTrigger>
            <TabsTrigger value="atividade">Atividade</TabsTrigger>
          </TabsList>

          <TabsContent value="ranking" className="mt-4">
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>#</TableHead>
                    <TableHead>Usuário</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Tempo Ativo</TableHead>
                    <TableHead>Ocioso</TableHead>
                    <TableHead>Sessões</TableHead>
                    <TableHead>Atividades</TableHead>
                    <TableHead>Último Acesso</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum dado no período</TableCell></TableRow>
                  ) : filteredUsers.map((u, i) => (
                    <TableRow key={u.user_id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedUser(u.user_id)}>
                      <TableCell>
                        {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : i + 1}
                      </TableCell>
                      <TableCell className="font-medium">{u.name}</TableCell>
                      <TableCell>
                        {onlineUserIds.has(u.user_id)
                          ? <Badge className="bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30">Online</Badge>
                          : <Badge variant="outline">Offline</Badge>}
                      </TableCell>
                      <TableCell className="font-medium">{fmtDuration(u.active)}</TableCell>
                      <TableCell className="text-muted-foreground">{fmtDuration(u.idle)}</TableCell>
                      <TableCell>{u.sessions}</TableCell>
                      <TableCell>{u.events}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {u.lastSeen ? format(new Date(u.lastSeen), "dd/MM HH:mm", { locale: ptBR }) : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          <TabsContent value="modulos" className="mt-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-5">
                <h3 className="text-sm font-semibold mb-4">Atividades por Módulo</h3>
                {byModule.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={byModule.slice(0, 10)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="mod" fontSize={11} stroke="hsl(var(--muted-foreground))" angle={-25} textAnchor="end" height={70} />
                      <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                      <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">Sem dados</div>
                )}
              </Card>
              <Card className="p-5">
                <h3 className="text-sm font-semibold mb-4">Distribuição</h3>
                {byModule.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie data={byModule.slice(0, 8)} dataKey="count" nameKey="mod" cx="50%" cy="50%" innerRadius={50} outerRadius={100} label={({ mod, percent }) => `${mod} ${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={11}>
                        {byModule.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">Sem dados</div>
                )}
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="atividade" className="mt-4">
            <Card className="p-5">
              <h3 className="text-sm font-semibold mb-4">Atividades por dia</h3>
              {byDay.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={byDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="d" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">Sem dados</div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Detail dialog */}
      <Dialog open={!!selectedUser} onOpenChange={(o) => !o && setSelectedUser(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{selectedUser ? (profileMap.get(selectedUser)?.full_name || "Usuário") : ""}</DialogTitle>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">Sessões</p>
                  <p className="text-lg font-bold">{userSessions.length}</p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">Tempo ativo</p>
                  <p className="text-lg font-bold">{fmtDuration(userSessions.reduce((s: number, x: any) => s + (x.active_seconds || 0), 0))}</p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">Tempo ocioso</p>
                  <p className="text-lg font-bold">{fmtDuration(userSessions.reduce((s: number, x: any) => s + (x.idle_seconds || 0), 0))}</p>
                </Card>
                <Card className="p-3">
                  <p className="text-xs text-muted-foreground">Atividades</p>
                  <p className="text-lg font-bold">{userEvents.length}</p>
                </Card>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">Módulos mais utilizados</h4>
                <div className="flex flex-wrap gap-2">
                  {userModules.slice(0, 10).map((m) => (
                    <Badge key={m.mod} variant="outline">{m.mod} · {m.count}</Badge>
                  ))}
                  {userModules.length === 0 && <span className="text-xs text-muted-foreground">Sem atividades</span>}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold mb-2">Linha do tempo (últimas 200 ações)</h4>
                <div className="max-h-96 overflow-y-auto border rounded-lg divide-y divide-border">
                  {userEvents.length === 0 && (
                    <p className="text-sm text-muted-foreground p-4 text-center">Sem eventos</p>
                  )}
                  {userEvents.map((e: any) => (
                    <div key={e.id} className="p-2 text-sm flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                          {format(new Date(e.created_at), "dd/MM HH:mm:ss")}
                        </span>
                        <Badge variant="outline" className="text-xs shrink-0">{e.module || "—"}</Badge>
                        <span className="truncate text-muted-foreground text-xs">{e.path}</span>
                      </div>
                      <span className="text-xs shrink-0">{e.action || e.event_type}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
