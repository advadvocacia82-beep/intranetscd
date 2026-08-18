import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { transcreverArquivo } from "@/lib/transcreverAudio";
import { formatDuration } from "@/lib/mediaAudio";
import { toast } from "sonner";
import { Mic, Pause, Play, Square, Loader2, AlertTriangle } from "lucide-react";

export default function GravarReuniaoTab({
  onTranscricao,
}: {
  onTranscricao: (info: { texto: string; audioUrl: string | null; duracaoSegundos: number }) => void;
}) {
  const { user } = useAuth();
  const [estado, setEstado] = useState<"idle" | "gravando" | "pausado" | "processando">("idle");
  const [segundos, setSegundos] = useState(0);
  const [nivel, setNivel] = useState(0);
  const [fase, setFase] = useState("");
  const [progresso, setProgresso] = useState(0);

  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const limpar = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close().catch(() => {});
    rafRef.current = null;
    timerRef.current = null;
    streamRef.current = null;
    ctxRef.current = null;
    setNivel(0);
  };

  useEffect(() => () => limpar(), []);

  const iniciar = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const Ctx: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx = new Ctx();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let soma = 0;
        for (let i = 0; i < buf.length; i++) soma += Math.abs(buf[i] - 128);
        setNivel(Math.min(100, Math.round((soma / buf.length / 40) * 100)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => void finalizar();
      rec.start();
      recRef.current = rec;

      setSegundos(0);
      timerRef.current = window.setInterval(() => setSegundos((s) => s + 1), 1000);
      setEstado("gravando");
    } catch (e: any) {
      console.error("[atas][gravar] getUserMedia", e);
      toast.error("Não foi possível acessar o microfone. Permita o acesso no navegador.");
    }
  };

  const finalizar = async () => {
    const duracao = segundos;
    limpar();
    const blob = new Blob(chunksRef.current, { type: recRef.current?.mimeType || "audio/webm" });
    recRef.current = null;
    if (blob.size < 2048) {
      setEstado("idle");
      toast.error("Gravação vazia — tente novamente.");
      return;
    }

    setEstado("processando");
    setProgresso(0);
    let audioUrl: string | null = null;
    try {
      setFase("Salvando o áudio...");
      const path = `${user?.id}/${Date.now()}-reuniao.webm`;
      const up = await supabase.storage.from("gravacoes-reuniao").upload(path, blob, {
        contentType: blob.type || "audio/webm",
        upsert: false,
      });
      if (up.error) console.error("[atas][gravar] upload", up.error);
      else audioUrl = path;

      const file = new File([blob], "reuniao.webm", { type: blob.type || "audio/webm" });
      const texto = await transcreverArquivo(file, { onFase: setFase, onProgresso: setProgresso });
      onTranscricao({ texto, audioUrl, duracaoSegundos: duracao });
      toast.success("Transcrição concluída — revise antes de gerar a ata");
    } catch (e: any) {
      console.error("[atas][gravar] transcrever", e);
      toast.error(e?.message || "Falha ao transcrever a gravação");
    } finally {
      setEstado("idle");
      setFase("");
      setProgresso(0);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <p>
          É necessário permitir o uso do microfone quando o navegador pedir. Mantenha esta aba aberta durante
          toda a gravação.
        </p>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="p-8 flex flex-col items-center gap-5">
          <p className="text-4xl font-semibold tabular-nums">{formatDuration(segundos)}</p>

          <div className="w-full h-3 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-[width] duration-100"
              style={{ width: `${estado === "gravando" ? nivel : 0}%` }}
            />
          </div>

          {estado === "processando" ? (
            <div className="w-full space-y-2 text-center">
              <p className="text-sm font-medium flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> {fase || "Processando..."}
              </p>
              <Progress value={progresso} />
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {estado === "idle" && (
                <Button size="lg" onClick={iniciar}>
                  <Mic className="h-5 w-5 mr-2" /> Gravar
                </Button>
              )}
              {estado === "gravando" && (
                <>
                  <Button size="lg" variant="outline" onClick={() => { recRef.current?.pause(); if (timerRef.current) window.clearInterval(timerRef.current); setEstado("pausado"); }}>
                    <Pause className="h-5 w-5 mr-2" /> Pausar
                  </Button>
                  <Button size="lg" variant="destructive" onClick={() => recRef.current?.stop()}>
                    <Square className="h-5 w-5 mr-2" /> Parar
                  </Button>
                </>
              )}
              {estado === "pausado" && (
                <>
                  <Button size="lg" onClick={() => { recRef.current?.resume(); timerRef.current = window.setInterval(() => setSegundos((s) => s + 1), 1000); setEstado("gravando"); }}>
                    <Play className="h-5 w-5 mr-2" /> Continuar
                  </Button>
                  <Button size="lg" variant="destructive" onClick={() => recRef.current?.stop()}>
                    <Square className="h-5 w-5 mr-2" /> Parar
                  </Button>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
