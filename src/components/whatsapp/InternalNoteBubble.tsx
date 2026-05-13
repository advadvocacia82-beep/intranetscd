import { useState } from "react";
import { Pencil, Trash2, StickyNote, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/useAuth";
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
import { toast } from "sonner";
import {
  InternalNote,
  useDeleteInternalNote,
  useUpdateInternalNote,
} from "@/hooks/useWhatsAppNotes";

interface Props {
  note: InternalNote;
}

export default function InternalNoteBubble({ note }: Props) {
  const { user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const updateMut = useUpdateInternalNote();
  const deleteMut = useDeleteInternalNote();

  const isOwner = user?.id === note.user_id;
  const time = new Date(note.created_at).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleSave = async () => {
    if (!draft.trim()) {
      toast.error("Anotação vazia");
      return;
    }
    try {
      await updateMut.mutateAsync({
        id: note.id,
        content: draft.trim(),
        conversationId: note.conversation_id,
      });
      toast.success("Anotação atualizada");
      setEditing(false);
    } catch (e: any) {
      toast.error("Erro ao atualizar", { description: e?.message });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMut.mutateAsync({ id: note.id, conversationId: note.conversation_id });
      toast.success("Anotação apagada");
    } catch (e: any) {
      toast.error("Erro ao apagar", { description: e?.message });
    }
  };

  return (
    <div className="flex justify-center my-2 group">
      <div className="relative mx-auto max-w-md w-full rounded-xl border border-yellow-200 bg-yellow-50 dark:bg-yellow-950/30 dark:border-yellow-900 px-3 py-2 text-sm text-yellow-900 dark:text-yellow-100 shadow-sm">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide opacity-80">
          <StickyNote size={11} />
          Anotação interna
        </div>

        {editing ? (
          <div className="mt-1 space-y-2">
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              className="resize-none text-sm bg-white/70 dark:bg-yellow-950/40"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setDraft(note.content);
                }}
              >
                <X size={12} className="mr-1" /> Cancelar
              </Button>
              <Button size="sm" onClick={handleSave} disabled={updateMut.isPending}>
                <Check size={12} className="mr-1" /> Salvar
              </Button>
            </div>
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words mt-1">{note.content}</p>
        )}

        <div className="mt-1 flex items-center justify-between text-[10px] opacity-70">
          <span>{note.user_name || "Usuário"}</span>
          <span>{time}</span>
        </div>

        {isOwner && !editing && (
          <div className="absolute -top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              size="sm"
              variant="outline"
              className="h-6 w-6 p-0 bg-background"
              title="Editar"
              onClick={() => setEditing(true)}
            >
              <Pencil size={11} />
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 w-6 p-0 bg-background text-destructive hover:text-destructive"
                  title="Apagar"
                >
                  <Trash2 size={11} />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Apagar anotação?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta ação não pode ser desfeita.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDelete}>Apagar</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </div>
  );
}
