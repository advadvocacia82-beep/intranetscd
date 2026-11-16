import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mic, Play, Loader2, Search, Save, MessageSquare, Globe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "sonner";
import { buscarVozPorNome, gerarAudioVoz, type VozConfig, type VozModo } from "@/lib/vozSueli";
import { useUserRole } from "@/hooks/useUserRole";

const MODOS: { v: VozModo; t: string; d: string }[] = [
  { v: "texto", t: "Somente texto", d: "Como funciona hoje" },
  { v: "audio", t: "Somente áudio", d: "Envia o áudio com a voz Sueli (se falhar, envia texto)" },
  { v: "ambos", t: "Áudio e texto", d: "Envia o áudio e também a mensagem escrita" },
];

export default function VozSueli() {
  const qc = useQueryClient();
  const { isAdmin } = useUserRole() as any;
  const { data, isLoading } = useQuery({
    queryKey: ["voice_reply_settings"],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("voice_reply_settings").select("*").eq("id", 1).maybeSingle();
      if (error) throw error;
      return data as VozConfig;
    },
  });
  const [cfg, setCfg] = useState<VozConfig | null>(null);
  const [texto, setTexto] = useState("Olá! Aqui é a Dra. Sueli, do escritório SCD Advocacia. Como posso ajudar você hoje?");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (data) setCfg(data); }, [data]);

  if (isLoading || !cfg) return <div className="p-8 text-muted-foreground">Carregando…</div>;
  const set = (p: Partial<VozConfig>) => setCfg({ ...cfg, ...p });

  const salvar = async () => {
    setBusy("save");
    const { data: u } = await supabase.auth.getUser();
    const { error } = await (supabase as any).from("voice_reply_settings")
      .update({ ...cfg, voice_id: cfg.voice_id?.trim() || null, updated_at: new Date().toISOString(), updated_by: u.user?.id }).eq("id", 1);
    setBusy(null);
    if (error) return toast.error("Não foi possível salvar. Somente administradores podem alterar.");
    toast.success("Configuração salva");
    qc.invalidateQueries({ queryKey: ["voice_reply_settings"] });
    qc.invalidateQueries({ queryKey: ["voice_reply_settings_portal"] });
  };
  const localizar = async () => {
    setBusy("find");
    try { const id = await buscarVozPorNome(cfg.voice_name || "Sueli"); set({ voice_id: id }); toast.success("Voz encontrada. Clique em Salvar."); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
  };
  const testar = async () => {
    setBusy("test");
    try {
      const u = await gerarAudioVoz({ action: "test", voiceId: cfg.voice_id, voiceName: cfg.voice_name, text: texto });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(u);
      new Audio(u).play().catch(() => {});
    } catch (e: any) { toast.error(e.message); } finally { setBusy(null); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Mic className="h-6 w-6" /></div>
        <div>
          <h1 className="text-2xl font-bold">Respostas por voz — Sueli</h1>
          <p className="text-sm text-muted-foreground">Áudios automáticos no WhatsApp Comercial e no Portal do Cliente.</p>
        </div>
      </div>

      <Card className="rounded-2xl">
        <CardContent className="flex items-center justify-between gap-4 p-5">
          <div>
            <p className="font-semibold">Ativar respostas em áudio</p>
            <p className="text-sm text-muted-foreground">Desligado, tudo continua sendo respondido só por texto.</p>
          </div>
          <Switch checked={cfg.enabled} onCheckedChange={(v) => set({ enabled: v })} disabled={!isAdmin} />
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader><CardTitle className="text-lg">Voz</CardTitle><CardDescription>Voz cadastrada na sua conta ElevenLabs.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
            <div className="space-y-1.5"><Label>Nome da voz</Label><Input value={cfg.voice_name} onChange={(e) => set({ voice_name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Código da voz</Label><Input value={cfg.voice_id ?? ""} placeholder="Clique em Localizar" onChange={(e) => set({ voice_id: e.target.value })} /></div>
            <Button variant="outline" onClick={localizar} disabled={!!busy || !isAdmin}>
              {busy === "find" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}Localizar
            </Button>
          </div>
          <div className="space-y-1.5">
            <Label>Frase de teste</Label>
            <Textarea rows={2} value={texto} maxLength={400} onChange={(e) => setTexto(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={testar} disabled={!!busy || !isAdmin}>
              {busy === "test" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}Testar voz
            </Button>
            {audioUrl && <audio controls src={audioUrl} className="h-10 max-w-full" />}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><MessageSquare className="h-5 w-5" />WhatsApp Comercial</CardTitle>
            <CardDescription>Como as automações respondem aos clientes.</CardDescription></CardHeader>
          <CardContent>
            <RadioGroup value={cfg.whatsapp_mode} onValueChange={(v) => set({ whatsapp_mode: v as VozModo })} className="space-y-2" disabled={!isAdmin}>
              {MODOS.map((m) => (
                <label key={m.v} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 hover:bg-accent/50">
                  <RadioGroupItem value={m.v} className="mt-0.5" />
                  <span><span className="block text-sm font-medium">{m.t}</span><span className="text-xs text-muted-foreground">{m.d}</span></span>
                </label>
              ))}
            </RadioGroup>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Globe className="h-5 w-5" />Portal do Cliente</CardTitle>
            <CardDescription>O texto continua aparecendo; o cliente toca “Ouvir” para escutar a voz Sueli.</CardDescription></CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <span className="text-sm">Mostrar botão “Ouvir” nas respostas</span>
            <Switch checked={cfg.portal_enabled} onCheckedChange={(v) => set({ portal_enabled: v })} disabled={!isAdmin} />
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button size="lg" onClick={salvar} disabled={!!busy || !isAdmin}>
          {busy === "save" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Salvar
        </Button>
      </div>
    </div>
  );
}
