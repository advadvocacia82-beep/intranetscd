import { useState } from "react";
import { Share2, Plus, Send, Eye, MessageCircle, Loader2, Facebook, Linkedin, Instagram } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSocial } from "@/hooks/useIntegracoes";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const platformIcons: Record<string, React.ReactNode> = {
  facebook: <Facebook className="w-4 h-4 text-blue-600" />,
  linkedin: <Linkedin className="w-4 h-4 text-blue-700" />,
  instagram: <Instagram className="w-4 h-4 text-pink-500" />,
};

const postStatusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  rascunho: "secondary",
  agendado: "outline",
  publicado: "default",
  erro: "destructive",
};

export default function RedesSociais() {
  const { contas, posts, mencoes, criarPost, criarConta } = useSocial();
  const [postDialog, setPostDialog] = useState(false);
  const [contaDialog, setContaDialog] = useState(false);
  const [postForm, setPostForm] = useState({ conteudo: "", conta_id: "", data_agendamento: "", status: "rascunho" });
  const [contaForm, setContaForm] = useState({ plataforma: "linkedin", nome_conta: "" });

  const handleCreatePost = () => {
    criarPost.mutate(
      { ...postForm, conta_id: postForm.conta_id || null, data_agendamento: postForm.data_agendamento || null },
      { onSuccess: () => { setPostDialog(false); setPostForm({ conteudo: "", conta_id: "", data_agendamento: "", status: "rascunho" }); } }
    );
  };

  const handleCreateConta = () => {
    criarConta.mutate(contaForm, {
      onSuccess: () => { setContaDialog(false); setContaForm({ plataforma: "linkedin", nome_conta: "" }); },
    });
  };

  const contaList = contas.data || [];
  const postList = posts.data || [];
  const mencaoList = mencoes.data || [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Share2 className="w-7 h-7 text-primary" />
            Redes Sociais
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gerencie publicações, contas e menções</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setContaDialog(true)}><Plus className="w-4 h-4 mr-2" />Conectar Conta</Button>
          <Button onClick={() => setPostDialog(true)}><Send className="w-4 h-4 mr-2" />Novo Post</Button>
        </div>
      </div>

      {/* Connected Accounts */}
      {contaList.length > 0 && (
        <div className="flex gap-3 flex-wrap">
          {contaList.map((c: any) => (
            <Card key={c.id} className="w-fit">
              <CardContent className="py-3 px-4 flex items-center gap-3">
                {platformIcons[c.plataforma] || <Share2 className="w-4 h-4" />}
                <div>
                  <p className="text-sm font-medium">{c.nome_conta}</p>
                  <p className="text-xs text-muted-foreground capitalize">{c.plataforma}</p>
                </div>
                <Badge variant={c.status === "conectado" ? "default" : "secondary"} className="text-xs">{c.status}</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Tabs defaultValue="posts">
        <TabsList>
          <TabsTrigger value="posts">Publicações</TabsTrigger>
          <TabsTrigger value="mencoes">Menções ({mencaoList.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="posts" className="space-y-4">
          {posts.isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : postList.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">Nenhuma publicação criada ainda.</CardContent></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {postList.map((p: any) => (
                <Card key={p.id}>
                  <CardContent className="pt-4 space-y-2">
                    <div className="flex items-start justify-between">
                      <Badge variant={postStatusVariant[p.status] || "secondary"} className="text-xs capitalize">{p.status}</Badge>
                      <span className="text-xs text-muted-foreground">{format(new Date(p.created_at), "dd/MM/yy", { locale: ptBR })}</span>
                    </div>
                    <p className="text-sm line-clamp-3">{p.conteudo}</p>
                    {p.data_agendamento && (
                      <p className="text-xs text-muted-foreground">Agendado: {format(new Date(p.data_agendamento), "dd/MM/yy HH:mm", { locale: ptBR })}</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="mencoes">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plataforma</TableHead>
                    <TableHead>Autor</TableHead>
                    <TableHead>Conteúdo</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mencaoList.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-8">Nenhuma menção encontrada</TableCell></TableRow>
                  ) : mencaoList.map((m: any) => (
                    <TableRow key={m.id}>
                      <TableCell>{platformIcons[m.plataforma] || m.plataforma}</TableCell>
                      <TableCell className="text-sm">{m.autor}</TableCell>
                      <TableCell className="text-xs max-w-xs truncate">{m.conteudo}</TableCell>
                      <TableCell className="text-xs">{format(new Date(m.data_mencao), "dd/MM/yy", { locale: ptBR })}</TableCell>
                      <TableCell><Badge variant={m.status === "nova" ? "default" : "secondary"} className="text-xs">{m.status}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* New Post Dialog */}
      <Dialog open={postDialog} onOpenChange={setPostDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Publicação</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Conteúdo</Label>
              <Textarea value={postForm.conteudo} onChange={(e) => setPostForm((p) => ({ ...p, conteudo: e.target.value }))} rows={4} placeholder="Escreva o conteúdo da publicação..." />
            </div>
            {contaList.length > 0 && (
              <div className="space-y-2">
                <Label>Conta</Label>
                <Select value={postForm.conta_id} onValueChange={(v) => setPostForm((p) => ({ ...p, conta_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Selecionar conta" /></SelectTrigger>
                  <SelectContent>
                    {contaList.map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome_conta} ({c.plataforma})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Agendamento (opcional)</Label>
                <Input type="datetime-local" value={postForm.data_agendamento} onChange={(e) => setPostForm((p) => ({ ...p, data_agendamento: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={postForm.status} onValueChange={(v) => setPostForm((p) => ({ ...p, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rascunho">Rascunho</SelectItem>
                    <SelectItem value="agendado">Agendado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button onClick={handleCreatePost} className="w-full" disabled={!postForm.conteudo || criarPost.isPending}>
              {criarPost.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Criar Publicação
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Account Dialog */}
      <Dialog open={contaDialog} onOpenChange={setContaDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Conectar Conta Social</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Plataforma</Label>
              <Select value={contaForm.plataforma} onValueChange={(v) => setContaForm((p) => ({ ...p, plataforma: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="facebook">Facebook</SelectItem>
                  <SelectItem value="linkedin">LinkedIn</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Nome da Conta / Página</Label>
              <Input value={contaForm.nome_conta} onChange={(e) => setContaForm((p) => ({ ...p, nome_conta: e.target.value }))} placeholder="Ex: ScD Advocacia Oficial" />
            </div>
            <Button onClick={handleCreateConta} className="w-full" disabled={!contaForm.nome_conta || criarConta.isPending}>
              {criarConta.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}Conectar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
