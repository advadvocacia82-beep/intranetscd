import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { motion } from "framer-motion";
import {
  Search, CheckCircle, XCircle, Shield, Eye, Pencil, Trash2,
  Clock, UserCheck, UserX, ShieldCheck, History, KeyRound,
} from "lucide-react";
import { maskCPF, maskPhone } from "@/lib/masks";
import UserProfileDialog from "@/components/admin/UserProfileDialog";
import DeleteUserDialog from "@/components/admin/DeleteUserDialog";
import ResetPasswordDialog from "@/components/admin/ResetPasswordDialog";

interface UserProfile {
  id: string;
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  birth_date: string | null;
  join_date: string | null;
  phone: string | null;
  cpf: string | null;
  cep: string | null;
  address: string | null;
  address_number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  approved: boolean;
  user_kind?: string | null;
  created_at: string;
}

interface UserRole {
  user_id: string;
  role: string;
}

interface ActivityLog {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  action: string;
  details: string | null;
  created_at: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  advogado: "Advogado",
  assistente_juridico: "Assistente Jurídico",
  administrativo: "Administrativo",
  estagiario: "Estagiário",
  cliente: "Cliente",
};

const ACTION_ICONS: Record<string, { icon: typeof CheckCircle; color: string }> = {
  approved: { icon: UserCheck, color: "text-success" },
  revoked: { icon: UserX, color: "text-destructive" },
  role_changed: { icon: ShieldCheck, color: "text-accent" },
  profile_edited: { icon: Pencil, color: "text-primary" },
  user_deleted: { icon: Trash2, color: "text-destructive" },
};

