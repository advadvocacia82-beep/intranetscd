import { useEffect, useState } from "react";
import { Settings } from "lucide-react";
import ModulePage from "@/components/layout/ModulePage";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { toast } from "sonner";

// Onda 4 — Hub de Configurações com 3 abas: escritório, preferências, notificações
export default function Configuracoes() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();

  // Configurações do escritório
  const { data: escritorio, isLoading: loadingEsc } = useQuery({
    queryKey: ["escritorio_config"],
    queryFn: async () => {
      const { data, error } = await supabase.from("escritorio_config").select("*").maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // Perfil do usuário (preferências + notificações)
  const { data: profile, isLoading: loadingProf } = useQuery({
    queryKey: ["profile-prefs", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [escForm, setEscForm] = useState<any>({});
  const [prefForm, setPrefForm] = useState<any>({});

  useEffect(() => { if (escritorio) setEscForm(escritorio); }, [escritorio]);
  useEffect(() => { if (profile) setPrefForm(profile); }, [profile]);

  const saveEscritorio = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("escritorio_config").update({
        nome: escForm.nome, cnpj: escForm.cnpj, endereco: escForm.endereco,
        telefone: escForm.telefone, email: escForm.email, site: escForm.site,
        descricao: escForm.descricao,
      }).eq("id", escritorio!.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Configurações do escritório salvas"); qc.invalidateQueries({ queryKey: ["escritorio_config"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  const saveProfile = useMutation({
    mutationFn: async (patch: any) => {
      const { error } = await supabase.from("profiles").update(patch).eq("user_id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Preferências salvas"); qc.invalidateQueries({ queryKey: ["profile-prefs"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <ModulePage title="Configurações" description="Parâmetros gerais e personalização do sistema" icon={Settings}>
      <Tabs defaultValue="escritorio" className="w-full">
        <TabsList>
          <TabsTrigger value="escritorio">Perfil do Escritório</TabsTrigger>
          <TabsTrigger value="preferencias">Preferências</TabsTrigger>
          <TabsTrigger value="notificacoes">Notificações</TabsTrigger>
        </TabsList>

        <TabsContent value="escritorio">
          <Card>
            <CardHeader><CardTitle>Dados do Escritório</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {loadingEsc ? <Skeleton className="h-64 w-full" /> : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><Label>Nome</Label><Input value={escForm.nome ?? ""} onChange={e => setEscForm({...escForm, nome: e.target.value})} /></div>
                    <div><Label>CNPJ</Label><Input value={escForm.cnpj ?? ""} onChange={e => setEscForm({...escForm, cnpj: e.target.value})} /></div>
                    <div><Label>Telefone</Label><Input value={escForm.telefone ?? ""} onChange={e => setEscForm({...escForm, telefone: e.target.value})} /></div>
                    <div><Label>Email</Label><Input value={escForm.email ?? ""} onChange={e => setEscForm({...escForm, email: e.target.value})} /></div>
                    <div className="md:col-span-2"><Label>Endereço</Label><Input value={escForm.endereco ?? ""} onChange={e => setEscForm({...escForm, endereco: e.target.value})} /></div>
                    <div className="md:col-span-2"><Label>Site</Label><Input value={escForm.site ?? ""} onChange={e => setEscForm({...escForm, site: e.target.value})} /></div>
                    <div className="md:col-span-2"><Label>Descrição</Label><Textarea rows={4} value={escForm.descricao ?? ""} onChange={e => setEscForm({...escForm, descricao: e.target.value})} /></div>
                  </div>
                  <Button onClick={() => saveEscritorio.mutate()} disabled={saveEscritorio.isPending}>Salvar</Button>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferencias">
          <Card>
            <CardHeader><CardTitle>Preferências do Usuário</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div><Label>Tema escuro</Label><p className="text-xs text-muted-foreground">Atual: {theme}</p></div>
                <Switch checked={theme === "dark"} onCheckedChange={toggleTheme} />
              </div>
              {loadingProf ? <Skeleton className="h-24 w-full" /> : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>Idioma</Label>
                    <Input value={prefForm.language_preference ?? "pt-BR"} onChange={e => setPrefForm({...prefForm, language_preference: e.target.value})} />
                  </div>
                  <div className="flex items-end">
                    <Button onClick={() => saveProfile.mutate({ language_preference: prefForm.language_preference, theme_preference: theme })}>Salvar preferências</Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notificacoes">
          <Card>
            <CardHeader><CardTitle>Canais de Notificação</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {loadingProf ? <Skeleton className="h-40 w-full" /> : (
                <>
                  {[
                    { key: "notify_email", label: "E-mail", desc: "Receber notificações por e-mail" },
                    { key: "notify_whatsapp", label: "WhatsApp", desc: "Receber notificações via WhatsApp" },
                    { key: "notify_push", label: "Push", desc: "Notificações no navegador" },
                  ].map(o => (
                    <div key={o.key} className="flex items-center justify-between p-3 rounded-lg border">
                      <div><Label>{o.label}</Label><p className="text-xs text-muted-foreground">{o.desc}</p></div>
                      <Switch
                        checked={!!prefForm[o.key]}
                        onCheckedChange={(v) => { setPrefForm({...prefForm, [o.key]: v}); saveProfile.mutate({ [o.key]: v }); }}
                      />
                    </div>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </ModulePage>
  );
}
