import { useState, useCallback } from "react";
import {
  Mic,
  Copy,
  CheckCheck,
  Loader2,
  Download,
  Upload,
  FileAudio,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export default function IATranscricao() {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [transcript, setTranscript] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) setAudioFile(file);
  }, []);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) setAudioFile(file);
    },
    []
  );

  const handleTranscribe = async () => {
    if (!audioFile) {
      toast.error("Selecione um arquivo de áudio ou vídeo.");
      return;
    }

    setIsLoading(true);
    setTranscript("");

    try {
      const formData = new FormData();
      formData.append("audio", audioFile);
      formData.append("language_code", "por");

      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/elevenlabs-transcribe`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: formData,
        }
      );

      if (resp.status === 429) {
        throw new Error(
          "Limite de requisições excedido. Tente novamente em alguns minutos."
        );
      }
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || "Erro ao transcrever");
      }

      const data = await resp.json();

      // Format transcript with speaker diarization if available
      let formattedTranscript = "";

      if (data.words && data.words.length > 0) {
        let currentSpeaker = "";
        let currentText = "";

        for (const word of data.words) {
          const speaker = word.speaker || "Falante";
          if (speaker !== currentSpeaker) {
            if (currentText) {
              formattedTranscript += `**${currentSpeaker}:** ${currentText.trim()}\n\n`;
            }
            currentSpeaker = speaker;
            currentText = "";
          }
          currentText += word.text + " ";
        }
        if (currentText) {
          formattedTranscript += `**${currentSpeaker}:** ${currentText.trim()}\n\n`;
        }
      } else {
        formattedTranscript =
          data.text || "Nenhuma transcrição disponível.";
      }

      // Add audio events if present
      if (data.audio_events && data.audio_events.length > 0) {
        formattedTranscript += "\n---\n\n### 🎵 Eventos de Áudio Detectados\n\n";
        for (const event of data.audio_events) {
          const startMin = Math.floor(event.start / 60);
          const startSec = Math.floor(event.start % 60);
          formattedTranscript += `- **${event.type}** em ${startMin}:${startSec.toString().padStart(2, "0")}\n`;
        }
      }

      setTranscript(formattedTranscript);
      toast.success("Transcrição concluída!");
    } catch (err: any) {
      toast.error(err.message || "Erro ao transcrever");
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = async () => {
    await navigator.clipboard.writeText(transcript);
    setCopied(true);
    toast.success("Transcrição copiada!");
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadTxt = () => {
    const blob = new Blob([transcript], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transcricao-${audioFile?.name || "audio"}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Mic className="w-7 h-7 text-primary" />
          Transcrição de Áudio e Vídeo
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Conversão automática de audiências, reuniões e gravações em texto com
          identificação de falantes
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Arquivo de Mídia</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Upload de Áudio/Vídeo
            </label>
            {audioFile ? (
              <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/50">
                <FileAudio className="w-5 h-5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-sm truncate block">
                    {audioFile.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {(audioFile.size / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setAudioFile(null)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleFileDrop}
                className={cn(
                  "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
                  isDragging
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50 hover:bg-muted/30"
                )}
                onClick={() =>
                  document.getElementById("audio-upload-input")?.click()
                }
              >
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">
                  Arraste um arquivo ou clique para selecionar
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  Formatos aceitos: MP3, WAV, MP4, M4A, OGG, WebM
                </p>
                <input
                  id="audio-upload-input"
                  type="file"
                  accept=".mp3,.wav,.mp4,.m4a,.ogg,.webm"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>
            )}
          </div>

          <Button
            onClick={handleTranscribe}
            disabled={isLoading || !audioFile}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Transcrevendo...
              </>
            ) : (
              <>
                <Mic className="w-4 h-4 mr-2" />
                Transcrever
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {isLoading && (
        <Card>
          <CardContent className="py-12 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Processando áudio com IA... Isso pode levar alguns minutos
              dependendo do tamanho do arquivo.
            </p>
          </CardContent>
        </Card>
      )}

      {transcript && !isLoading && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-lg">Transcrição Gerada</CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={copyToClipboard}>
                {copied ? (
                  <CheckCheck className="w-4 h-4 mr-1" />
                ) : (
                  <Copy className="w-4 h-4 mr-1" />
                )}
                {copied ? "Copiado" : "Copiar"}
              </Button>
              <Button variant="outline" size="sm" onClick={downloadTxt}>
                <Download className="w-4 h-4 mr-1" />
                Baixar TXT
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none bg-muted/30 rounded-lg p-4 border">
              <MarkdownRenderer content={transcript} />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
