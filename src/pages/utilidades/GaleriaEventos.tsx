import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { ImageIcon, Plus, Upload, Trash2, Eye } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useEventos } from "@/hooks/useUtilidades";
import { useUserRole } from "@/hooks/useUserRole";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export default function GaleriaEventos() {
  const { eventosQuery, createEvento, deleteEvento, uploadMidia } = useEventos();
  const { isAdmin } = useUserRole();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewEvento, setViewEvento] = useState<string | null>(null);
  const [form, setForm] = useState({ titulo: "", descricao: "", data_evento: new Date().toISOString().split("T")[0] });

  const handleCreate = () => {
    if (!form.titulo.trim()) return;
    createEvento.mutate(form, { onSuccess: () => { setDialogOpen(false); setForm({ titulo: "", descricao: "", data_evento: new Date().toISOString().split("T")[0] }); } });
  };

  return (
    <ModulePage title="Galeria de Eventos" description="Fotos e vídeos dos eventos do escritório" icon={ImageIcon}>
      <div className="flex justify-end mb-4">
        {(isAdmin) && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-1 h-4 w-4" /> Novo Evento</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Criar Evento</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Título</Label><Input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></div>
                <div><Label>Descrição</Label><Textarea value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></div>
                <div><Label>Data</Label><Input type="date" value={form.data_evento} onChange={(e) => setForm({ ...form, data_evento: e.target.value })} /></div>
                <Button onClick={handleCreate} disabled={createEvento.isPending} className="w-full">{createEvento.isPending ? "Criando..." : "Criar Evento"}</Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {eventosQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-48 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {eventosQuery.data?.map((ev) => (
            <Card key={ev.id} className="overflow-hidden hover:shadow-md transition-shadow cursor-pointer group" onClick={() => setViewEvento(ev.id)}>
              <div className="h-36 bg-muted flex items-center justify-center">
                {ev.capa_url ? (
                  <img src={ev.capa_url} alt={ev.titulo} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="h-12 w-12 text-muted-foreground/30" />
                )}
              </div>
              <CardContent className="p-4">
                <h3 className="font-semibold text-sm">{ev.titulo}</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {format(new Date(ev.data_evento), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </p>
              </CardContent>
            </Card>
          ))}
          {(!eventosQuery.data || eventosQuery.data.length === 0) && (
            <p className="col-span-full text-center text-muted-foreground py-12">Nenhum evento cadastrado</p>
          )}
        </div>
      )}

      {/* Event detail dialog */}
      <Dialog open={!!viewEvento} onOpenChange={() => setViewEvento(null)}>
        <DialogContent className="max-w-2xl">
          {viewEvento && <EventoDetail eventoId={viewEvento} onDelete={() => { deleteEvento.mutate(viewEvento); setViewEvento(null); }} isAdmin={isAdmin} uploadMidia={uploadMidia} />}
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}

function EventoDetail({ eventoId, onDelete, isAdmin, uploadMidia }: { eventoId: string; onDelete: () => void; isAdmin: boolean; uploadMidia: any }) {
  const midiasQuery = useQuery({
    queryKey: ["evento_midias", eventoId],
    queryFn: async () => {
      const { data, error } = await supabase.from("evento_midias").select("*").eq("evento_id", eventoId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const eventoQuery = useQuery({
    queryKey: ["eventos_galeria", eventoId],
    queryFn: async () => {
      const { data, error } = await supabase.from("eventos_galeria").select("*").eq("id", eventoId).single();
      if (error) throw error;
      return data;
    },
  });

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file) => uploadMidia.mutate({ eventoId, file }));
  };

  const ev = eventoQuery.data;

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{ev?.titulo || "Carregando..."}</DialogTitle>
      </DialogHeader>
      {ev?.descricao && <p className="text-sm text-muted-foreground">{ev.descricao}</p>}
      {ev && <p className="text-xs text-muted-foreground">{format(new Date(ev.data_evento), "dd/MM/yyyy")}</p>}

      <div className="flex gap-2">
        {isAdmin && (
          <>
            <Label htmlFor="upload-media" className="cursor-pointer">
              <Button variant="outline" size="sm" asChild><span><Upload className="mr-1 h-4 w-4" /> Upload</span></Button>
            </Label>
            <input id="upload-media" type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleUpload} />
            <Button variant="destructive" size="sm" onClick={onDelete}><Trash2 className="mr-1 h-4 w-4" /> Excluir Evento</Button>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-96 overflow-y-auto">
        {midiasQuery.data?.map((m) => (
          <a key={m.id} href={m.file_url} target="_blank" rel="noopener noreferrer" className="relative group rounded-lg overflow-hidden border border-border">
            {m.file_type?.startsWith("video") ? (
              <video src={m.file_url} className="w-full h-24 object-cover" />
            ) : (
              <img src={m.file_url} alt={m.file_name} className="w-full h-24 object-cover" />
            )}
            <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/20 transition-colors flex items-center justify-center">
              <Eye className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
          </a>
        ))}
        {(!midiasQuery.data || midiasQuery.data.length === 0) && (
          <p className="col-span-full text-center text-muted-foreground text-sm py-8">Nenhuma mídia neste evento</p>
        )}
      </div>
    </div>
  );
}
