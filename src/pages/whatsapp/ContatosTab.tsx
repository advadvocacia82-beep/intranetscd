import React, { useState } from "react";
import { Plus, Trash2, Edit, MessageCircle, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useContacts, useCreateConversation, WContact } from "@/hooks/useWhatsapp";
import { useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";

function ContactForm({ contact, onSave, onClose }: { contact?: WContact; onSave: (data: Partial<WContact> & { phone: string }) => void; onClose: () => void }) {
  const [form, setForm] = useState<Partial<WContact> & { phone: string }>({
    id: contact?.id,
    phone: contact?.phone || "",
    name: contact?.name || "",
    email: contact?.email || "",
    notes: contact?.notes || "",
    bot_disabled: contact?.bot_disabled || false,
    tags: contact?.tags || [],
  });
  const [tagInput, setTagInput] = useState(contact?.tags?.join(", ") || "");

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Telefone *</Label>
          <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <div>
          <Label>Nome</Label>
          <Input value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
      </div>
      <div>
        <Label>E-mail</Label>
        <Input value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      <div>
        <Label>Tags (separadas por vírgula)</Label>
        <Input value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="cliente, vip, lead" />
      </div>
      <div>
        <Label>Notas</Label>
        <Textarea value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </div>
      <div className="flex items-center justify-between">
        <Label className="flex items-center gap-1"><Bot size={12} />Bot Desativado</Label>
        <Switch checked={form.bot_disabled} onCheckedChange={(v) => setForm({ ...form, bot_disabled: v })} />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancelar</Button>
        <Button onClick={() => onSave({ ...form, tags: tagInput.split(",").map((t) => t.trim()).filter(Boolean) })} disabled={!form.phone}>
          Salvar
        </Button>
      </DialogFooter>
    </div>
  );
}

export default function ContatosTab() {
  const { data: contacts = [], upsertContact, deleteContact } = useContacts();
  const createConv = useCreateConversation();
  const [search, setSearch] = useState("");
  const [editContact, setEditContact] = useState<WContact | null | "new">(null);

  const filtered = contacts.filter((c) =>
    !search || (c.name || "").toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search)
  );

  const handleStartConv = async (contact: WContact) => {
    await createConv.mutateAsync({ phone: contact.phone, name: contact.name || undefined });
    toast({ title: "Conversa iniciada!", description: `Acesse a aba Conversas para continuar` });
  };

  return (
    <div className="p-4 space-y-4 text-[hsl(var(--wa-text-primary))]">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-lg">Contatos ({contacts.length})</h2>
        <Button size="sm" onClick={() => setEditContact("new")}><Plus size={14} className="mr-1" />Adicionar</Button>
      </div>
      <Input placeholder="Buscar por nome ou telefone..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <ScrollArea className="h-[calc(100vh-280px)]">
        <div className="space-y-2">
          {filtered.map((c) => (
            <div key={c.id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-accent/30 transition-colors">
              <Avatar className="h-10 w-10 shrink-0">
                <AvatarFallback className="text-xs font-bold bg-primary/10 text-primary">
                  {(c.name || c.phone).slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-sm">{c.name || c.phone}</p>
                  {c.bot_disabled && <Badge variant="outline" className="text-[10px]"><Bot size={8} className="mr-0.5" />Bot off</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">{c.phone}</p>
                {c.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {c.tags.map((tag, i) => <Badge key={i} variant="secondary" className="text-[10px] h-4">{tag}</Badge>)}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => handleStartConv(c)}>
                  <MessageCircle size={14} />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditContact(c)}>
                  <Edit size={14} />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => deleteContact.mutate(c.id)}>
                  <Trash2 size={14} className="text-destructive" />
                </Button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <p className="text-center text-sm text-muted-foreground py-8">Nenhum contato</p>}
        </div>
      </ScrollArea>

      <Dialog open={!!editContact} onOpenChange={() => setEditContact(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editContact === "new" ? "Novo Contato" : "Editar Contato"}</DialogTitle>
          </DialogHeader>
          <ContactForm
            contact={editContact !== "new" ? (editContact || undefined) : undefined}
            onSave={async (data) => {
              await upsertContact.mutateAsync(data);
              setEditContact(null);
            }}
            onClose={() => setEditContact(null)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
