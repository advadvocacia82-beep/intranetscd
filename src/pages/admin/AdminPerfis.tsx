import { useState } from "react";
import { motion } from "framer-motion";
import { Shield, Plus, Pencil, Trash2, Check } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

// System roles (fixed by the app_role enum in the DB).
// This page manages what each role can access within the UI.
const SYSTEM_ROLES = [
  { id: "admin", name: "Administrador", description: "Acesso total a todos os módulos e funcionalidades do sistema.", fixed: true },
  { id: "advogado", name: "Advogado", description: "Acesso completo ao módulo jurídico, financeiro e documentos.", fixed: false },
  { id: "assistente_juridico", name: "Assistente Jurídico", description: "Acesso ao jurídico e documentos com permissões limitadas.", fixed: false },
  { id: "administrativo", name: "Administrativo", description: "Acesso financeiro, CRM, RH e comunicação.", fixed: false },
  { id: "estagiario", name: "Estagiário", description: "Acesso restrito com permissões básicas de visualização.", fixed: false },
  { id: "cliente", name: "Cliente", description: "Acesso exclusivo ao Portal do Cliente.", fixed: false },
];

const SYSTEM_MODULES = [
  { id: "juridico", label: "Jurídico (Processos, Prazos, Tarefas)" },
  { id: "financeiro", label: "Financeiro (Contas, Faturamento, Relatórios)" },
  { id: "crm", label: "CRM (Clientes, Leads, Pipeline)" },
  { id: "rh", label: "RH (Colaboradores, Avaliações, Organograma)" },
  { id: "ia", label: "Inteligência Artificial" },
  { id: "documentos", label: "Documentos e Templates" },
  { id: "comunicacao", label: "Comunicação (Mensagens, Mural, Portal)" },
  { id: "projetos", label: "Projetos e Tarefas" },
  { id: "okrs", label: "OKRs e Metas" },
  { id: "integracoes", label: "Integrações" },
  { id: "seguranca", label: "Segurança" },
  { id: "configuracoes", label: "Configurações" },
  { id: "admin", label: "Administração (apenas Admin)" },
  { id: "utilidades", label: "Utilidades (Agenda, Copa, Parceiros)" },
  { id: "portal", label: "Portal do Cliente" },
];

// Default permissions per role (UI-level representation)
const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  admin: SYSTEM_MODULES.map((m) => m.id),
  advogado: ["juridico", "financeiro", "crm", "ia", "documentos", "comunicacao", "projetos", "okrs", "seguranca", "utilidades"],
  assistente_juridico: ["juridico", "documentos", "comunicacao", "projetos", "utilidades"],
  administrativo: ["financeiro", "crm", "rh", "comunicacao", "projetos", "utilidades", "documentos"],
  estagiario: ["juridico", "documentos", "comunicacao", "utilidades"],
  cliente: ["portal"],
};

interface RolePermission {
  roleId: string;
  permissions: string[];
}

interface EditingRole {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  isNew?: boolean;
}

