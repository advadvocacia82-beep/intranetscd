import { useState } from "react";
import { Mail, FolderOpen, CalendarDays, Video, Link2, ExternalLink, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "sonner";

// Mock data for demonstration
const mockEmails = [
  { id: "1", from: "cliente@empresa.com", subject: "Re: Processo nº 1234 - Documentação", date: "13/02/2026 09:30", read: true },
  { id: "2", from: "tribunal@pje.jus.br", subject: "Intimação Eletrônica - Prazo 15 dias", date: "12/02/2026 16:45", read: false },
  { id: "3", from: "parceiro@advocacia.com", subject: "Proposta de acordo - Caso XYZ", date: "12/02/2026 14:00", read: true },
];

const mockDriveFiles = [
  { id: "1", name: "Contrato_ScD_2026.pdf", type: "PDF", modified: "13/02/2026", size: "2.4 MB" },
  { id: "2", name: "Petição_Inicial_Caso_456.docx", type: "DOCX", modified: "12/02/2026", size: "890 KB" },
  { id: "3", name: "Planilha_Honorários_Q1.xlsx", type: "XLSX", modified: "11/02/2026", size: "1.1 MB" },
];

const mockEvents = [
  { id: "1", title: "Reunião com Cliente - Processo 789", date: "14/02/2026", time: "10:00 - 11:00", location: "Sala 3" },
  { id: "2", title: "Audiência - 2ª Vara Cível", date: "15/02/2026", time: "14:00 - 15:30", location: "Fórum Central" },
  { id: "3", title: "Revisão de Contrato - Equipe", date: "16/02/2026", time: "09:00 - 10:00", location: "Google Meet" },
];

export default function GoogleWorkspace() {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [searchEmail, setSearchEmail] = useState("");

  const handleConnect = async () => {
    setConnecting(true);
    // Simula autenticação OAuth
    await new Promise((r) => setTimeout(r, 2000));
    setConnected(true);
    setConnecting(false);
    toast.success("Google Workspace conectado com sucesso!");
  };

  const handleDisconnect = () => {
    setConnected(false);
    toast.info("Google Workspace desconectado");
  };

  const generateMeetLink = () => {
    const mockLink = "https://meet.google.com/abc-defg-hij";
    navigator.clipboard.writeText(mockLink);
    toast.success("Link do Meet copiado para a área de transferência!");
  };

  if (!connected) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Google Workspace
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Conecte sua conta Google para sincronizar Gmail, Drive, Agenda e Meet</p>
        </div>

        <Card className="max-w-lg mx-auto">
          <CardContent className="py-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
              <Link2 className="w-8 h-8 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold">Conectar Google Workspace</h2>
            <p className="text-sm text-muted-foreground">Vincule sua conta Google para acessar e-mails, arquivos, agenda e reuniões diretamente na intranet.</p>
            <Button onClick={handleConnect} disabled={connecting} size="lg">
              {connecting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ExternalLink className="w-4 h-4 mr-2" />}
              {connecting ? "Conectando..." : "Conectar com Google"}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            Google Workspace
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gmail, Drive, Agenda e Meet integrados</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="default" className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />Conectado</Badge>
          <Button variant="outline" size="sm" onClick={handleDisconnect}>Desconectar</Button>
        </div>
      </div>

      <Tabs defaultValue="gmail">
        <TabsList>
          <TabsTrigger value="gmail" className="flex items-center gap-1.5"><Mail className="w-4 h-4" />Gmail</TabsTrigger>
          <TabsTrigger value="drive" className="flex items-center gap-1.5"><FolderOpen className="w-4 h-4" />Drive</TabsTrigger>
          <TabsTrigger value="agenda" className="flex items-center gap-1.5"><CalendarDays className="w-4 h-4" />Agenda</TabsTrigger>
          <TabsTrigger value="meet" className="flex items-center gap-1.5"><Video className="w-4 h-4" />Meet</TabsTrigger>
        </TabsList>

        {/* Gmail */}
        <TabsContent value="gmail" className="space-y-4">
          <div className="flex gap-3">
            <Input placeholder="Buscar e-mails por caso ou assunto..." value={searchEmail} onChange={(e) => setSearchEmail(e.target.value)} className="flex-1" />
            <Button variant="outline">Enviar E-mail</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>De</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead className="text-right">Data</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockEmails.filter(e => !searchEmail || e.subject.toLowerCase().includes(searchEmail.toLowerCase())).map((email) => (
                    <TableRow key={email.id} className={!email.read ? "bg-primary/5 font-medium" : ""}>
                      <TableCell className="text-xs">{email.from}</TableCell>
                      <TableCell className="text-xs">
                        {!email.read && <span className="inline-block w-2 h-2 rounded-full bg-primary mr-2" />}
                        {email.subject}
                      </TableCell>
                      <TableCell className="text-xs text-right whitespace-nowrap">{email.date}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Drive */}
        <TabsContent value="drive" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">Arquivos recentes e compartilhados</p>
            <Button variant="outline" size="sm"><ExternalLink className="w-3.5 h-3.5 mr-1.5" />Abrir no Drive</Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Modificado</TableHead>
                    <TableHead className="text-right">Tamanho</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockDriveFiles.map((file) => (
                    <TableRow key={file.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell className="text-xs font-medium">{file.name}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{file.type}</Badge></TableCell>
                      <TableCell className="text-xs">{file.modified}</TableCell>
                      <TableCell className="text-xs text-right">{file.size}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Agenda */}
        <TabsContent value="agenda" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">Próximos eventos</p>
            <Button variant="outline" size="sm">Criar Evento</Button>
          </div>
          <div className="grid gap-3">
            {mockEvents.map((event) => (
              <Card key={event.id} className="hover:shadow-sm transition-shadow">
                <CardContent className="py-4 flex items-center justify-between">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">{event.title}</p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{event.date}</span>
                      <span>{event.time}</span>
                      <span>{event.location}</span>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost"><ExternalLink className="w-3.5 h-3.5" /></Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Meet */}
        <TabsContent value="meet" className="space-y-4">
          <Card className="max-w-md">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Video className="w-5 h-5 text-primary" />Google Meet</CardTitle>
              <CardDescription>Crie links de reunião instantâneos</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Button onClick={generateMeetLink} className="w-full"><Video className="w-4 h-4 mr-2" />Gerar Link de Reunião</Button>
              <p className="text-xs text-muted-foreground text-center">O link será copiado automaticamente para a área de transferência</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
