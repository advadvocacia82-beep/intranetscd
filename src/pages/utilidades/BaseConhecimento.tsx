import { useState } from "react";
import { motion } from "framer-motion";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BookOpen, Plus, Search, ChevronRight, Edit2, Trash2, Eye, Tag, Clock, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useWikiCategorias, useWikiArtigos, useWikiArtigo, useCreateWikiArtigo, useUpdateWikiArtigo, useDeleteWikiArtigo, type WikiArtigo } from "@/hooks/useWiki";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";

function ArtigoFormDialog({ artigo, open, onClose }: { artigo?: WikiArtigo; open: boolean; onClose: () => void }) {
  const { data: categorias = [] } = useWikiCategorias();
  const { mutate: create, isPending: creating } = useCreateWikiArtigo();
  const { mutate: update, isPending: updating } = useUpdateWikiArtigo();
  const [form, setForm] = useState({
    titulo: artigo?.titulo || "",
    categoria_id: artigo?.categoria_id || "",
    conteudo: artigo?.conteudo || "",
    tags: artigo?.tags?.join(", ") || "",
  });

  const isPending = creating || updating;
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = () => {
    if (!form.titulo || !form.conteudo) return;
    const payload = {
      titulo: form.titulo,
      categoria_id: form.categoria_id || null,
      conteudo: form.conteudo,
      tags: form.tags ? form.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
    };
    if (artigo) {
      update({ id: artigo.id, ...payload }, { onSuccess: onClose });
    } else {
      create(payload, { onSuccess: onClose });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{artigo ? "Editar Artigo" : "Novo Artigo"}</DialogTitle></DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Título *</Label>
            <Input value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Título do artigo" />
          </div>
          <div className="space-y-1">
            <Label>Categoria</Label>
            <Select value={form.categoria_id} onValueChange={(v) => set("categoria_id", v)}>
              <SelectTrigger><SelectValue placeholder="Selecionar categoria" /></SelectTrigger>
              <SelectContent>
                {categorias.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Tags (separadas por vírgula)</Label>
            <Input value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="ex: procedimento, rh, legal" />
          </div>
          <div className="space-y-1">
            <Label>Conteúdo (Markdown) *</Label>
            <Textarea
              value={form.conteudo}
              onChange={(e) => set("conteudo", e.target.value)}
              rows={12}
              placeholder="# Título&#10;&#10;Escreva o conteúdo do artigo em Markdown...&#10;&#10;## Seção&#10;&#10;Texto do artigo."
              className="font-mono text-sm"
            />
            <p className="text-xs text-muted-foreground">Suporta formatação Markdown: **negrito**, *itálico*, # cabeçalhos, listas, etc.</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!form.titulo || !form.conteudo || isPending}>
            {isPending ? "Salvando..." : "Publicar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ArtigoView({ artigoId, onBack }: { artigoId: string; onBack: () => void }) {
  const { data: artigo, isLoading } = useWikiArtigo(artigoId);
  const { mutate: deletar } = useDeleteWikiArtigo();
  const { isAdmin } = useUserRole();
  const { user } = useAuth();
  const [editOpen, setEditOpen] = useState(false);

  if (isLoading) return <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">Carregando artigo...</div>;
  if (!artigo) return <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">Artigo não encontrado.</div>;

  const canEdit = isAdmin || artigo.autor_id === user?.id;

  return (
    <div className="flex-1 space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1 text-muted-foreground">
          <ChevronRight className="w-3 h-3 rotate-180" /> Voltar
        </Button>
        <span className="text-muted-foreground text-sm">/</span>
        <span className="text-sm">{artigo.wiki_categorias?.nome}</span>
        <span className="text-muted-foreground text-sm">/</span>
        <span className="text-sm font-medium">{artigo.titulo}</span>
        {canEdit && (
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" className="gap-1 h-7 text-xs" onClick={() => setEditOpen(true)}>
              <Edit2 className="w-3 h-3" /> Editar
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1 h-7 text-xs text-destructive border-destructive/30">
                  <Trash2 className="w-3 h-3" /> Excluir
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Excluir artigo?</AlertDialogTitle>
                  <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={() => { deletar(artigo.id); onBack(); }} className="bg-destructive text-destructive-foreground">Excluir</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          <h1 className="text-2xl font-display font-bold mb-2">{artigo.titulo}</h1>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mb-6 pb-4 border-b">
            {artigo.wiki_categorias && (
              <span className="flex items-center gap-1">
                <FolderOpen className="w-3 h-3" /> {artigo.wiki_categorias.nome}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" /> Atualizado em {format(parseISO(artigo.updated_at), "dd/MM/yyyy", { locale: ptBR })}
            </span>
            <span className="flex items-center gap-1">
              <Eye className="w-3 h-3" /> {artigo.visualizacoes} visualizações
            </span>
          </div>
          {artigo.tags && artigo.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-4">
              {artigo.tags.map((tag) => (
                <Badge key={tag} variant="secondary" className="text-xs gap-1">
                  <Tag className="w-2.5 h-2.5" /> {tag}
                </Badge>
              ))}
            </div>
          )}
          <div className="prose-sm max-w-none">
            <MarkdownRenderer content={artigo.conteudo} />
          </div>
        </CardContent>
      </Card>

      {editOpen && <ArtigoFormDialog artigo={artigo} open={editOpen} onClose={() => setEditOpen(false)} />}
    </div>
  );
}

export default function BaseConhecimento() {
  const { data: categorias = [] } = useWikiCategorias();
  const [selectedCategoria, setSelectedCategoria] = useState<string | undefined>();
  const { data: artigos = [], isLoading } = useWikiArtigos(selectedCategoria);
  const [search, setSearch] = useState("");
  const [selectedArtigoId, setSelectedArtigoId] = useState<string | null>(null);
  const [novoOpen, setNovoOpen] = useState(false);
  const { isAdmin } = useUserRole();

  const filteredArtigos = artigos.filter((a) =>
    a.titulo.toLowerCase().includes(search.toLowerCase()) ||
    (a.tags || []).some((t) => t.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-primary" /> Base de Conhecimento
            </h1>
            <p className="text-sm text-muted-foreground mt-1">Wiki interna com procedimentos, políticas e manuais</p>
          </div>
          {isAdmin && (
            <Button onClick={() => setNovoOpen(true)} className="gap-2">
              <Plus className="w-4 h-4" /> Novo Artigo
            </Button>
          )}
        </div>
      </motion.div>

      <div className="flex gap-6">
        {/* Sidebar */}
        <aside className="w-56 shrink-0 space-y-1">
          <button
            onClick={() => { setSelectedCategoria(undefined); setSelectedArtigoId(null); }}
            className={cn("w-full text-left px-3 py-2 rounded-md text-sm transition-colors", !selectedCategoria ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted/50")}
          >
            Todos os artigos
          </button>
          <p className="text-[11px] uppercase text-muted-foreground font-semibold tracking-wider px-3 pt-2">Categorias</p>
          {categorias.map((cat) => (
            <button
              key={cat.id}
              onClick={() => { setSelectedCategoria(cat.id); setSelectedArtigoId(null); }}
              className={cn("w-full text-left px-3 py-2 rounded-md text-sm transition-colors flex items-center gap-2", selectedCategoria === cat.id ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted/50")}
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0" />
              {cat.nome}
            </button>
          ))}
        </aside>

        {/* Content */}
        {selectedArtigoId ? (
          <ArtigoView artigoId={selectedArtigoId} onBack={() => setSelectedArtigoId(null)} />
        ) : (
          <div className="flex-1 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar artigos..." className="pl-9" />
            </div>

            {isLoading ? (
              <div className="text-center py-10 text-muted-foreground text-sm">Carregando...</div>
            ) : filteredArtigos.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <BookOpen className="w-14 h-14 mx-auto mb-3 opacity-25" />
                <p className="text-sm">Nenhum artigo encontrado.</p>
                {isAdmin && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => setNovoOpen(true)}>
                    <Plus className="w-3 h-3 mr-1" /> Criar Artigo
                  </Button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredArtigos.map((artigo) => (
                  <motion.div key={artigo.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                    <Card className="hover:border-primary/30 cursor-pointer transition-colors h-full" onClick={() => setSelectedArtigoId(artigo.id)}>
                      <CardContent className="pt-5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-medium text-sm leading-snug line-clamp-2">{artigo.titulo}</h3>
                          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                        </div>
                        {artigo.wiki_categorias && (
                          <Badge variant="outline" className="text-xs">{artigo.wiki_categorias.nome}</Badge>
                        )}
                        {artigo.tags && artigo.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {artigo.tags.slice(0, 3).map((tag) => (
                              <span key={tag} className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded">{tag}</span>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground pt-1">
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{format(parseISO(artigo.updated_at), "dd/MM/yyyy")}</span>
                          <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{artigo.visualizacoes}</span>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <ArtigoFormDialog open={novoOpen} onClose={() => setNovoOpen(false)} />
    </div>
  );
}
