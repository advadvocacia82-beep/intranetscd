import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Copy, CopyPlus, Eye, Pencil, Plus, QrCode, ClipboardList, Sparkles, Share2 } from "lucide-react";
import {
  useAlternarAtivo,
  useCriarModelosIniciais,
  useDuplicarFormulario,
  useFormularios,
} from "@/hooks/useFormularios";
import { linkPublico, linkVencido } from "@/lib/formularios/tipos";
import { rotuloArea } from "@/lib/formularios/modelos";
import EditorFormularioDialog from "./EditorFormularioDialog";
import QrCodeDialog from "./QrCodeDialog";
import { toast } from "sonner";

export default function AbaFormularios() {
  const { data, isLoading } = useFormularios();
  const alternar = useAlternarAtivo();
  const criarModelos = useCriarModelosIniciais();
  const duplicar = useDuplicarFormulario();

  const [editando, setEditando] = useState<string | null>(null);
  const [editorAberto, setEditorAberto] = useState(false);
  const [qr, setQr] = useState<{ nome: string; link: string } | null>(null);

  async function compartilhar(nome: string, token: string) {
    const url = linkPublico(token);
    if (navigator.share) {
      try {
        await navigator.share({ title: nome, text: `Formulário — ${nome}`, url });
        return;
      } catch (e) {
        if ((e as { name?: string })?.name === "AbortError") return;
      }
    }
    await navigator.clipboard.writeText(url);
    toast.success("Link público copiado para compartilhar");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Cada formulário tem um link próprio para enviar ao cliente por WhatsApp ou QR Code.
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => criarModelos.mutate()}
            disabled={criarModelos.isPending}
          >
            <Sparkles size={15} className="mr-1.5" /> Criar modelos prontos
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditando(null);
              setEditorAberto(true);
            }}
          >
            <Plus size={15} className="mr-1.5" /> Novo formulário
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : !data?.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
            <ClipboardList size={30} className="text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Nenhum formulário ainda. Use “Criar modelos prontos” para começar com Geral, INSS e
              benefícios, Banco, Família, Trabalho e Outros assuntos.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.map((f) => (
            <Card key={f.id} className="rounded-2xl">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-display font-semibold">{f.nome}</h3>
                    <p className="text-xs text-muted-foreground">
                      {rotuloArea(f.area)} · {f.respostas ?? 0} resposta(s)
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge
                      variant="outline"
                      className={
                        linkVencido(f.expira_em)
                          ? "bg-amber-500/10 text-amber-600 border-amber-500/30"
                          : f.ativo
                            ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/30"
                            : "bg-muted text-muted-foreground"
                      }
                    >
                      {linkVencido(f.expira_em) ? "Prazo terminado" : f.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                    <Switch
                      checked={f.ativo}
                      aria-label="Ativar ou desativar"
                      onCheckedChange={(v) => alternar.mutate({ id: f.id, ativo: v })}
                    />
                  </div>
                </div>

                {f.descricao && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">{f.descricao}</p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditando(f.id);
                      setEditorAberto(true);
                    }}
                  >
                    <Pencil size={14} className="mr-1.5" /> Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => window.open(linkPublico(f.token_publico), "_blank", "noopener,noreferrer")}
                  >
                    <Eye size={14} className="mr-1.5" /> Visualizar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void compartilhar(f.nome, f.token_publico)}
                  >
                    <Share2 size={14} className="mr-1.5" /> Compartilhar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(linkPublico(f.token_publico));
                      toast.success("Link público copiado");
                    }}
                  >
                    <Copy size={14} className="mr-1.5" /> Copiar link
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setQr({ nome: f.nome, link: linkPublico(f.token_publico) })}
                  >
                    <QrCode size={14} className="mr-1.5" /> QR Code
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={duplicar.isPending}
                    onClick={() => duplicar.mutate(f.id)}
                  >
                    <CopyPlus size={14} className="mr-1.5" /> Duplicar
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <EditorFormularioDialog
        formularioId={editando}
        open={editorAberto}
        onOpenChange={setEditorAberto}
      />
      {qr && (
        <QrCodeDialog
          open={!!qr}
          onOpenChange={(v) => !v && setQr(null)}
          nome={qr.nome}
          link={qr.link}
        />
      )}
    </div>
  );
}
