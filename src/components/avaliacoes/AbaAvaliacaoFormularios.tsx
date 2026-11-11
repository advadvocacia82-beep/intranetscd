import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Copy, MessageCircle, Pencil, Plus, QrCode, Star, Trash2 } from "lucide-react";
import EditorAvaliacaoDialog from "./EditorAvaliacaoDialog";
import QrCodeAvaliacaoDialog from "./QrCodeAvaliacaoDialog";

export type AvaliacaoFormulario = {
  id: string;
  token_publico: string;
  slug?: string | null;
  titulo: string;
  descricao: string | null;
  cor_primaria: string;
  ativo: boolean;
  publicado: boolean;
  created_at: string;
};

export function linkPublico(token: string) {
  return `https://intranetscd.lovable.app/avaliacao/${token}`;
}

export default function AbaAvaliacaoFormularios() {
  const queryClient = useQueryClient();
  const [editorAberto, setEditorAberto] = useState(false);
  const [editando, setEditando] = useState<AvaliacaoFormulario | null>(null);
  const [qrForm, setQrForm] = useState<AvaliacaoFormulario | null>(null);

  const { data: formularios = [], isLoading } = useQuery({
    queryKey: ["avaliacao-formularios"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacao_formularios")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as AvaliacaoFormulario[];
    },
  });

  const invalidar = () => queryClient.invalidateQueries({ queryKey: ["avaliacao-formularios"] });

  const alternar = useMutation({
    mutationFn: async ({ id, campo, valor }: { id: string; campo: "ativo" | "publicado"; valor: boolean }) => {
      const { error } = await supabase
        .from("avaliacao_formularios")
        .update({ [campo]: valor, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: invalidar,
    onError: () => toast.error("Não foi possível atualizar o formulário."),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("avaliacao_formularios").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidar();
      toast.success("Formulário excluído.");
    },
    onError: () => toast.error("Não foi possível excluir."),
  });

  function copiarLink(f: AvaliacaoFormulario) {
    navigator.clipboard.writeText(linkPublico(f.slug ?? f.token_publico));
    toast.success("Link copiado.");
  }

  function compartilharWhatsApp(f: AvaliacaoFormulario) {
    const texto = encodeURIComponent(
      `${f.titulo}\nSua opinião é muito importante para nós. Responda rapidinho:\n${linkPublico(f.slug ?? f.token_publico)}`,
    );
    window.open(`https://wa.me/?text=${texto}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setEditando(null);
            setEditorAberto(true);
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          Novo formulário
        </Button>
      </div>

      {isLoading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Carregando…</p>
      ) : formularios.length === 0 ? (
        <Card className="rounded-2xl">
          <CardContent className="py-12 text-center">
            <Star className="mx-auto mb-3 h-10 w-10 text-muted-foreground/40" />
            <p className="font-medium">Nenhum formulário de avaliação ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Crie o primeiro para começar a coletar a satisfação dos clientes.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {formularios.map((f) => (
            <Card key={f.id} className="rounded-2xl">
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{f.titulo}</p>
                    {f.descricao && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{f.descricao}</p>
                    )}
                  </div>
                  <Badge variant={f.publicado ? "default" : "secondary"}>
                    {f.publicado ? "Publicado" : "Rascunho"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between rounded-xl border p-3 text-sm">
                  <span className="text-muted-foreground">Link ativo</span>
                  <Switch
                    checked={f.ativo}
                    onCheckedChange={(v) => alternar.mutate({ id: f.id, campo: "ativo", valor: v })}
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditando(f);
                      setEditorAberto(true);
                    }}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copiarLink(f)} disabled={!f.publicado}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copiar link
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setQrForm(f)} disabled={!f.publicado}>
                    <QrCode className="mr-1.5 h-3.5 w-3.5" />
                    QR Code
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => compartilharWhatsApp(f)}
                    disabled={!f.publicado}
                  >
                    <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
                    WhatsApp
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => {
                      if (window.confirm(`Excluir "${f.titulo}" e todas as respostas dele?`)) {
                        excluir.mutate(f.id);
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <EditorAvaliacaoDialog
        aberto={editorAberto}
        onFechar={() => setEditorAberto(false)}
        formulario={editando}
        onSalvo={invalidar}
      />
      <QrCodeAvaliacaoDialog formulario={qrForm} onFechar={() => setQrForm(null)} />
    </div>
  );
}
