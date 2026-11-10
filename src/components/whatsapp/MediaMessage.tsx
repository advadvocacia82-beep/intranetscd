import { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Play, Pause, Download, FileText, ZoomIn, X } from "lucide-react";
import { downloadWhatsAppImage } from "@/lib/whatsapp-image-download";
import { toast } from "sonner";

interface Props {
  type: string;
  url?: string | null;
  mime?: string | null;
  caption?: string | null;
  mine?: boolean;
}

/**
 * Render WhatsApp-style media: image (thumbnail + lightbox), audio (player),
 * video (HTML5), document (download). Falls back to plain text.
 */
export function MediaMessage({ type, url, mime, caption, mine }: Props) {
  const [lightbox, setLightbox] = useState(false);
  const [downloading, setDownloading] = useState(false);

  async function baixarImagem() {
    if (!url || downloading) return;
    setDownloading(true);
    try {
      await downloadWhatsAppImage(url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível baixar a imagem.");
    } finally {
      setDownloading(false);
    }
  }

  if (!url) {
    return caption ? (
      <div className="whitespace-pre-wrap break-words">{caption}</div>
    ) : null;
  }

  if (type === "image" || (mime || "").startsWith("image/")) {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightbox(true)}
          className="group relative block overflow-hidden rounded-md max-w-[260px]"
        >
          <img
            src={url}
            alt={caption || "imagem"}
            loading="lazy"
            className="w-full h-auto object-cover max-h-[280px] transition-transform group-hover:scale-[1.02]"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.opacity = "0.4";
            }}
          />
          <span className="absolute top-1 right-1 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <ZoomIn className="h-3.5 w-3.5" />
          </span>
        </button>
        {caption ? (
          <div className="mt-1 whitespace-pre-wrap break-words text-sm">
            {caption}
          </div>
        ) : null}
        <Dialog open={lightbox} onOpenChange={setLightbox}>
          <DialogContent className="max-w-[95vw] max-h-[95vh] w-auto p-2 flex flex-col items-center bg-black/95 border-0">
            <div className="flex items-center justify-end w-full gap-2 mb-1">
                <Button size="icon" variant="ghost" aria-label="Baixar imagem original" title="Baixar imagem original" disabled={downloading} onClick={baixarImagem} className="h-8 w-8 text-primary-foreground hover:bg-primary/10">
                  <Download className="h-4 w-4" />
                </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 text-white hover:bg-white/10"
                onClick={() => setLightbox(false)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <img
              src={url}
              alt={caption || "imagem"}
              className="max-w-[90vw] max-h-[85vh] object-contain"
            />
          </DialogContent>
        </Dialog>
      </>
    );
  }

  if (type === "audio" || type === "ptt" || (mime || "").startsWith("audio/")) {
    return <AudioPlayer url={url} mine={mine} />;
  }

  if (type === "video" || (mime || "").startsWith("video/")) {
    return (
      <>
        <video
          src={url}
          controls
          preload="metadata"
          className="max-w-[280px] max-h-[280px] rounded-md"
        />
        {caption ? (
          <div className="mt-1 whitespace-pre-wrap break-words text-sm">
            {caption}
          </div>
        ) : null}
      </>
    );
  }

  // Document / fallback — mostra o nome do arquivo, nunca a assinatura "*Fulano disse:*".
  const cleanCaption = (caption || "").replace(/^\s*\*[^*\n]+ disse:\*\s*/i, "").trim();
  let urlName = "";
  try {
    urlName = url ? decodeURIComponent(new URL(url).pathname.split("/").pop() || "") : "";
  } catch { /* ignore */ }
  const docName = cleanCaption || urlName || "documento";
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      download
      className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs hover:bg-black/5 ${
        mine ? "border-white/30 text-white" : "border-border"
      }`}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <span className="truncate max-w-[200px]" title={docName}>{docName}</span>
      <Download className="h-3.5 w-3.5 shrink-0 opacity-70" />
    </a>
  );
}

function AudioPlayer({ url, mine }: { url: string; mine?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onMeta = () => setDuration(a.duration || 0);
    const onTime = () => setCurrent(a.currentTime);
    const onEnd = () => setPlaying(false);
    a.addEventListener("loadedmetadata", onMeta);
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    return () => {
      a.removeEventListener("loadedmetadata", onMeta);
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("ended", onEnd);
    };
  }, []);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      a.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const fmt = (s: number) => {
    if (!isFinite(s) || s < 0) return "0:00";
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${m}:${r.toString().padStart(2, "0")}`;
  };

  const cycleSpeed = () => {
    const a = audioRef.current;
    if (!a) return;
    const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    a.playbackRate = next;
    setSpeed(next);
  };

  const progress = duration ? (current / duration) * 100 : 0;
  const fg = mine ? "text-white" : "text-foreground";
  const trackBg = mine ? "bg-white/30" : "bg-muted-foreground/30";
  const trackFg = mine ? "bg-white" : "bg-primary";

  return (
    <div className={`flex items-center gap-2 min-w-[200px] ${fg}`}>
      <audio ref={audioRef} src={url} preload="metadata" />
      <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={toggle}
        className={`h-8 w-8 rounded-full ${mine ? "hover:bg-white/10" : "hover:bg-black/5"}`}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <div className="flex-1 min-w-[120px]">
        <div
          role="slider"
          tabIndex={0}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className={`relative h-1 rounded-full cursor-pointer ${trackBg}`}
          onClick={(e) => {
            const a = audioRef.current;
            if (!a || !duration) return;
            const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
            const pct = (e.clientX - rect.left) / rect.width;
            a.currentTime = Math.max(0, Math.min(duration, pct * duration));
          }}
        >
          <div
            className={`absolute left-0 top-0 h-full rounded-full ${trackFg}`}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="text-[10px] mt-0.5 opacity-80">
          {fmt(current)} / {fmt(duration)}
        </div>
      </div>
      <button
        type="button"
        onClick={cycleSpeed}
        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${mine ? "bg-white/15 hover:bg-white/25" : "bg-muted hover:bg-muted/80"}`}
        title="Velocidade"
      >
        {speed}x
      </button>
      <a href={url} target="_blank" rel="noreferrer" download className="opacity-70 hover:opacity-100">
        <Download className="h-3.5 w-3.5" />
      </a>
    </div>
  );
}
