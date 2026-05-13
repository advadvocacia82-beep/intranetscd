import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { X, Phone, Plus, Tag as TagIcon, Users, Check, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { TAG_PALETTE } from "./WhatsAppTagsTab";
import NotesWithMentions from "./NotesWithMentions";
import HandoffStatusCard from "./HandoffStatusCard";
import WhatsAppHelpButton from "./WhatsAppHelpButton";
import { WA_HELP_DETALHES } from "./whatsappHelpContent";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface WaTag { id: string; name: string; color: string }
interface Assignee { id: string; user_id: string; user_name: string }
interface Profile { user_id: string; full_name: string; avatar_url?: string | null }

interface Props {
  conversation: {
    id: string;
    contact_phone: string;
    contact_name?: string | null;
    contact_lid?: string | null;
    profile_picture_url?: string | null;
    ai_disabled?: boolean;
    conversation_state?: Record<string, any> | null;
  };
  onClose: () => void;
}

function getInitials(name: string | null | undefined, phone: string) {
  if (name) return name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();
  return phone.slice(-2);
}

export default function WhatsAppChatDetails({ conversation, onClose }: Props) {
  const { user } = useAuth();
  const [tags, setTags] = useState<WaTag[]>([]);
  const [contactTags, setContactTags] = useState<string[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [savingTags, setSavingTags] = useState(false);

  // Notas do contato
  const [contactNotes, setContactNotes] = useState("");
  const [mentionedIds, setMentionedIds] = useState<string[]>([]);
  const [savingNotes, setSavingNotes] = useState(false);

  // New tag inline dialog
  const [newTagOpen, setNewTagOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState(TAG_PALETTE[0]);

  const loadAll = async () => {
    const [tagsRes, contactRes, assigneesRes, profilesRes] = await Promise.all([
      supabase.from("whatsapp_tags").select("id,name,color").order("name"),
      supabase
        .from("whatsapp_contacts")
        .select("tags,notes")
        .eq("phone", conversation.contact_phone)
        .maybeSingle(),
      supabase
        .from("whatsapp_conversation_assignees")
        .select("id,user_id,user_name")
        .eq("conversation_id", conversation.id),
      supabase.rpc("get_all_profiles"),
    ]);

    setTags((tagsRes.data as WaTag[]) || []);
    setContactTags(((contactRes.data as any)?.tags as string[]) || []);
    setContactNotes(((contactRes.data as any)?.notes as string) || "");
    setAssignees((assigneesRes.data as Assignee[]) || []);

    const profsRaw = (profilesRes.data as any[]) || [];
    setProfiles(
      profsRaw
        .filter((p) => p.approved)
        .map((p) => ({ user_id: p.user_id, full_name: p.full_name, avatar_url: p.avatar_url }))
    );
  };

  useEffect(() => { loadAll(); }, [conversation.id, conversation.contact_phone]);

  const persistTags = async (next: string[]) => {
    if (!user) return;
    setSavingTags(true);
    const { error } = await supabase
      .from("whatsapp_contacts")
      .upsert(
        {
          user_id: user.id,
          phone: conversation.contact_phone,
          name: conversation.contact_name,
          tags: next,
        },
        { onConflict: "user_id,phone" }
      );
    setSavingTags(false);
    if (error) toast.error("Erro ao salvar tags", { description: error.message });
  };

  const toggleTag = (tagName: string) => {
    const next = contactTags.includes(tagName)
      ? contactTags.filter((t) => t !== tagName)
      : [...contactTags, tagName];
    setContactTags(next);
    persistTags(next);
  };

  const createAndAttachTag = async () => {
    if (!newTagName.trim() || !user) return;
    const { data, error } = await supabase
      .from("whatsapp_tags")
      .insert({ name: newTagName.trim(), color: newTagColor, user_id: user.id })
      .select()
      .single();
    if (error) return toast.error("Erro", { description: error.message });
    const t = data as WaTag;
    setTags((prev) => [...prev, t]);
    const next = [...contactTags, t.name];
    setContactTags(next);
    await persistTags(next);
    setNewTagOpen(false);
    setNewTagName("");
    setNewTagColor(TAG_PALETTE[0]);
    toast.success("Tag criada e atribuída");
  };

  const addAssignee = async (p: Profile) => {
    const { data, error } = await supabase
      .from("whatsapp_conversation_assignees")
      .insert({
        conversation_id: conversation.id,
        user_id: p.user_id,
        user_name: p.full_name,
      })
      .select()
      .single();
    if (error) return toast.error("Erro", { description: error.message });
    setAssignees((prev) => [...prev, data as Assignee]);
    toast.success(`${p.full_name} atribuído`);
  };

  const removeAssignee = async (a: Assignee) => {
    const { error } = await supabase
      .from("whatsapp_conversation_assignees")
      .delete()
      .eq("id", a.id);
    if (error) return toast.error("Erro", { description: error.message });
    setAssignees((prev) => prev.filter((x) => x.id !== a.id));
  };

  const saveContactNotes = async () => {
    if (!user) return;
    setSavingNotes(true);
    const { error } = await supabase
      .from("whatsapp_contacts")
      .upsert(
        {
          user_id: user.id,
          phone: conversation.contact_phone,
          name: conversation.contact_name,
          notes: contactNotes,
        },
        { onConflict: "user_id,phone" }
      );
    setSavingNotes(false);
    if (error) {
      toast.error("Erro ao salvar nota", { description: error.message });
      return;
    }
    toast.success("Nota do contato salva");

    if (mentionedIds.length > 0) {
      const excerpt = contactNotes.trim().slice(0, 140);
      const { error: rpcErr } = await supabase.rpc("notify_whatsapp_note_mentions", {
        p_conversation_id: conversation.id,
        p_contact_phone: conversation.contact_phone,
        p_contact_name: conversation.contact_name || conversation.contact_phone,
        p_note_excerpt: excerpt,
        p_mentioned_user_ids: mentionedIds,
      });
      if (rpcErr) {
        console.warn("notify_whatsapp_note_mentions falhou:", rpcErr.message);
      } else {
        toast.success(`${mentionedIds.length} usuário(s) notificado(s)`);
      }
    }
  };

  const clearContactNotes = async () => {
    if (!user) return;
    const { error } = await supabase
      .from("whatsapp_contacts")
      .upsert(
        {
          user_id: user.id,
          phone: conversation.contact_phone,
          name: conversation.contact_name,
          notes: "",
        },
        { onConflict: "user_id,phone" }
      );
    if (error) {
      toast.error("Erro ao apagar notas", { description: error.message });
      return;
    }
    setContactNotes("");
    setMentionedIds([]);
    toast.success("Notas do contato apagadas");
  };

  const availableProfiles = useMemo(
    () => profiles.filter((p) => !assignees.some((a) => a.user_id === p.user_id)),
    [profiles, assignees]
  );

  return (
    <div className="w-80 border-l border-[hsl(var(--wa-border))] bg-[hsl(var(--wa-bg-surface))] flex flex-col h-full shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[hsl(var(--wa-border))]">
        <h3 className="font-semibold text-sm text-[hsl(var(--wa-text-primary))]">Detalhes do contato</h3>
        <div className="flex items-center gap-1">
          <WhatsAppHelpButton {...WA_HELP_DETALHES} size="icon" />
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X size={16} />
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1 p-4">
        <div className="space-y-6">
          <HandoffStatusCard conversation={conversation} />
          {/* Header */}
          <div className="flex flex-col items-center gap-2 py-2">
            <Avatar className="h-20 w-20">
              <AvatarImage src={conversation.profile_picture_url || undefined} />
              <AvatarFallback className="text-2xl font-bold bg-[hsl(var(--wa-accent-blue))]/20 text-[hsl(var(--wa-accent-blue))]">
                {getInitials(conversation.contact_name, conversation.contact_phone)}
              </AvatarFallback>
            </Avatar>
            <p className="font-semibold text-sm text-[hsl(var(--wa-text-primary))] text-center">
              {conversation.contact_name || conversation.contact_phone}
            </p>
            <p className="text-xs text-[hsl(var(--wa-text-muted))] flex items-center gap-1">
              <Phone size={11} /> {conversation.contact_phone}
            </p>
          </div>

          {/* Tags */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-[hsl(var(--wa-text-muted))]">
                <TagIcon size={12} /> Tags
                {savingTags && <span className="text-[10px] opacity-60">salvando...</span>}
              </Label>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0"
                onClick={() => setNewTagOpen(true)}
                title="Criar nova tag"
              >
                <Plus size={13} />
              </Button>
            </div>

            {tags.length === 0 ? (
              <p className="text-xs text-[hsl(var(--wa-text-muted))] italic">
                Nenhuma tag no catálogo. Crie em "Tags".
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => {
                  const active = contactTags.includes(t.name);
                  return (
                    <button
                      key={t.id}
                      onClick={() => toggleTag(t.name)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium border transition-all",
                        active
                          ? "text-white border-transparent"
                          : "bg-transparent border-[hsl(var(--wa-border))] text-[hsl(var(--wa-text-muted))] hover:bg-[hsl(var(--wa-bg-elevated))]"
                      )}
                      style={active ? { backgroundColor: t.color } : { borderColor: t.color + "60", color: t.color }}
                    >
                      {active && <Check size={10} />}
                      {t.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Responsáveis */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-[hsl(var(--wa-text-muted))]">
                <Users size={12} /> Responsáveis
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 w-6 p-0"
                    title="Adicionar responsável"
                    disabled={availableProfiles.length === 0}
                  >
                    <Plus size={13} />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-56 p-1">
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground px-2 py-1.5">
                    Atribuir a
                  </div>
                  <ScrollArea className="max-h-64">
                    {availableProfiles.length === 0 && (
                      <p className="text-xs text-muted-foreground px-2 py-3 text-center">
                        Todos já atribuídos
                      </p>
                    )}
                    {availableProfiles.map((p) => (
                      <button
                        key={p.user_id}
                        onClick={() => addAssignee(p)}
                        className="w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent text-left"
                      >
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={p.avatar_url || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {getInitials(p.full_name, "")}
                          </AvatarFallback>
                        </Avatar>
                        <span className="truncate">{p.full_name}</span>
                      </button>
                    ))}
                  </ScrollArea>
                </PopoverContent>
              </Popover>
            </div>

            {assignees.length === 0 ? (
              <p className="text-xs text-[hsl(var(--wa-text-muted))] italic">
                Ninguém atribuído
              </p>
            ) : (
              <div className="space-y-1.5">
                {assignees.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between bg-[hsl(var(--wa-bg-elevated))] rounded-lg px-2 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="h-6 w-6">
                        <AvatarFallback className="text-[10px] bg-[hsl(var(--wa-accent-blue))]/20 text-[hsl(var(--wa-accent-blue))]">
                          {getInitials(a.user_name, "")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-xs font-medium truncate">{a.user_name}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-[hsl(var(--wa-text-muted))] hover:text-destructive"
                      onClick={() => removeAssignee(a)}
                    >
                      <X size={11} />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Notas do contato */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <Label className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-[hsl(var(--wa-text-muted))]">
                <StickyNote size={12} /> Notas do contato
                {savingNotes && <span className="text-[10px] opacity-60">salvando...</span>}
              </Label>
              {contactNotes && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-[hsl(var(--wa-text-muted))] hover:text-destructive"
                      title="Apagar todas as notas"
                    >
                      <Trash2 size={12} />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Apagar todas as notas do contato?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta ação não pode ser desfeita.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={clearContactNotes}>Apagar</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
            <NotesWithMentions
              value={contactNotes}
              onChange={(v, ids) => {
                setContactNotes(v);
                setMentionedIds(ids);
              }}
              profiles={profiles.map((p) => ({ user_id: p.user_id, full_name: p.full_name }))}
              placeholder="Anotações sobre este contato. Use @ para mencionar alguém."
              rows={4}
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">
                {mentionedIds.length > 0
                  ? `${mentionedIds.length} usuário(s) será(ão) notificado(s)`
                  : "Use @ para mencionar e notificar"}
              </span>
              <Button size="sm" onClick={saveContactNotes} disabled={savingNotes}>
                Salvar nota
              </Button>
            </div>
          </div>
        </div>
      </ScrollArea>

      {/* Inline new tag */}
      <Dialog open={newTagOpen} onOpenChange={setNewTagOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova tag</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Nome *</Label>
              <Input
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder="Ex: VIP, Urgente..."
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
                    onClick={() => setNewTagColor(c)}
                    className={cn(
                      "h-8 w-8 rounded-full border-2 transition-all",
                      newTagColor === c ? "border-foreground scale-110" : "border-transparent"
                    )}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewTagOpen(false)}>Cancelar</Button>
            <Button onClick={createAndAttachTag} disabled={!newTagName.trim()}>
              Criar e atribuir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