export default function AdminPerfis() {
  const { toast } = useToast();
  const [permissions, setPermissions] = useState<Record<string, string[]>>(DEFAULT_PERMISSIONS);
  const [editingRole, setEditingRole] = useState<EditingRole | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleEdit = (role: typeof SYSTEM_ROLES[0]) => {
    setEditingRole({
      id: role.id,
      name: role.name,
      description: role.description,
      permissions: permissions[role.id] || [],
    });
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!editingRole) return;
    if (!editingRole.name.trim()) {
      toast({ title: "Nome é obrigatório", variant: "destructive" });
      return;
    }
    setPermissions((prev) => ({ ...prev, [editingRole.id]: editingRole.permissions }));
    toast({ title: "Permissões salvas!", description: `Perfil "${editingRole.name}" atualizado com sucesso.` });
    setDialogOpen(false);
    setEditingRole(null);
  };

  const togglePermission = (moduleId: string) => {
    if (!editingRole) return;
    setEditingRole((prev) => {
      if (!prev) return prev;
      const has = prev.permissions.includes(moduleId);
      return {
        ...prev,
        permissions: has
          ? prev.permissions.filter((p) => p !== moduleId)
          : [...prev.permissions, moduleId],
      };
    });
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Perfis e Permissões</h1>
            <p className="text-sm text-muted-foreground">Gerencie os papéis e controles de acesso do sistema</p>
          </div>
        </div>
      </motion.div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Perfis de Acesso</CardTitle>
          <Badge variant="outline" className="text-xs">
            {SYSTEM_ROLES.length} perfis definidos
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Perfil</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Módulos com Acesso</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {SYSTEM_ROLES.map((role) => {
                  const rolePerms = permissions[role.id] || [];
                  return (
                    <TableRow key={role.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                            <Shield className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <p className="text-sm font-medium">{role.name}</p>
                            {role.fixed && (
                              <Badge variant="outline" className="text-[10px] py-0 h-4 border-amber-300 text-amber-600">
                                Sistema
                              </Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-xs">{role.description}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1 max-w-sm">
                          {rolePerms.length === SYSTEM_MODULES.length ? (
                            <Badge className="text-[10px] bg-primary/10 text-primary border-primary/20">Acesso Total</Badge>
                          ) : (
                            rolePerms.slice(0, 3).map((pId) => {
                              const mod = SYSTEM_MODULES.find((m) => m.id === pId);
                              return mod ? (
                                <Badge key={pId} variant="secondary" className="text-[10px]">
                                  {mod.label.split(" ")[0]}
                                </Badge>
                              ) : null;
                            })
                          )}
                          {rolePerms.length > 3 && rolePerms.length !== SYSTEM_MODULES.length && (
                            <Badge variant="outline" className="text-[10px]">+{rolePerms.length - 3}</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-primary"
                            onClick={() => handleEdit(role)}
                            title="Editar permissões"
                          >
                            <Pencil size={15} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Os perfis são definidos pelo sistema. As permissões controlam o acesso aos módulos na interface.
          </p>
        </CardContent>
      </Card>

      {/* Permission legend */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Módulos do Sistema</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {SYSTEM_MODULES.map((mod) => (
              <div key={mod.id} className="flex items-center gap-2 p-2 rounded-md bg-muted/30 border border-border">
                <Check className="h-3 w-3 text-primary shrink-0" />
                <span className="text-xs text-foreground">{mod.label}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-primary" />
              Editar Permissões — {editingRole?.name}
            </DialogTitle>
          </DialogHeader>

          {editingRole && (
            <div className="space-y-4 py-2">
              <div>
                <Label className="text-sm">Descrição do Perfil</Label>
                <Textarea
                  value={editingRole.description}
                  onChange={(e) => setEditingRole((prev) => prev ? { ...prev, description: e.target.value } : prev)}
                  rows={2}
                  className="mt-1 text-sm resize-none"
                  disabled={editingRole.id === "admin"}
                />
              </div>

              <div>
                <Label className="text-sm mb-3 block">Módulos com Acesso</Label>
                <div className="space-y-2 border rounded-md p-3 max-h-[300px] overflow-y-auto">
                  {SYSTEM_MODULES.map((mod) => {
                    const checked = editingRole.permissions.includes(mod.id);
                    const isAdminOnly = mod.id === "admin";
                    return (
                      <div key={mod.id} className="flex items-center gap-3 p-1.5 rounded hover:bg-muted/40 transition-colors">
                        <Checkbox
                          id={`perm-${mod.id}`}
                          checked={checked}
                          onCheckedChange={() => !isAdminOnly && togglePermission(mod.id)}
                          disabled={editingRole.id === "admin" || isAdminOnly}
                        />
                        <label
                          htmlFor={`perm-${mod.id}`}
                          className={`text-sm cursor-pointer select-none flex-1 ${
                            editingRole.id === "admin" || isAdminOnly ? "text-muted-foreground" : ""
                          }`}
                        >
                          {mod.label}
                          {isAdminOnly && (
                            <Badge variant="outline" className="ml-2 text-[10px] border-amber-300 text-amber-600">Apenas Admin</Badge>
                          )}
                        </label>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground mt-2">
                  {editingRole.permissions.length} de {SYSTEM_MODULES.length} módulos selecionados
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={editingRole?.id === "admin"}>
              Salvar Permissões
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
