import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { motion } from "framer-motion";
import { Search, CheckCircle, XCircle, UserCog, Shield, Eye } from "lucide-react";
import { maskCPF, maskPhone, maskCEP } from "@/lib/masks";
import UserProfileDialog from "@/components/admin/UserProfileDialog";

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
  created_at: string;
}

interface UserRole {
  user_id: string;
  role: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  advogado: "Advogado",
  assistente_juridico: "Assistente Jurídico",
  administrativo: "Administrativo",
  estagiario: "Estagiário",
  cliente: "Cliente",
};

export default function AdminUsers() {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "approved">("all");
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    // Use security definer function to get all profiles
    const { data: profilesData } = await supabase.rpc("get_all_profiles");
    const { data: rolesData } = await supabase.from("user_roles").select("user_id, role");

    if (profilesData) setProfiles(profilesData as unknown as UserProfile[]);
    if (rolesData) setRoles(rolesData as unknown as UserRole[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApprove = async (userId: string) => {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: true } as any)
      .eq("user_id", userId);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível aprovar o usuário." });
    } else {
      toast({ title: "Usuário aprovado!", description: "O colaborador agora pode acessar o sistema." });
      fetchData();
    }
  };

  const handleRevoke = async (userId: string) => {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: false } as any)
      .eq("user_id", userId);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível revogar o acesso." });
    } else {
      toast({ title: "Acesso revogado", description: "O colaborador não poderá mais acessar o sistema." });
      fetchData();
    }
  };

  const handleRoleChange = async (userId: string, newRole: string) => {
    // Remove existing roles for this user
    await supabase.from("user_roles").delete().eq("user_id", userId);
    // Insert new role
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: newRole } as any);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível alterar o perfil." });
    } else {
      toast({ title: "Perfil atualizado!", description: `Perfil alterado para ${ROLE_LABELS[newRole]}.` });
      fetchData();
    }
  };

  const getUserRole = (userId: string) => {
    return roles.find((r) => r.user_id === userId)?.role || "";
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
              <Button
                variant={filter === "all" ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter("all")}
              >
                Todos
              </Button>
              <Button
                variant={filter === "pending" ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter("pending")}
              >
                Pendentes {pendingCount > 0 && `(${pendingCount})`}
              </Button>
              <Button
                variant={filter === "approved" ? "default" : "outline"}
                size="sm"
                onClick={() => setFilter("approved")}
              >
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
            <div className="text-center py-12 text-muted-foreground">
              Nenhum usuário encontrado.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Colaborador</TableHead>
                  <TableHead>CPF</TableHead>
                  <TableHead>Telefone</TableHead>
                  <TableHead>Perfil</TableHead>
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
                      <TableCell className="text-sm">{profile.cpf ? maskCPF(profile.cpf) : "—"}</TableCell>
                      <TableCell className="text-sm">{profile.phone ? maskPhone(profile.phone) : "—"}</TableCell>
                      <TableCell>
                        <Select
                          value={role}
                          onValueChange={(val) => handleRoleChange(profile.user_id, val)}
                        >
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
                          {!profile.approved ? (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-success hover:text-success" onClick={() => handleApprove(profile.user_id)} title="Aprovar">
                              <CheckCircle size={16} />
                            </Button>
                          ) : (
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => handleRevoke(profile.user_id)} title="Revogar acesso">
                              <XCircle size={16} />
                            </Button>
                          )}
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

      {/* User Profile Dialog */}
      {selectedUser && (
        <UserProfileDialog
          profile={selectedUser}
          open={!!selectedUser}
          onOpenChange={(open) => !open && setSelectedUser(null)}
          onSave={fetchData}
          isAdmin
        />
      )}
    </div>
  );
}
