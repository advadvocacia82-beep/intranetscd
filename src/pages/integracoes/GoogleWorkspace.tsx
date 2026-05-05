import { useState } from "react";
import { Mail, FolderOpen, CalendarDays, Video, Link2, ExternalLink, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useDriveStatus, useDriveFiles } from "@/hooks/useGoogleDrive";

// Onda 4 — Google Workspace com dados REAIS (gmail-list, google-drive-proxy, google-calendar-sync, google-meet-create)
export default function GoogleWorkspace() {
  const [searchEmail, setSearchEmail] = useState("");
  const driveStatus = useDriveStatus();
  const connected = !!driveStatus.data?.connected;

  const handleConnect = async () => {
    const { data, error } = await supabase.functions.invoke("google-drive-auth", { body: { action: "start" } });
    if (error || !data?.url) { toast.error("Falha ao iniciar OAuth"); return; }
    window.location.href = data.url;
  };
  const handleDisconnect = async () => {
    await supabase.functions.invoke("google-drive-auth", { body: { action: "disconnect" } });
    toast.info("Google desconectado");
    driveStatus.refetch();
  };

  // Gmail real
  const gmail = useQuery({
    queryKey: ["gmail-list"],
    enabled: connected,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("gmail-list");
      if (error) throw error;
      return data;
    },
  });

  // Drive real (reaproveita hook existente)
  const driveFiles = useDriveFiles({ filterKey: "todos", search: "", parentId: null });

  // Calendário real
  const events = useQuery({
    queryKey: ["gcal-events-ws"],
    enabled: connected,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("google-calendar-sync", { body: { op: "list" } });
      if (error) throw error;
      return data?.events ?? [];
    },
  });

  const meetMut = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("google-meet-create", { body: {} });
      if (error) throw error;
      return data;
    },
    onSuccess: (d: any) => {
      if (d?.meetLink) { navigator.clipboard.writeText(d.meetLink); toast.success("Link Meet copiado: " + d.meetLink); }
      else toast.error("Link Meet não retornado");
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (!connected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Google Workspace</h1>
          <p className="text-sm text-muted-foreground mt-1">Conecte sua conta Google para sincronizar Gmail, Drive, Agenda e Meet</p>
        </div>
        <Card className="max-w-lg mx-auto">
          <CardContent className="py-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto"><Link2 className="w-8 h-8 text-muted-foreground" /></div>
            <h2 className="text-lg font-semibold">Conectar Google Workspace</h2>
            <p className="text-sm text-muted-foreground">Vincule sua conta Google para acessar e-mails, arquivos, agenda e reuniões.</p>
            <Button onClick={handleConnect} size="lg"><ExternalLink className="w-4 h-4 mr-2" />Conectar com Google</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const filteredEmails = (gmail.data?.messages ?? []).filter((e: any) =>
    !searchEmail || (e.subject || "").toLowerCase().includes(searchEmail.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground">Google Workspace</h1>
          <p className="text-sm text-muted-foreground mt-1">Gmail, Drive, Agenda e Meet integrados</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="default" className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Conectado</Badge>
          <Button variant="outline" size="sm" onClick={handleDisconnect}>Desconectar</Button>
        </div>
      </div>

      <Tabs defaultValue="gmail">
        <TabsList>
          <TabsTrigger value="gmail"><Mail className="w-4 h-4 mr-1.5" />Gmail</TabsTrigger>
          <TabsTrigger value="drive"><FolderOpen className="w-4 h-4 mr-1.5" />Drive</TabsTrigger>
          <TabsTrigger value="agenda"><CalendarDays className="w-4 h-4 mr-1.5" />Agenda</TabsTrigger>
          <TabsTrigger value="meet"><Video className="w-4 h-4 mr-1.5" />Meet</TabsTrigger>
        </TabsList>

        <TabsContent value="gmail" className="space-y-4">
          <Input placeholder="Filtrar por assunto..." value={searchEmail} onChange={(e) => setSearchEmail(e.target.value)} />
          <Card>
            <CardContent className="p-0">
              {gmail.isLoading ? <div className="p-4"><Skeleton className="h-32 w-full" /></div>
                : gmail.data?.error === "missing_scope" ? (
                  <div className="p-6 flex items-center gap-2 text-amber-600"><AlertTriangle className="w-4 h-4" />
                    O escopo Gmail (gmail.readonly) não foi concedido. Reconecte sua conta e selecione o Gmail.
                  </div>
                ) : !filteredEmails.length ? (
                  <p className="p-6 text-sm text-muted-foreground text-center">Nenhuma mensagem encontrada.</p>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>De</TableHead><TableHead>Assunto</TableHead><TableHead className="text-right">Data</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {filteredEmails.map((email: any) => (
                        <TableRow key={email.id} className={!email.read ? "bg-primary/5 font-medium" : ""}>
                          <TableCell className="text-xs">{email.from}</TableCell>
                          <TableCell className="text-xs">{!email.read && <span className="inline-block w-2 h-2 rounded-full bg-primary mr-2" />}{email.subject}</TableCell>
                          <TableCell className="text-xs text-right whitespace-nowrap">{email.date}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="drive" className="space-y-4">
          <p className="text-sm text-muted-foreground">Arquivos recentes do seu Drive</p>
          <Card>
            <CardContent className="p-0">
              {driveFiles.isLoading ? <div className="p-4"><Skeleton className="h-32 w-full" /></div>
                : !driveFiles.data?.length ? <p className="p-6 text-sm text-muted-foreground text-center">Nenhum arquivo.</p> : (
                <Table>
                  <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Tipo</TableHead><TableHead>Modificado</TableHead><TableHead className="text-right">Tamanho</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {(driveFiles.data ?? []).slice(0, 20).map((f: any) => (
                      <TableRow key={f.id} className="cursor-pointer hover:bg-muted/50" onClick={() => f.webViewLink && window.open(f.webViewLink, "_blank")}>
                        <TableCell className="text-xs font-medium">{f.name}</TableCell>
                        <TableCell><Badge variant="outline" className="text-[10px]">{(f.mimeType || "").split("/").pop()}</Badge></TableCell>
                        <TableCell className="text-xs">{f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString("pt-BR") : "—"}</TableCell>
                        <TableCell className="text-xs text-right">{f.size ? `${(parseInt(f.size) / 1024).toFixed(1)} KB` : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="agenda" className="space-y-4">
          <p className="text-sm text-muted-foreground">Próximos eventos do Google Calendar</p>
          {events.isLoading ? <Skeleton className="h-24 w-full" /> : !events.data?.length ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhum evento futuro.</p>
          ) : (
            <div className="grid gap-3">
              {events.data.slice(0, 10).map((event: any) => (
                <Card key={event.id} className="hover:shadow-sm transition-shadow">
                  <CardContent className="py-4 flex items-center justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{event.summary || event.title}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{event.start?.dateTime ? new Date(event.start.dateTime).toLocaleString("pt-BR") : event.start?.date}</span>
                        {event.location && <span>{event.location}</span>}
                      </div>
                    </div>
                    {event.htmlLink && <Button size="sm" variant="ghost" onClick={() => window.open(event.htmlLink, "_blank")}><ExternalLink className="w-3.5 h-3.5" /></Button>}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="meet" className="space-y-4">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Video className="w-5 h-5 text-primary" />Google Meet</CardTitle>
              <CardDescription>Crie um link de reunião instantâneo via Calendar API</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button onClick={() => meetMut.mutate()} disabled={meetMut.isPending} className="w-full">
                {meetMut.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Video className="w-4 h-4 mr-2" />}
                Gerar Link de Reunião
              </Button>
              <p className="text-xs text-muted-foreground text-center">O link será copiado automaticamente</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
