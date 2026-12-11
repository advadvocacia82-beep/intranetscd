import { useState, useMemo, useRef } from "react";
import { Cake, Loader2, Phone, Mail, Calendar, User, Send, Check, AlertCircle, History, Settings, Play, PhoneOff, Zap, CalendarDays, Upload, Trash2, Video, FileText, Star, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
// Migrado para hook local persistido (advbox_clients). Mantém shape { data: [...] }.
import { useAdvboxBirthdaysLocal as useAdvboxBirthdays } from "@/hooks/useAdvboxBirthdaysLocal";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";
import BirthdayHistoryPanel from "@/components/advbox/BirthdayHistoryPanel";
import BirthdayDiagnosticsPanel from "@/components/advbox/BirthdayDiagnosticsPanel";
import { BirthdayAutomationPanel } from "@/components/advbox/BirthdayAutomationPanel";
import { Activity } from "lucide-react";
import { maskPhone, unmask } from "@/lib/masks";
import { addDays } from "date-fns";
import { ConectarWhatsAppEscritorio } from "@/components/whatsapp/WhatsAppWorkspace";
import { BIRTHDAY_SECTOR } from "../../../supabase/functions/_shared/birthday-routing";

const meses = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const FALLBACK_MESSAGE = `Prezado(a) {{NOME_DO_CLIENTE}},

Hoje é um dia especial! 🎉

O escritório SCD Advocacia & Consultoria Jurídica – Dra. Sueli Pereira Dias deseja a você um feliz aniversário, com muita saúde, paz e conquistas.

Conte sempre conosco!

Atenciosamente,

SCD – Sueli Advocacia Individual`;

const TEST_MESSAGE = `Teste de envio ✅

Se você recebeu esta mensagem, a integração de aniversariantes está funcionando corretamente.

SCD – Sueli Advocacia Individual`;

const exportColumns: ExportColumn[] = [
  { key: "name", label: "Nome" },
  { key: "identification", label: "CPF/CNPJ" },
  { key: "birthdate", label: "Data Nascimento" },
  { key: "email", label: "E-mail" },
  { key: "cellphone", label: "Telefone", format: (v, r) => v || r.phone || "—" },
];

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 11 || digits.length === 10) return `55${digits}`;
  return digits;
}

function parseBirthdate(birthdate: string): { day: number; month: number } {
  if (birthdate.includes("/")) {
    const parts = birthdate.split("/");
    return { day: parseInt(parts[0]), month: parseInt(parts[1]) - 1 };
  }
  // "AAAA-MM-DD[...]": lê os números direto (new Date() leria como UTC e daria o dia anterior).
  const iso = String(birthdate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return { day: Number(iso[3]), month: Number(iso[2]) - 1 };
  const d = new Date(birthdate);
  return { day: d.getDate(), month: d.getMonth() };
}

function isBirthdayToday(birthdate: string): boolean {
  const now = new Date();
  const { day, month } = parseBirthdate(birthdate);
  return month === now.getMonth() && day === now.getDate();
}

// ─── Templates Hook ───
function useTemplates() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ["birthday-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("birthday_message_templates" as any)
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  const defaultTemplate = useMemo(() => {
    return query.data?.find((t: any) => t.is_default) || null;
  }, [query.data]);

  const createTemplate = useMutation({
    mutationFn: async (template: { name: string; message: string; video_url?: string | null; is_default?: boolean }) => {
      // If setting as default, unset others first
      if (template.is_default) {
        await supabase.from("birthday_message_templates" as any).update({ is_default: false } as any).eq("is_default", true);
      }
      const { error } = await supabase.from("birthday_message_templates" as any).insert({
        ...template,
        created_by: user?.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["birthday-templates"] });
      toast.success("Modelo salvo com sucesso!");
    },
    onError: () => toast.error("Erro ao salvar modelo."),
  });

  const updateTemplate = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; name?: string; message?: string; video_url?: string | null; is_default?: boolean }) => {
      if (updates.is_default) {
        await supabase.from("birthday_message_templates" as any).update({ is_default: false } as any).eq("is_default", true);
      }
      const { error } = await supabase.from("birthday_message_templates" as any).update(updates as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["birthday-templates"] });
      toast.success("Modelo atualizado!");
    },
    onError: () => toast.error("Erro ao atualizar modelo."),
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("birthday_message_templates" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["birthday-templates"] });
      toast.success("Modelo excluído!");
    },
    onError: () => toast.error("Erro ao excluir modelo."),
  });

  return { templates: query.data || [], defaultTemplate, isLoading: query.isLoading, createTemplate, updateTemplate, deleteTemplate };
}

