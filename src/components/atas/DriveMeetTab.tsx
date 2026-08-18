import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { useDriveStatus, startDriveAuth } from "@/hooks/useGoogleDrive";
import { transcreverArquivo, limparLegenda } from "@/lib/transcreverAudio";
import { formatDuration } from "@/lib/mediaAudio";
import { toast } from "sonner";
import { CloudDownload, Loader2, RefreshCw, Video, FileText, Link2 } from "lucide-react";

interface MeetFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  createdTime?: string;
  webViewLink?: string;
  videoMediaMetadata?: { durationMillis?: string };
}

async function proxy(op: string, params: Record<string, any> = {}) {
  const { data, error } = await supabase.functions.invoke("google-drive-proxy", { body: { op, params } });
  if (error) throw new Error(error.message || "Erro ao acessar o Google Drive");
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as any;
}

export default function DriveMeetTab({
  onTranscricao,
}: {
  onTranscricao: (info: { texto: string; fileId: string; fileName: string; duracaoSegundos: number | null }) => void;
}) {
  const { data: status, isLoading: loadingStatus } = useDriveStatus();
  const [processando, setProcessando] = useState<string | null>(null);
  const [fase, setFase] = useState("");
  const [progresso, setProgresso] = useState(0);

  const conectado = !!status?.connected;

  const { data, isLoading, refetch, isRefetching, error } = useQuery({
    queryKey: ["drive", "meet-recordings"],
    queryFn: () => proxy("meetRecordings") as Promise<{ folderFound: boolean; files: MeetFile[] }>,
    enabled: conectado,
    staleTime: 60_000,
  });

  const usar = async (f: MeetFile) => {
    setProcessando(f.id);
    setProgresso(0);
    try {
      setFase("Procurando transcrição no Drive...");
      const t = await proxy("meetTranscript", { fileId: f.id });
      const duracao = Number(f.videoMediaMetadata?.durationMillis || 0)
        ? Math.round(Number(f.videoMediaMetadata!.durationMillis) / 1000)
        : null;

      if (t.hasTranscript) {
        onTranscricao({
          texto: limparLegenda(String(t.text || "")),
          fileId: f.id,
          fileName: f.name,
          duracaoSegundos: duracao,
        });
        toast.success("Transcrição importada do Google Drive");
        return;
      }

      // Sem legenda: baixa a mídia e transcreve automaticamente
      setFase("Baixando a gravação...");
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/drive-media?fileId=${encodeURIComponent(f.id)}`,
        {
          headers: {
            Authorization: `Bearer ${session?.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
        },
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as any)?.error || `Falha ao baixar a gravação (${res.status})`);
      }
      const blob = await res.blob();
      const file = new File([blob], f.name, { type: f.mimeType || "video/mp4" });
      const texto = await transcreverArquivo(file, { onFase: setFase, onProgresso: setProgresso });
      onTranscricao({ texto, fileId: f.id, fileName: f.name, duracaoSegundos: duracao });
      toast.success("Gravação transcrita automaticamente");
    } catch (e: any) {
      console.error("[atas][drive] usar", e);
      toast.error(e?.message || "Falha ao importar do Google Drive");
    } finally {
      setProcessando(null);
      setFase("");
      setProgresso(0);
    }
  };

  if (loadingStatus) return <Skeleton className="h-24 rounded-2xl" />;

  if (!conectado) {
    return (
      <Card className="rounded-2xl">
        <CardContent className="p-8 text-center space-y-3">
          <CloudDownload className="h-9 w-9 mx-auto text-muted-foreground" />
          <p className="font-medium">Google Drive não conectado</p>
          <p className="text-sm text-muted-foreground">
            Conecte a conta do Google para listar as gravações da pasta “Meet Recordings”.
          </p>
          <Button onClick={() => startDriveAuth().catch((e) => toast.error(e.message))}>
            <Link2 className="h-4 w-4 mr-2" /> Conectar Google Drive
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Pasta <span className="font-medium">Meet Recordings</span> — mais recentes primeiro
        </p>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isRefetching}>
          {isRefetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </Button>
      </div>

      {processando && (
        <Card className="rounded-2xl border-primary/40">
          <CardContent className="p-4 space-y-2">
            <p className="text-sm font-medium flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> {fase || "Processando..."}
            </p>
            <Progress value={progresso} />
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
      ) : error ? (
        <p className="text-sm text-destructive">{(error as Error).message}</p>
      ) : !data?.folderFound ? (
        <Card className="rounded-2xl">
          <CardContent className="p-8 text-center space-y-2">
            <Video className="h-9 w-9 mx-auto text-muted-foreground" />
            <p className="font-medium">Pasta “Meet Recordings” não encontrada</p>
            <p className="text-sm text-muted-foreground">
              Ela é criada automaticamente pelo Google Meet na primeira gravação.
            </p>
          </CardContent>
        </Card>
      ) : (data.files ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma gravação na pasta.</p>
      ) : (
        <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
          {data.files.map((f) => {
            const dur = Number(f.videoMediaMetadata?.durationMillis || 0);
            const isTexto = /^text\//.test(f.mimeType) || f.mimeType === "application/vnd.google-apps.document";
            return (
              <div key={f.id} className="flex items-center gap-3 rounded-xl border p-3">
                {isTexto ? <FileText className="h-4 w-4 text-muted-foreground shrink-0" /> : <Video className="h-4 w-4 text-muted-foreground shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{f.name}</p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {f.modifiedTime || f.createdTime
                        ? new Date((f.modifiedTime || f.createdTime)!).toLocaleString("pt-BR")
                        : "sem data"}
                    </span>
                    {dur > 0 && <Badge variant="secondary">{formatDuration(Math.round(dur / 1000))}</Badge>}
                  </div>
                </div>
                <Button size="sm" disabled={!!processando} onClick={() => usar(f)}>
                  {processando === f.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Usar"}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
