import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, Pencil, Trash2, Tag as TagIcon } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import WhatsAppHelpButton from "./WhatsAppHelpButton";
import { WA_HELP_TAGS } from "./whatsappHelpContent";

export const TAG_PALETTE = [
  "#3b82f6", "#22c55e", "#ef4444", "#f59e0b",
  "#a855f7", "#ec4899", "#14b8a6", "#64748b",
];

interface WaTag {
  id: string;
  name: string;
  color: string;
  user_id: string;
  created_at: string;
}

export default function WhatsAppTagsTab() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const [tags, setTags] = useState<WaTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WaTag | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState(TAG_PALETTE[0]);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("whatsapp_tags")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error("Erro ao carregar tags", { description: error.message });
    setTags((data as WaTag[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openNew = () => {
    setEditing(null);
    setName("");
    setColor(TAG_PALETTE[0]);
    setOpen(true);
  };

  const openEdit = (t: WaTag) => {
    setEditing(t);
    setName(t.name);
    setColor(t.color);
    setOpen(true);
  };

  const save = async () => {
    if (!name.trim() || !user) return;
    if (editing) {
      const { error } = await supabase
        .from("whatsapp_tags")
        .update({ name: name.trim(), color })
        .eq("id", editing.id);
      if (error) return toast.error("Erro", { description: error.message });
      toast.success("Tag atualizada");
    } else {
      const { error } = await supabase
        .from("whatsapp_tags")
        .insert({ name: name.trim(), color, user_id: user.id });
      if (error) return toast.error("Erro", { description: error.message });
      toast.success("Tag criada");
    }
    setOpen(false);
    load();
  };

  const remove = async (t: WaTag) => {
    if (!confirm(`Apagar a tag "${t.name}"?`)) return;
    const { error } = await supabase.from("whatsapp_tags").delete().eq("id", t.id);
    if (error) return toast.error("Erro", { description: error.message });
    toast.success("Tag apagada");
    load();
  };

  const canDelete = (t: WaTag) => isAdmin || t.user_id === user?.id;

  return (
    <div className="flex flex-col h-full p-6 gap-4 bg-[hsl(var(--wa-bg-base))] text-[hsl(var(--wa-text-primary))]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TagIcon size={18} className="text-[hsl(var(--wa-accent-blue))]" />
          <h2 className="text-base font-bold">Catálogo de Tags</h2>
          <span className="text-xs text-[hsl(var(--wa-text-muted))]">
            ({tags.length})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <WhatsAppHelpButton {...WA_HELP_TAGS} />
          <Button onClick={openNew} size="sm" className="bg-[hsl(var(--wa-accent-blue))]">
            <Plus size={14} className="mr-1" /> Nova tag
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1">
        {loading && (
          <p className="text-center text-xs text-[hsl(var(--wa-text-muted))] py-6">
            Carregando...
          </p>
        )}
        {!loading && tags.length === 0 && (
          <div className="text-center py-12 text-[hsl(var(--wa-text-muted))]">
            <TagIcon size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">Nenhuma tag cadastrada ainda.</p>
            <p className="text-xs mt-1">Crie tags para classificar seus contatos.</p>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {tags.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-xl border border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))] px-4 py-3 hover:border-[hsl(var(--wa-accent-blue))] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-4 w-4 rounded-full shrink-0"
                  style={{ backgroundColor: t.color }}
                />
                <span className="text-sm font-medium truncate">{t.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 w-7 p-0"
                  onClick={() => openEdit(t)}
                  title="Editar"
                >
                  <Pencil size={13} />
                </Button>
                {canDelete(t) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 text-destructive"
                    onClick={() => remove(t)}
                    title="Apagar"
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tag" : "Nova tag"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome *</Label>
              <Input
                placeholder="Ex: VIP, Urgente, Trabalhista..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
              />
            </div>
            <div>
              <Label className="mb-2 block">Cor</Label>
              <div className="flex flex-wrap gap-2">
                {TAG_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn(
                      "h-8 w-8 rounded-full border-2 transition-all",
                      color === c ? "border-foreground scale-110" : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={!name.trim()}>
              {editing ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