// ─── Office Phone Settings Hook ───
function useOfficePhone() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["system-settings", "office_alert_phone"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "office_alert_phone")
        .maybeSingle();
      if (error) throw error;
      return data?.value || "";
    },
  });

  const mutation = useMutation({
    mutationFn: async (phone: string) => {
      const { error } = await supabase
        .from("system_settings")
        .update({ value: phone, updated_at: new Date().toISOString() })
        .eq("key", "office_alert_phone");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["system-settings"] });
      toast.success("Número do escritório salvo!");
    },
    onError: () => toast.error("Erro ao salvar número."),
  });

  return { phone: query.data || "", isLoading: query.isLoading, save: mutation.mutate, isSaving: mutation.isPending };
}

// ─── Office Phone Config Dialog ───
function OfficePhoneDialog() {
  const { phone, save, isSaving } = useOfficePhone();
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);

  const handleOpen = (o: boolean) => {
    setOpen(o);
    if (o) setValue(phone ? maskPhone(phone) : "");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Settings className="w-4 h-4" />
          Alertas
          {phone && <Badge variant="default" className="ml-1 text-[10px] bg-green-600">Ativo</Badge>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Número do Escritório para Alertas</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Este número receberá alertas automáticos via WhatsApp quando houver falhas no envio de mensagens de aniversário.
        </p>
        <div className="space-y-2">
          <Label>WhatsApp do Escritório</Label>
          <Input
            placeholder="(99) 99999-9999"
            value={value}
            onChange={(e) => setValue(maskPhone(e.target.value))}
            maxLength={15}
          />
        </div>
        <Button onClick={() => { save(unmask(value)); setOpen(false); }} disabled={isSaving} className="w-full">
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
          Salvar
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ─── Test Send Dialog ───
function TestSendDialog({ defaultTemplate, configuredVideoUrl }: { defaultTemplate: any | null; configuredVideoUrl: string | null }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState(TEST_MESSAGE);
  const [includeVideo, setIncludeVideo] = useState(true);
  const [videoSource, setVideoSource] = useState<"template" | "custom">("template");
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);
  const [uploadingTestVideo, setUploadingTestVideo] = useState(false);
  const [sending, setSending] = useState(false);
  const testVideoRef = useRef<HTMLInputElement>(null);

  const templateVideoUrl = configuredVideoUrl ?? defaultTemplate?.video_url ?? null;
  const effectiveVideoUrl = videoSource === "custom" ? customVideoUrl : templateVideoUrl;

  const handleTestVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["mp4", "mov"].includes(ext || "")) {
      toast.error("Use .mp4 ou .mov");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Limite: 20MB");
      return;
    }
    setUploadingTestVideo(true);
    try {
      const fileName = `test-video-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("birthday-videos").upload(fileName, file, {
        upsert: true,
        contentType: file.type === "video/quicktime" ? "video/mp4" : file.type,
      });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from("birthday-videos").getPublicUrl(fileName);
      setCustomVideoUrl(urlData.publicUrl);
      setVideoSource("custom");
      toast.success("Vídeo de teste carregado!");
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setUploadingTestVideo(false);
      if (testVideoRef.current) testVideoRef.current.value = "";
    }
  };

  const handleSend = async () => {
    const digits = unmask(phone);
    if (digits.length < 10) {
      toast.error("Digite um número válido com DDD.");
      return;
    }
    setSending(true);
    try {
      const formattedPhone = formatPhone(digits);
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const useVideo = includeVideo && effectiveVideoUrl;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: formattedPhone,
          content: message,
          sector: BIRTHDAY_SECTOR,
          messageType: useVideo ? "video" : "text",
          ...(useVideo ? { fileUrl: effectiveVideoUrl } : {}),
        }),
      });

      const result = await res.json();
      if (res.ok) {
        const sentType = useVideo ? "mensagem + vídeo" : "mensagem de texto";
        toast.success(`Teste enviado com sucesso (${sentType})! ✅`);
        setOpen(false);
      } else {
        const errorDetail = result.error || JSON.stringify(result);
        toast.error(`Falha no envio: ${errorDetail}`);
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Zap className="w-4 h-4" />
          Testar Envio
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Testar Envio de Mensagem</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Envie uma mensagem de teste para qualquer número para verificar se a integração está funcionando.
        </p>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Número WhatsApp</Label>
            <Input
              placeholder="(99) 99999-9999"
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              maxLength={15}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Mensagem</Label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} />
          </div>
          <div className="space-y-2 p-3 rounded-lg border bg-muted/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Video className="w-4 h-4 text-primary" />
                <span className="text-sm">Incluir vídeo no teste</span>
              </div>
              <Switch checked={includeVideo} onCheckedChange={setIncludeVideo} />
            </div>
            {includeVideo && (
              <div className="space-y-2 pt-2 border-t">
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant={videoSource === "template" ? "default" : "outline"}
                    onClick={() => setVideoSource("template")}
                    disabled={!templateVideoUrl}
                    className="flex-1 text-xs"
                  >
                    Vídeo salvo
                  </Button>
                  <Button
                    size="sm"
                    variant={videoSource === "custom" ? "default" : "outline"}
                    onClick={() => testVideoRef.current?.click()}
                    disabled={uploadingTestVideo}
                    className="flex-1 text-xs gap-1"
                  >
                    {uploadingTestVideo ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    Enviar vídeo
                  </Button>
                </div>
                {!templateVideoUrl && videoSource === "template" && (
                  <p className="text-xs text-orange-600">Nenhum vídeo salvo. Envie um vídeo para teste.</p>
                )}
                {videoSource === "custom" && customVideoUrl && (
                  <p className="text-xs text-green-600">✓ Vídeo de teste carregado</p>
                )}
              </div>
            )}
          </div>
          <input ref={testVideoRef} type="file" accept=".mp4,.mov,video/mp4,video/quicktime" className="hidden" onChange={handleTestVideoUpload} />
        </div>
        <Button onClick={handleSend} disabled={sending || (includeVideo && !effectiveVideoUrl)} className="w-full">
          {sending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
          Enviar Teste
        </Button>
      </DialogContent>
    </Dialog>
  );
}

// ─── Video Upload Section ───
function VideoUploadSection({ currentVideoUrl, onVideoChange }: { currentVideoUrl: string | null; onVideoChange: (url: string | null) => Promise<void> }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingVideoUrl, setPendingVideoUrl] = useState<string | null>(null);

  const displayUrl = pendingVideoUrl ?? currentVideoUrl;
  const hasUnsavedVideo = pendingVideoUrl !== null && pendingVideoUrl !== currentVideoUrl;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["mp4", "mov"].includes(ext || "") && !["video/mp4", "video/quicktime"].includes(file.type)) {
      toast.error("Formato não suportado. Use .mp4 ou .mov");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("Arquivo muito grande. Limite: 20MB");
      return;
    }

    // Validate video duration (max 1 minute) with timeout fallback
    const durationOk = await new Promise<boolean>((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      const timeout = setTimeout(() => {
        URL.revokeObjectURL(video.src);
        resolve(true); // allow if metadata can't be read (e.g. .mov in some browsers)
      }, 5000);
      video.onloadedmetadata = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(video.src);
        if (video.duration > 60) {
          toast.error("O vídeo deve ter no máximo 1 minuto de duração.");
          resolve(false);
        } else {
          resolve(true);
        }
      };
      video.onerror = () => {
        clearTimeout(timeout);
        URL.revokeObjectURL(video.src);
        resolve(true);
      };
      video.src = URL.createObjectURL(file);
    });
    if (!durationOk) return;

    setUploading(true);
    try {
      const fileName = `birthday-video-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("birthday-videos").upload(fileName, file, {
        upsert: true,
        contentType: file.type === "video/quicktime" ? "video/mp4" : file.type,
      });
      if (error) throw error;

      const { data: urlData } = supabase.storage.from("birthday-videos").getPublicUrl(fileName);
      setPendingVideoUrl(urlData.publicUrl);
      toast.success("Vídeo enviado! Clique em 'Salvar Vídeo' para confirmar.");
    } catch (err: any) {
      toast.error(`Erro no upload: ${err.message}`);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSave = async () => {
    const urlToSave = pendingVideoUrl ?? currentVideoUrl;
    if (!urlToSave) return;
    setSaving(true);
    try {
      await onVideoChange(urlToSave);
      setPendingVideoUrl(null);
      toast.success("Vídeo salvo como padrão dos aniversários!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao salvar vídeo.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    const urlToRemove = pendingVideoUrl || currentVideoUrl;
    if (!urlToRemove) return;
    setSaving(true);
    try {
      const parts = urlToRemove.split("/birthday-videos/");
      if (parts[1]) {
        await supabase.storage.from("birthday-videos").remove([decodeURIComponent(parts[1])]);
      }
      await onVideoChange(null);
      setPendingVideoUrl(null);
      toast.success("Vídeo removido!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao remover vídeo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <Video className="w-4 h-4 text-primary" /> Vídeo de Aniversário
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {displayUrl ? (
          <div className="space-y-3">
            <video src={displayUrl} controls className="w-full max-h-[240px] rounded-lg border bg-black" />
            {hasUnsavedVideo && (
              <Badge variant="outline" className="text-orange-600 border-orange-400">Vídeo não salvo — clique em Salvar Vídeo</Badge>
            )}
            <div className="flex gap-2">
              <Button variant="default" size="sm" onClick={handleSave} disabled={saving} className="flex-1 gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Salvar Vídeo
              </Button>
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading || saving} className="flex-1">
                <Upload className="w-4 h-4 mr-1" /> Substituir
              </Button>
              <Button variant="destructive" size="sm" onClick={handleRemove} disabled={saving} className="flex-1">
                {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Trash2 className="w-4 h-4 mr-1" />} Remover
              </Button>
            </div>
          </div>
        ) : (
          <div
            className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? (
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-muted-foreground" />
            ) : (
              <>
                <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
                <p className="text-sm text-muted-foreground">Clique para enviar um vídeo</p>
                <p className="text-xs text-muted-foreground mt-1">.mp4 ou .mov • até 1 min • até 20MB</p>
              </>
            )}
          </div>
        )}
        <input ref={fileRef} type="file" accept=".mp4,.mov,video/mp4,video/quicktime" className="hidden" onChange={handleUpload} />
      </CardContent>
    </Card>
  );
}

// ─── Template Editor Section ───
function TemplateEditorSection({ templates, defaultTemplate, onCreate, onUpdate, onDelete, videoUrl }: {
  templates: any[];
  defaultTemplate: any | null;
  onCreate: (t: { name: string; message: string; video_url?: string | null; is_default?: boolean }) => void;
  onUpdate: (t: { id: string; name?: string; message?: string; video_url?: string | null; is_default?: boolean }) => void;
  onDelete: (id: string) => void;
  videoUrl: string | null;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const startCreate = () => {
    setIsCreating(true);
    setEditingId(null);
    setName("");
    setMessage(FALLBACK_MESSAGE);
  };

  const startEdit = (t: any) => {
    setIsCreating(false);
    setEditingId(t.id);
    setName(t.name);
    setMessage(t.message);
  };

  const handleSave = () => {
    if (!name.trim() || !message.trim()) {
      toast.error("Preencha nome e mensagem.");
      return;
    }
    if (isCreating) {
      onCreate({ name, message, video_url: videoUrl, is_default: templates.length === 0 });
    } else if (editingId) {
      onUpdate({ id: editingId, name, message, video_url: videoUrl });
    }
    setIsCreating(false);
    setEditingId(null);
    setName("");
    setMessage("");
  };

  const cancel = () => {
    setIsCreating(false);
    setEditingId(null);
    setName("");
    setMessage("");
  };

  const previewMessage = message
    .replace(/\{\{NOME_DO_CLIENTE\}\}/g, "João Silva")
    .replace(/\{\{primeiro_nome\}\}/g, "João")
    .replace(/\{\{data_aniversario\}\}/g, new Date().toLocaleDateString("pt-BR"))
    .replace(/\{\{DATA\}\}/g, new Date().toLocaleDateString("pt-BR"));

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm flex items-center gap-2">
            <FileText className="w-4 h-4 text-primary" /> Modelos de Mensagem
          </CardTitle>
          {!isCreating && !editingId && (
            <Button size="sm" variant="outline" onClick={startCreate} className="gap-1.5">
              <Plus className="w-3 h-3" /> Novo Modelo
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {(isCreating || editingId) && (
          <div className="space-y-3 p-4 border rounded-lg bg-muted/20">
            <div className="space-y-1.5">
              <Label>Nome do Modelo</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Padrão, Formal, Descontraído..." />
            </div>
            <div className="space-y-1.5">
              <Label>Mensagem</Label>
              <p className="text-xs text-muted-foreground">
                Variáveis: <code className="bg-muted px-1 rounded">{"{{NOME_DO_CLIENTE}}"}</code> <code className="bg-muted px-1 rounded">{"{{primeiro_nome}}"}</code> <code className="bg-muted px-1 rounded">{"{{data_aniversario}}"}</code> <code className="bg-muted px-1 rounded">{"{{DATA}}"}</code>
              </p>
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={6} />
            </div>
            {message && (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Preview</Label>
                <div className="p-3 rounded-lg border bg-background text-sm whitespace-pre-wrap">{previewMessage}</div>
              </div>
            )}
            <div className="flex gap-2">
              <Button size="sm" onClick={handleSave} className="gap-1.5">
                <Check className="w-3 h-3" /> Salvar
              </Button>
              <Button size="sm" variant="outline" onClick={cancel}>Cancelar</Button>
            </div>
          </div>
        )}

        {templates.length === 0 && !isCreating ? (
          <p className="text-sm text-muted-foreground text-center py-4">Nenhum modelo criado. A mensagem padrão do sistema será utilizada.</p>
        ) : (
          <div className="space-y-2">
            {templates.map((t: any) => (
              <div key={t.id} className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${t.is_default ? "border-primary/30 bg-primary/5" : "hover:bg-muted/50"}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium truncate">{t.name}</p>
                    {t.is_default && (
                      <Badge variant="default" className="text-[10px]"><Star className="w-3 h-3 mr-0.5" /> Padrão</Badge>
                    )}
                    {t.video_url && (
                      <Badge variant="secondary" className="text-[10px]"><Video className="w-3 h-3 mr-0.5" /> Vídeo</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.message}</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!t.is_default && (
                    <Button size="sm" variant="ghost" onClick={() => onUpdate({ id: t.id, is_default: true })} title="Definir como padrão">
                      <Star className="w-3 h-3" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => startEdit(t)} title="Editar">
                    <FileText className="w-3 h-3" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => onDelete(t.id)} title="Excluir" className="text-destructive hover:text-destructive">
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Main Component ───
export default function AdvboxAniversariantes() {
  const currentMonth = new Date().getMonth();
  const [filterType, setFilterType] = useState<"month" | "week" | "day" | "next7" | "next30">("month");
  const [selectedMonth, setSelectedMonth] = useState(String(currentMonth));
  const [sendingIds, setSendingIds] = useState<Set<number>>(new Set());
  const [executingAuto, setExecutingAuto] = useState(false);

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useAdvboxBirthdays();
  const allBirthdays: any[] = (data as any)?.data || (Array.isArray(data) ? (data as any) : []);
  const { templates, defaultTemplate, createTemplate, updateTemplate, deleteTemplate } = useTemplates();

  // Track video URL for the config tab (use default template's video or local state)
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const activeVideoUrl = localVideoUrl ?? defaultTemplate?.video_url ?? null;

  // Dia de hoje em Fortaleza (o ISO em UTC virava o dia seguinte depois das 21h e os status "enviado hoje" sumiam).
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Fortaleza" });
  const todayBr = today.split("-").reverse().join("/");

  const { data: sentLogs } = useQuery({
    queryKey: ["birthday-logs", today],
    queryFn: async () => {
      const { data } = await supabase
        .from("birthday_greetings_log")
        .select("client_id, status, created_at")
        .eq("sent_date", today)
        .order("created_at", { ascending: false });
      return data || [];
    },
  });

  const sentClientIds = useMemo(() => {
    const map = new Map<number, string>();
    if (sentLogs && sentLogs.length > 0) {
      // Logs are ordered by created_at DESC, so first occurrence per client_id is the most recent
      for (const log of sentLogs) {
        if (!log.client_id) continue;
        // Only set if not already set (first = most recent due to DESC order)
        if (!map.has(log.client_id)) {
          map.set(log.client_id, log.status);
        }
      }
    }
    return map;
  }, [sentLogs]);

  const getDeliveryStatus = (responseOk: boolean, result: any) => {
    const hasDirectMessageId = Boolean(result?.messageId || result?.id || result?.zaapId);
    const hasVideoTextMessageIds = Boolean(
      result?.video?.messageId || result?.video?.id || result?.video?.zaapId ||
      result?.text?.messageId || result?.text?.id || result?.text?.zaapId,
    );
    return responseOk && !result?.error && (result?.success === true || hasDirectMessageId || hasVideoTextMessageIds)
      ? "sent"
      : "failed";
  };

  const filtered = useMemo(() => {
    if (!Array.isArray(allBirthdays)) return [];
    const now = new Date();
    const targetMonth = parseInt(selectedMonth);
    const thisYear = now.getFullYear();

    return allBirthdays.filter((c: any) => {
      if (!c.birthdate) return false;
      const { day, month } = parseBirthdate(c.birthdate);

      if (filterType === "month") return month === targetMonth;
      if (filterType === "day") return month === now.getMonth() && day === now.getDate();
      if (filterType === "week") {
        const startOfWeek = new Date(now);
        startOfWeek.setHours(0, 0, 0, 0); // sem a hora atual: aniversário no domingo não era incluído
        startOfWeek.setDate(now.getDate() - now.getDay());
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        const bday = new Date(thisYear, month, day);
        return bday >= startOfWeek && bday <= endOfWeek;
      }
      if (filterType === "next7") {
        const bday = new Date(thisYear, month, day);
        // Compara com o INÍCIO de hoje: o aniversário de hoje (00:00) era jogado para o ano seguinte e sumia.
        const inicioHoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = addDays(inicioHoje, 7);
        if (bday < inicioHoje) bday.setFullYear(thisYear + 1);
        return bday >= inicioHoje && bday <= end;
      }
      if (filterType === "next30") {
        const bday = new Date(thisYear, month, day);
        const inicioHoje = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = addDays(inicioHoje, 30);
        if (bday < inicioHoje) bday.setFullYear(thisYear + 1);
        return bday >= inicioHoje && bday <= end;
      }
      return true;
    });
  }, [allBirthdays, filterType, selectedMonth]);

  const todayBirthdays = useMemo(() => {
    if (!Array.isArray(allBirthdays)) return [];
    return allBirthdays.filter((c: any) => c.birthdate && isBirthdayToday(c.birthdate));
  }, [allBirthdays]);

  const handleSendGreeting = async (client: any) => {
    const phone = client.cellphone || client.phone;
    if (!phone) { toast.error("Cliente não possui telefone cadastrado."); return; }
    const currentStatus = sentClientIds.get(client.id);
    if (currentStatus && currentStatus !== "failed") { toast.info("Mensagem já enviada para este cliente hoje."); return; }

    setSendingIds((prev) => new Set(prev).add(client.id));
    try {
      const formattedPhone = formatPhone(phone);
      const msgTemplate = defaultTemplate?.message || FALLBACK_MESSAGE;
      const firstName = (client.name || "Cliente").split(" ")[0];
      const message = msgTemplate
        .replace(/\{\{NOME_DO_CLIENTE\}\}/g, client.name || "Cliente")
        .replace(/\{\{primeiro_nome\}\}/g, firstName)
        // Data em formato brasileiro na mensagem (antes ia "2026-12-03" para o cliente).
        .replace(/\{\{data_aniversario\}\}/g, todayBr)
        .replace(/\{\{DATA\}\}/g, todayBr);
      const videoUrl = activeVideoUrl;

      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/zapi-send-message`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({
          phone: formattedPhone,
          content: message,
          sector: BIRTHDAY_SECTOR,
          messageType: videoUrl ? "video" : "text",
          ...(videoUrl ? { fileUrl: videoUrl } : {}),
          birthdayLog: {
            clientId: client.id,
            clientName: client.name,
            clientPhone: formattedPhone,
            sentBy: user?.id ?? null,
            sentType: "manual",
          },
        }),
      });

      const result = await res.json();
      const status = getDeliveryStatus(res.ok, result);

      await queryClient.invalidateQueries({ queryKey: ["birthday-logs"] });
      await queryClient.invalidateQueries({ queryKey: ["birthday-history"] });

      if (status === "sent") {
        toast.success(`Parabéns enviados para ${client.name}!`);
      } else {
        toast.error(
          result?.code === "phone_without_whatsapp"
            ? `${client.name}: o número ${phone} não tem WhatsApp. Corrija o telefone no ADVBox e tente de novo.`
            : `Erro ao enviar para ${client.name}: ${result.error || "Falha no envio"}`,
        );
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setSendingIds((prev) => { const next = new Set(prev); next.delete(client.id); return next; });
    }
  };

  const handleExecuteAutomatic = async () => {
    setExecutingAuto(true);
    try {
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const session = await supabase.auth.getSession();
      const token = session.data.session?.access_token;

      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/send-birthday-greetings`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      });

      const result = await res.json();
      await queryClient.invalidateQueries({ queryKey: ["birthday-logs"] });
      await queryClient.invalidateQueries({ queryKey: ["birthday-history"] });

      if (res.ok) {
        toast.success(`Envio automático concluído: ${result.total} aniversariantes, ${result.failures || 0} falha(s).`);
      } else {
        toast.error(`Erro: ${result.error || "Falha na execução"}`);
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`);
    } finally {
      setExecutingAuto(false);
    }
  };

  const handleVideoChange = async (url: string | null) => {
    const previousVideoUrl = activeVideoUrl;
    setLocalVideoUrl(url);

    try {
      if (defaultTemplate) {
        const { error } = await supabase
          .from("birthday_message_templates" as any)
          .update({ video_url: url } as any)
          .eq("id", defaultTemplate.id);

        if (error) throw error;
      } else if (url) {
        const { error } = await supabase.from("birthday_message_templates" as any).insert({
          name: "Padrão",
          message: FALLBACK_MESSAGE,
          video_url: url,
          is_default: true,
          created_by: user?.id,
        } as any);

        if (error) throw error;
      }

      await queryClient.invalidateQueries({ queryKey: ["birthday-templates"] });
    } catch (err) {
      setLocalVideoUrl(previousVideoUrl);
      throw err;
    }
  };

  const renderClientCard = (c: any, showSendButton: boolean) => {
    const phone = c.cellphone || c.phone;
    const wasSent = sentClientIds.get(c.id);
    const isSending = sendingIds.has(c.id);
    const hasNoPhone = !phone;

    return (
      <Card key={c.id} className="hover:shadow-md transition-shadow">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cake className="w-4 h-4 text-pink-500" />
            <span className="truncate">{c.name}</span>
            {wasSent === "sent" && (
              <Badge variant="default" className="ml-auto shrink-0 text-[10px] bg-green-600">
                <Check className="w-3 h-3 mr-1" /> Enviado
              </Badge>
            )}
            {wasSent === "failed" && (
              <Badge variant="destructive" className="ml-auto shrink-0 text-[10px]">
                <AlertCircle className="w-3 h-3 mr-1" /> Falhou
              </Badge>
            )}
            {wasSent === "no_phone" && (
              <Badge variant="destructive" className="ml-auto shrink-0 text-[10px]">
                <PhoneOff className="w-3 h-3 mr-1" /> Sem telefone
              </Badge>
            )}
            {hasNoPhone && !wasSent && (
              <Badge variant="outline" className="ml-auto shrink-0 text-[10px] text-destructive border-destructive">
                <PhoneOff className="w-3 h-3 mr-1" /> Sem telefone
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-2"><Calendar className="w-3 h-3" />{c.birthdate}</div>
          {c.identification && <div className="flex items-center gap-2"><User className="w-3 h-3" />{c.identification}</div>}
          {phone && <div className="flex items-center gap-2"><Phone className="w-3 h-3" />{phone}</div>}
          {c.email && <div className="flex items-center gap-2"><Mail className="w-3 h-3" />{c.email}</div>}

          {showSendButton && phone && (!wasSent || wasSent === "failed") && (
            <Button size="sm" className="w-full mt-2" onClick={() => handleSendGreeting(c)} disabled={isSending}>
              {isSending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Send className="w-4 h-4 mr-1" />}
              {wasSent === "failed" ? "Reenviar Parabéns" : "Enviar Parabéns"}
            </Button>
          )}

          {showSendButton && hasNoPhone && (
            <p className="text-[10px] text-destructive mt-1 italic flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> Cadastro sem telefone — atualizar no ADVBox
            </p>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Cake className="w-7 h-7 text-primary" />
            Aniversariantes ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Gestão de aniversários e envios automáticos</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <TestSendDialog defaultTemplate={defaultTemplate} configuredVideoUrl={activeVideoUrl} />
          <OfficePhoneDialog />
          <Button variant="secondary" size="sm" className="gap-1.5" onClick={handleExecuteAutomatic} disabled={executingAuto}>
            {executingAuto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Envio Automático
          </Button>
          <ConectarWhatsAppEscritorio />
          <ExportButtons data={filtered} columns={exportColumns} filename="aniversariantes-advbox" title="Aniversariantes ADVBOX" />
        </div>
      </div>

      <Tabs defaultValue="aniversariantes">
        <TabsList>
          <TabsTrigger value="aniversariantes" className="gap-1.5"><Cake className="w-4 h-4" /> Aniversariantes</TabsTrigger>
          <TabsTrigger value="historico" className="gap-1.5"><History className="w-4 h-4" /> Histórico</TabsTrigger>
          <TabsTrigger value="diagnostico" className="gap-1.5"><Activity className="w-4 h-4" /> Diagnóstico</TabsTrigger>
          <TabsTrigger value="configuracoes" className="gap-1.5"><Settings className="w-4 h-4" /> Configurações</TabsTrigger>
        </TabsList>

        <TabsContent value="aniversariantes" className="space-y-4 mt-4">
          {!isLoading && todayBirthdays.length > 0 && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  🎂 Aniversariantes de Hoje
                  <Badge variant="default" className="ml-2">{todayBirthdays.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {todayBirthdays.map((c: any) => renderClientCard(c, true))}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="p-4 flex flex-wrap gap-3 items-center">
              <CalendarDays className="w-4 h-4 text-muted-foreground" />
              <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Hoje</SelectItem>
                  <SelectItem value="week">Semana Atual</SelectItem>
                  <SelectItem value="next7">Próximos 7 dias</SelectItem>
                  <SelectItem value="next30">Próximos 30 dias</SelectItem>
                  <SelectItem value="month">Mês</SelectItem>
                </SelectContent>
              </Select>
              {filterType === "month" && (
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {meses.map((m, i) => (<SelectItem key={i} value={String(i)}>{m}</SelectItem>))}
                  </SelectContent>
                </Select>
              )}
              <Badge variant="secondary">{filtered.length} aniversariante(s)</Badge>
            </CardContent>
          </Card>

          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.length === 0 ? (
                <p className="text-muted-foreground text-sm col-span-full text-center py-8">Nenhum aniversariante encontrado para este filtro</p>
              ) : filtered.map((c: any) => renderClientCard(c, filterType === "day"))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="historico" className="mt-4">
          <BirthdayHistoryPanel />
        </TabsContent>

        <TabsContent value="diagnostico" className="mt-4">
          <BirthdayDiagnosticsPanel />
        </TabsContent>

        <TabsContent value="configuracoes" className="mt-4 space-y-6">
          <BirthdayAutomationPanel />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <VideoUploadSection currentVideoUrl={activeVideoUrl} onVideoChange={handleVideoChange} />
            <TemplateEditorSection
              templates={templates}
              defaultTemplate={defaultTemplate}
              onCreate={(t) => createTemplate.mutate(t)}
              onUpdate={(t) => updateTemplate.mutate(t)}
              onDelete={(id) => deleteTemplate.mutate(id)}
              videoUrl={activeVideoUrl}
            />
          </div>
          <Card className="mt-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-muted-foreground" /> Como funciona
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>• Se não houver vídeo configurado, será enviada apenas a mensagem de texto.</p>
              <p>• Se houver vídeo, ele será enviado junto com a mensagem como legenda.</p>
              <p>• O modelo marcado como <strong>Padrão</strong> será usado nos envios automáticos e manuais.</p>
              <p>• Caso nenhum modelo exista, a mensagem padrão do sistema será utilizada.</p>
              <p>• Variáveis disponíveis: <code className="bg-muted px-1 rounded">{"{{NOME_DO_CLIENTE}}"}</code>, <code className="bg-muted px-1 rounded">{"{{primeiro_nome}}"}</code>, <code className="bg-muted px-1 rounded">{"{{data_aniversario}}"}</code>, <code className="bg-muted px-1 rounded">{"{{DATA}}"}</code></p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
