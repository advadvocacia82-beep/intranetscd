import { useState } from "react";
import { Megaphone, Plus, Trash2, Pin } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

// Onda 4 — Mural de avisos com CRUD admin
const prioridadeVariant: Record<string, string> = {
  urgente: "destructive", alta: "default", normal: "secondary", baixa: "outline",
};

export default function Mural() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ titulo: "", conteudo_md: "", prioridade: "normal", visibilidade: "todos" });

  const { data: posts, isLoading } = useQuery({
    queryKey: ["mural_posts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("mural_posts").select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const createPost = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("mural_posts").insert({ ...form, autor_id: user!.id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Aviso publicado"); setOpen(false); setForm({ titulo: "", conteudo_md: "", prioridade: "normal", visibilidade: "todos" }); qc.invalidateQueries({ queryKey: ["mural_posts"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const deletePost = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("mural_posts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Removido"); qc.invalidateQueries({ queryKey: ["mural_posts"] }); },
  });

  const togglePin = useMutation({
    mutationFn: async (p: any) => {
      const { error } = await supabase.from("mural_posts").update({ pinned: !p.pinned }).eq("id", p.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["mural_posts"] }),
  });

  return (
    <ModulePage title="Mural de Avisos" description="Comunicados e avisos para a equipe" icon={Megaphone}>
      {isAdmin && (
        <div className="flex justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button><Plus className="w-4 h-4 mr-2" />Novo aviso</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Publicar aviso</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <Input placeholder="Título" value={form.titulo} onChange={e => setForm({...form, titulo: e.target.value})} />
                <Textarea placeholder="Conteúdo (markdown)" rows={6} value={form.conteudo_md} onChange={e => setForm({...form, conteudo_md: e.target.value})} />
                <div className="grid grid-cols-2 gap-2">
                  <Select value={form.prioridade} onValueChange={v => setForm({...form, prioridade: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="baixa">Baixa</SelectItem>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="alta">Alta</SelectItem>
                      <SelectItem value="urgente">Urgente</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={form.visibilidade} onValueChange={v => setForm({...form, visibilidade: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button className="w-full" onClick={() => createPost.mutate()} disabled={!form.titulo || createPost.isPending}>Publicar</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {isLoading ? <Skeleton className="h-64 w-full" /> : !posts?.length ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Nenhum aviso publicado ainda.</CardContent></Card>
      ) : (
        <div className="space-y-3">
          {posts.map(p => (
            <Card key={p.id} className={p.pinned ? "border-primary" : ""}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="flex-1">
                  <CardTitle className="flex items-center gap-2">{p.pinned && <Pin className="w-4 h-4 text-primary" />}{p.titulo}</CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">{format(new Date(p.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={prioridadeVariant[p.prioridade] as any}>{p.prioridade}</Badge>
                  {isAdmin && (
                    <>
                      <Button size="icon" variant="ghost" onClick={() => togglePin.mutate(p)}><Pin className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => deletePost.mutate(p.id)}><Trash2 className="w-4 h-4" /></Button>
                    </>
                  )}
                </div>
              </CardHeader>
              <CardContent><pre className="whitespace-pre-wrap text-sm text-foreground font-sans">{p.conteudo_md}</pre></CardContent>
            </Card>
          ))}
        </div>
      )}
    </ModulePage>
  );
}