export default function AdminUsers() {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [financialPerms, setFinancialPerms] = useState<Record<string, { financial_access: boolean; financial_role: string }>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [resetPwUser, setResetPwUser] = useState<UserProfile | null>(null);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    const [profilesRes, rolesRes, logsRes, finRes] = await Promise.all([
      supabase.rpc("get_all_profiles"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(50),
      supabase.from("financial_permissions").select("user_id, financial_access, financial_role"),
    ]);

    if (profilesRes.data) {
      // Somente colaboradores/equipe interna. Clientes do Portal do Cliente
      // são gerenciados exclusivamente em Portal do Cliente > Administração.
      const onlyStaff = (profilesRes.data as unknown as UserProfile[]).filter(
        (p) => (p.user_kind ?? "colaborador") === "colaborador",
      );
      setProfiles(onlyStaff);
    }
    if (rolesRes.data) setRoles(rolesRes.data as unknown as UserRole[]);
    if (logsRes.data) setLogs(logsRes.data as unknown as ActivityLog[]);
    if (finRes.data) {
      const map: Record<string, { financial_access: boolean; financial_role: string }> = {};
      (finRes.data as any[]).forEach((fp) => { map[fp.user_id] = { financial_access: fp.financial_access, financial_role: fp.financial_role }; });
      setFinancialPerms(map);
    }
    setLoading(false);

    // Fetch emails via admin edge function (admin-only)
    try {
      const { data: emailRes } = await supabase.functions.invoke("admin-user-management", {
        body: { action: "list_emails" },
      });
      if (emailRes?.emails) setEmails(emailRes.emails as Record<string, string>);
    } catch (e) {
      console.warn("Falha ao carregar emails:", e);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const logAction = async (targetUserId: string, action: string, details?: string) => {
    if (!user) return;
    await supabase.from("activity_logs").insert({
      admin_user_id: user.id,
      target_user_id: targetUserId,
      action,
      details: details || null,
    } as any);
  };

  const getProfileName = (userId: string) => {
    return profiles.find((p) => p.user_id === userId)?.full_name || "Usuário desconhecido";
  };

  const handleApprove = async (profile: UserProfile) => {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: true } as any)
      .eq("user_id", profile.user_id);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível aprovar o usuário." });
    } else {
      await logAction(profile.user_id, "approved", `Aprovado: ${profile.full_name}`);
      toast({ title: "Usuário aprovado!", description: "O colaborador agora pode acessar o sistema." });
      fetchData();
    }
  };

  const handleRevoke = async (profile: UserProfile) => {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: false } as any)
      .eq("user_id", profile.user_id);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível revogar o acesso." });
    } else {
      await logAction(profile.user_id, "revoked", `Acesso revogado: ${profile.full_name}`);
      toast({ title: "Acesso revogado", description: "O colaborador não poderá mais acessar o sistema." });
      fetchData();
    }
  };

  const handleRoleChange = async (profile: UserProfile, newRole: string) => {
    const oldRole = getUserRole(profile.user_id);
    await supabase.from("user_roles").delete().eq("user_id", profile.user_id);
    const { error } = await supabase.from("user_roles").insert({ user_id: profile.user_id, role: newRole } as any);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível alterar o perfil." });
    } else {
      await logAction(
        profile.user_id,
        "role_changed",
        `${profile.full_name}: ${ROLE_LABELS[oldRole] || "Sem perfil"} → ${ROLE_LABELS[newRole]}`
      );
      toast({ title: "Perfil atualizado!", description: `Perfil alterado para ${ROLE_LABELS[newRole]}.` });
      fetchData();
    }
  };

  const handleDeleteUser = async (profile: UserProfile) => {
    // Delete user roles, activity logs referencing user, then profile
    await supabase.from("user_roles").delete().eq("user_id", profile.user_id);
    const { error } = await supabase.from("profiles").delete().eq("user_id", profile.user_id);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível excluir o colaborador." });
    } else {
      await logAction(profile.user_id, "user_deleted", `Excluído: ${profile.full_name}`);
      toast({ title: "Colaborador excluído", description: `${profile.full_name || "Usuário"} foi removido do sistema.` });
      setDeletingUser(null);
      fetchData();
    }
  };

  const getUserRole = (userId: string) => {
    return roles.find((r) => r.user_id === userId)?.role || "";
  };

  const handleFinancialChange = async (profile: UserProfile, access: boolean, role: string) => {
    const existing = financialPerms[profile.user_id];
    if (existing) {
      await supabase.from("financial_permissions").update({ financial_access: access, financial_role: role } as any).eq("user_id", profile.user_id);
    } else {
      await supabase.from("financial_permissions").insert({ user_id: profile.user_id, financial_access: access, financial_role: role, granted_by: user!.id } as any);
    }
    await logAction(profile.user_id, "financial_access_changed", `${profile.full_name}: Financeiro ${access ? `liberado (${role})` : "bloqueado"}`);
    toast({ title: "Permissão financeira atualizada!" });
    fetchData();
  };

  const filteredProfiles = profiles.filter((p) => {
    const matchesSearch =
      !search ||
      p.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      p.cpf?.includes(search.replace(/\D/g, "")) ||
      p.phone?.includes(search.replace(/\D/g, ""));

    const matchesFilter =
      filter === "all" ||
      (filter === "pending" && !p.approved) ||
      (filter === "approved" && p.approved);

    return matchesSearch && matchesFilter;
  });

  const pendingCount = profiles.filter((p) => !p.approved).length;

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Administração de Usuários</h1>
            <p className="text-sm text-muted-foreground">Gerencie acessos, perfis e aprovações de colaboradores</p>
          </div>
        </div>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-foreground">{profiles.length}</div>
            <p className="text-sm text-muted-foreground">Total de Usuários</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-success">{profiles.filter((p) => p.approved).length}</div>
            <p className="text-sm text-muted-foreground">Aprovados</p>
          </CardContent>
        </Card>
        <Card className={pendingCount > 0 ? "border-warning/50 bg-warning/5" : ""}>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-warning">{pendingCount}</div>
            <p className="text-sm text-muted-foreground">Pendentes de Aprovação</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs: Users & Activity Log */}
      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Colaboradores</TabsTrigger>
          <TabsTrigger value="logs" className="gap-1.5">
            <History size={14} />
            Log de Atividades
          </TabsTrigger>
        </TabsList>

        {/* Users Tab */}
        <TabsContent value="users" className="space-y-4 mt-4">
          {/* Filters */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nome, CPF ou telefone..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <div className="flex gap-2">
                  <Button variant={filter === "all" ? "default" : "outline"} size="sm" onClick={() => setFilter("all")}>
                    Todos
                  </Button>
                  <Button variant={filter === "pending" ? "default" : "outline"} size="sm" onClick={() => setFilter("pending")}>
                    Pendentes {pendingCount > 0 && `(${pendingCount})`}
                  </Button>
                  <Button variant={filter === "approved" ? "default" : "outline"} size="sm" onClick={() => setFilter("approved")}>
                    Aprovados
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Users Table */}
          <Card>
            <CardContent className="pt-6">
              {loading ? (
                <div className="flex justify-center py-12">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
              ) : filteredProfiles.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">Nenhum usuário encontrado.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Colaborador</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>CPF</TableHead>
                      <TableHead>Perfil</TableHead>
                      <TableHead>Financeiro</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProfiles.map((profile) => {
                      const role = getUserRole(profile.user_id);
                      return (
                        <TableRow key={profile.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              {profile.avatar_url ? (
                                <img src={profile.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-bold">
                                  {profile.full_name?.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase() || "?"}
                                </div>
                              )}
                              <div>
                                <p className="font-medium text-sm">{profile.full_name || "Sem nome"}</p>
                                <p className="text-xs text-muted-foreground">
                                  {profile.join_date ? `Ingresso: ${new Date(profile.join_date).toLocaleDateString("pt-BR")}` : ""}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm font-mono text-xs">
                            {emails[profile.user_id] ? (
                              <span className="text-foreground/90">{emails[profile.user_id]}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">{profile.cpf ? maskCPF(profile.cpf) : "—"}</TableCell>
                          <TableCell>
                            <Select value={role} onValueChange={(val) => handleRoleChange(profile, val)}>
                              <SelectTrigger className="w-[160px] h-8 text-xs">
                                <SelectValue placeholder="Selecionar perfil" />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                                  <SelectItem key={value} value={value}>{label}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            {role === "admin" ? (
                              <Badge className="bg-primary/15 text-primary text-[10px]">Admin (total)</Badge>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={financialPerms[profile.user_id]?.financial_access ?? false}
                                  onCheckedChange={(checked) => handleFinancialChange(profile, checked, checked ? (financialPerms[profile.user_id]?.financial_role !== 'none' ? financialPerms[profile.user_id]?.financial_role : 'viewer') : 'none')}
                                />
                                {financialPerms[profile.user_id]?.financial_access && (
                                  <Select value={financialPerms[profile.user_id]?.financial_role || "viewer"} onValueChange={(val) => handleFinancialChange(profile, true, val)}>
                                    <SelectTrigger className="w-[110px] h-7 text-[10px]">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="viewer">Visualizador</SelectItem>
                                      <SelectItem value="operator">Operador</SelectItem>
                                      <SelectItem value="manager">Gestor</SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>
                            {profile.approved ? (
                              <Badge className="bg-success/15 text-success border-success/30 hover:bg-success/20">Aprovado</Badge>
                            ) : (
                              <Badge variant="outline" className="border-warning/50 text-warning">Pendente</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedUser(profile)} title="Ver perfil">
                                <Eye size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-primary hover:text-primary" onClick={() => setEditingUser(profile)} title="Editar perfil">
                                <Pencil size={16} />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-accent hover:text-accent" onClick={() => setResetPwUser(profile)} title="Trocar senha (admin)">
                                <KeyRound size={16} />
                              </Button>
                              {!profile.approved ? (
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-success hover:text-success" onClick={() => handleApprove(profile)} title="Aprovar">
                                  <CheckCircle size={16} />
                                </Button>
                              ) : (
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleRevoke(profile)} title="Revogar acesso">
                                  <XCircle size={16} />
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeletingUser(profile)} title="Excluir colaborador">
                                <Trash2 size={16} />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity Log Tab */}
        <TabsContent value="logs" className="mt-4">
          <Card>
            <CardContent className="pt-6">
              {logs.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <History size={32} className="mx-auto mb-3 opacity-40" />
                  <p>Nenhuma atividade registrada ainda.</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {logs.map((log) => {
                    const actionConfig = ACTION_ICONS[log.action] || { icon: Clock, color: "text-muted-foreground" };
                    const Icon = actionConfig.icon;
                    return (
                      <div key={log.id} className="py-3.5 flex items-start gap-3">
                        <Icon size={16} className={`${actionConfig.color} mt-0.5 shrink-0`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-foreground">{log.details || log.action}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Por: {getProfileName(log.admin_user_id)} • {new Date(log.created_at).toLocaleString("pt-BR")}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* View Profile Dialog (read-only) */}
      {selectedUser && (
        <UserProfileDialog
          profile={selectedUser}
          open={!!selectedUser}
          onOpenChange={(open) => !open && setSelectedUser(null)}
          onSave={fetchData}
          isAdmin={false}
        />
      )}

      {/* Edit Profile Dialog */}
      {editingUser && (
        <UserProfileDialog
          profile={editingUser}
          open={!!editingUser}
          onOpenChange={(open) => !open && setEditingUser(null)}
          onSave={async () => {
            if (user) {
              await logAction(editingUser.user_id, "profile_edited", `Perfil editado: ${editingUser.full_name}`);
            }
            fetchData();
          }}
          isAdmin
        />
      )}

      {/* Delete User Dialog */}
      {deletingUser && (
        <DeleteUserDialog
          profile={deletingUser}
          open={!!deletingUser}
          onOpenChange={(open) => !open && setDeletingUser(null)}
          onConfirm={() => handleDeleteUser(deletingUser)}
        />
      )}

      {/* Reset Password Dialog (admin only) */}
      {resetPwUser && (
        <ResetPasswordDialog
          userId={resetPwUser.user_id}
          userName={resetPwUser.full_name || "Usuário"}
          email={emails[resetPwUser.user_id] || ""}
          open={!!resetPwUser}
          onOpenChange={(open) => !open && setResetPwUser(null)}
        />
      )}
    </div>
  );
}
