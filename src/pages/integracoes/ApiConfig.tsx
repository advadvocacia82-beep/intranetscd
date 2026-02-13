import { useState } from "react";
import { Key, Plus, Copy, Trash2, Loader2, Eye, EyeOff, Code2, BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const permissoes = [
  { id: "clientes:read", label: "Clientes (Leitura)" },
  { id: "clientes:write", label: "Clientes (Escrita)" },
  { id: "processos:read", label: "Processos (Leitura)" },
  { id: "processos:write", label: "Processos (Escrita)" },
  { id: "prazos:read", label: "Prazos (Leitura)" },
  { id: "financeiro:read", label: "Financeiro (Leitura)" },
];

const apiDocs = [
  { method: "GET", endpoint: "/api/v1/clientes", desc: "Lista todos os clientes", scope: "clientes:read" },
  { method: "GET", endpoint: "/api/v1/clientes/:id", desc: "Detalhes de um cliente", scope: "clientes:read" },
  { method: "POST", endpoint: "/api/v1/clientes", desc: "Cria um novo cliente", scope: "clientes:write" },
  { method: "GET", endpoint: "/api/v1/processos", desc: "Lista todos os processos", scope: "processos:read" },
  { method: "GET", endpoint: "/api/v1/processos/:id", desc: "Detalhes de um processo", scope: "processos:read" },
  { method: "GET", endpoint: "/api/v1/prazos", desc: "Lista todos os prazos", scope: "prazos:read" },
  { method: "GET", endpoint: "/api/v1/financeiro/contas", desc: "Lista contas financeiras", scope: "financeiro:read" },
];

const methodColors: Record<string, string> = {
  GET: "bg-emerald-500/10 text-emerald-600",
  POST: "bg-blue-500/10 text-blue-600",
  PUT: "bg-amber-500/10 text-amber-600",
  DELETE: "bg-red-500/10 text-red-600",
};

export default function ApiConfig() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [perms, setPerms] = useState<string[]>([]);
  const [visibleTokens, setVisibleTokens] = useState<Set<string>>(new Set());

  const tokens = useQuery({
    queryKey: ["api-tokens"],
    queryFn: async () => {
      const { data, error } = await supabase.from("api_tokens" as any).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user,
  });

  const criarToken = useMutation({
    mutationFn: async () => {
      if (!nome.trim()) throw new Error("Nome é obrigatório");
      if (perms.length === 0) throw new Error("Selecione ao menos uma permissão");
      const { error } = await supabase.from("api_tokens" as any).insert({ nome, permissoes: perms, user_id: user?.id } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["api-tokens"] });
      toast.success("Token criado com sucesso!");
      setDialogOpen(false);
      setNome("");
      setPerms([]);
    },
    onError: (e: any) => toast.error(e.message),
  });

  const toggleToken = useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from("api_tokens" as any).update({ ativo } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["api-tokens"] }); },
  });

  const excluirToken = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("api_tokens" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["api-tokens"] }); toast.success("Token removido!"); },
    onError: (e: any) => toast.error(e.message),
  });

  const copyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    toast.success("Token copiado!");
  };

  const togglePerm = (id: string) => setPerms((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);
  const toggleVisibility = (id: string) => setVisibleTokens((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const list = tokens.data || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Key className="w-7 h-7 text-primary" />
            API & Integrações Personalizadas
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie tokens de acesso e consulte a documentação da API</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus className="w-4 h-4 mr-2" />Novo Token</Button>
      </div>

      <Tabs defaultValue="tokens">
        <TabsList>
          <TabsTrigger value="tokens" className="flex items-center gap-1.5"><Key className="w-4 h-4" />Tokens de API</TabsTrigger>
          <TabsTrigger value="docs" className="flex items-center gap-1.5"><BookOpen className="w-4 h-4" />Documentação</TabsTrigger>
        </TabsList>

        <TabsContent value="tokens" className="space-y-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Token</TableHead>
                    <TableHead>Permissões</TableHead>
                    <TableHead>Criado</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tokens.isLoading ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto text-muted-foreground" /></TableCell></TableRow>
                  ) : list.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Nenhum token criado</TableCell></TableRow>
                  ) : list.map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-sm font-medium">{t.nome}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <code className="text-[10px] bg-muted px-1.5 py-0.5 rounded font-mono">
                            {visibleTokens.has(t.id) ? t.token : `${t.token.substring(0, 8)}${"•".repeat(24)}`}
                          </code>
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => toggleVisibility(t.id)}>
                            {visibleTokens.has(t.id) ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </Button>
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0" onClick={() => copyToken(t.token)}><Copy className="w-3 h-3" /></Button>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">{(t.permissoes || []).length} permissões</TableCell>
                      <TableCell className="text-xs whitespace-nowrap">{format(new Date(t.created_at), "dd/MM/yy", { locale: ptBR })}</TableCell>
                      <TableCell>
                        <Switch checked={t.ativo} onCheckedChange={(v) => toggleToken.mutate({ id: t.id, ativo: v })} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => excluirToken.mutate(t.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="docs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Code2 className="w-5 h-5" />Referência da API</CardTitle>
              <CardDescription>Endpoints disponíveis para integrações externas</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                <p className="text-xs font-medium">Autenticação</p>
                <code className="text-xs bg-muted px-2 py-1 rounded block font-mono">
                  Authorization: Bearer {"<seu_token>"}
                </code>
                <p className="text-xs text-muted-foreground">Inclua o header acima em todas as requisições.</p>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Método</TableHead>
                    <TableHead>Endpoint</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Escopo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {apiDocs.map((doc, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${methodColors[doc.method]}`}>{doc.method}</span>
                      </TableCell>
                      <TableCell><code className="text-xs font-mono">{doc.endpoint}</code></TableCell>
                      <TableCell className="text-xs">{doc.desc}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{doc.scope}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="rounded-lg border bg-muted/30 p-4 space-y-2">
                <p className="text-xs font-medium">Exemplo de Requisição</p>
                <pre className="text-xs bg-background p-3 rounded font-mono overflow-x-auto">{`curl -X GET \\
  https://api.scdadvocacia.com.br/api/v1/clientes \\
  -H "Authorization: Bearer seu_token_aqui" \\
  -H "Content-Type: application/json"`}</pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Create Token */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Criar Token de API</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nome do Token</Label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Sistema Contábil" />
            </div>
            <div className="space-y-3">
              <Label>Permissões</Label>
              {permissoes.map((p) => (
                <div key={p.id} className="flex items-center gap-2">
                  <Checkbox id={p.id} checked={perms.includes(p.id)} onCheckedChange={() => togglePerm(p.id)} />
                  <label htmlFor={p.id} className="text-sm cursor-pointer">{p.label}</label>
                </div>
              ))}
            </div>
            <Button onClick={() => criarToken.mutate()} className="w-full" disabled={criarToken.isPending}>
              {criarToken.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Criar Token
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
