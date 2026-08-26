import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { maskCPF, maskPhone, maskCEP } from "@/lib/masks";
import { fetchAddressByCEP } from "@/lib/cep";
import { Camera, Save, User, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

export default function Perfil() {
  const { user } = useAuth();
  const { profile, loading, updateProfile, uploadAvatar, refetch } = useProfile();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [restartingTour, setRestartingTour] = useState(false);

  const handleRestartTour = async () => {
    if (!user) return;
    setRestartingTour(true);
    await supabase
      .from("profiles")
      .update({ onboarding_completed: false } as any)
      .eq("user_id", user.id);
    toast({ title: "Tour reiniciado!", description: "Levando você ao painel principal..." });
    setTimeout(() => navigate("/"), 600);
  };

  const [form, setForm] = useState({
    full_name: "",
    cpf: "",
    rg: "",
    oab: "",
    cargo: "",
    celular: "",
    phone: "",
    cep: "",
    address: "",
    address_number: "",
    complement: "",
    neighborhood: "",
    city: "",
    state: "",
  });

  useEffect(() => {
    if (profile) {
      const p = profile as typeof profile & {
        rg?: string | null;
        oab?: string | null;
        cargo?: string | null;
        celular?: string | null;
      };
      setForm({
        full_name: profile.full_name || "",
        cpf: profile.cpf || "",
        rg: p.rg || "",
        oab: p.oab || "",
        cargo: p.cargo || "",
        celular: p.celular || "",
        phone: profile.phone || "",
        cep: profile.cep || "",
        address: profile.address || "",
        address_number: profile.address_number || "",
        complement: profile.complement || "",
        neighborhood: profile.neighborhood || "",
        city: profile.city || "",
        state: profile.state || "",
      });
    }
  }, [profile]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCepBlur = async () => {
    const clean = form.cep.replace(/\D/g, "");
    if (clean.length !== 8) return;
    const data = await fetchAddressByCEP(form.cep);
    if (data) {
      setForm((prev) => ({
        ...prev,
        address: data.address,
        neighborhood: data.neighborhood,
        city: data.city,
        state: data.state,
      }));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await updateProfile({
      full_name: form.full_name,
      cpf: form.cpf.replace(/\D/g, ""),
      rg: form.rg,
      oab: form.oab,
      cargo: form.cargo,
      celular: form.celular.replace(/\D/g, ""),
      phone: form.phone.replace(/\D/g, ""),
      cep: form.cep.replace(/\D/g, ""),
      address: form.address,
      address_number: form.address_number,
      complement: form.complement,
      neighborhood: form.neighborhood,
      city: form.city,
      state: form.state,
    } as Record<string, string>);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível salvar." });
    } else {
      toast({ title: "Perfil atualizado!" });
    }
    setSaving(false);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const { error } = await uploadAvatar(file);
    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Falha ao enviar foto." });
    } else {
      toast({ title: "Foto atualizada!" });
      refetch();
    }
    setUploading(false);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const initials = profile?.full_name
    ? profile.full_name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  return (
    <div className="space-y-6 max-w-2xl">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-3">
          <User className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">Meu Perfil</h1>
            <p className="text-sm text-muted-foreground">Visualize e edite suas informações pessoais</p>
          </div>
        </div>
      </motion.div>

      {/* Avatar Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-5">
            <div className="relative">
              <Avatar className="h-20 w-20">
                <AvatarImage src={profile?.avatar_url || undefined} />
                <AvatarFallback className="bg-primary text-primary-foreground text-xl">{initials}</AvatarFallback>
              </Avatar>
              <label
                htmlFor="my-avatar-upload"
                className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full bg-accent flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity"
              >
                {uploading ? (
                  <div className="h-3 w-3 animate-spin rounded-full border-2 border-accent-foreground border-t-transparent" />
                ) : (
                  <Camera size={14} className="text-accent-foreground" />
                )}
              </label>
              <input
                id="my-avatar-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
                disabled={uploading}
              />
            </div>
            <div>
              <p className="text-lg font-bold text-foreground">{profile?.full_name || "Usuário"}</p>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
              {profile?.join_date && (
                <p className="text-xs text-muted-foreground mt-1">
                  No escritório desde {new Date(profile.join_date).toLocaleDateString("pt-BR")}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Dados profissionais — alimentam as variáveis dos modelos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-display">Dados Pessoais e Profissionais</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Estes campos alimentam as variáveis do grupo Usuário nos modelos de documentos.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs font-medium">Nome Completo</Label>
              <Input value={form.full_name} onChange={(e) => handleChange("full_name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">CPF</Label>
              <Input
                value={maskCPF(form.cpf)}
                onChange={(e) => handleChange("cpf", e.target.value)}
                maxLength={14}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">RG</Label>
              <Input value={form.rg} onChange={(e) => handleChange("rg", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">OAB</Label>
              <Input
                value={form.oab}
                onChange={(e) => handleChange("oab", e.target.value)}
                placeholder="OAB/MA nº 0.000"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Cargo</Label>
              <Input value={form.cargo} onChange={(e) => handleChange("cargo", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Celular</Label>
              <Input
                value={maskPhone(form.celular)}
                onChange={(e) => handleChange("celular", e.target.value)}
                maxLength={15}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Data de Nascimento</Label>
              <Input value={profile?.birth_date ? new Date(profile.birth_date).toLocaleDateString("pt-BR") : ""} disabled />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Editable Contact & Address */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-display">Contato e Endereço</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Telefone</Label>
              <Input
                value={maskPhone(form.phone)}
                onChange={(e) => handleChange("phone", e.target.value)}
                maxLength={15}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">CEP</Label>
              <Input
                value={maskCEP(form.cep)}
                onChange={(e) => handleChange("cep", e.target.value)}
                onBlur={handleCepBlur}
                maxLength={9}
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs font-medium">Endereço</Label>
              <Input value={form.address} onChange={(e) => handleChange("address", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Número</Label>
              <Input value={form.address_number} onChange={(e) => handleChange("address_number", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Complemento</Label>
              <Input value={form.complement} onChange={(e) => handleChange("complement", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Bairro</Label>
              <Input value={form.neighborhood} onChange={(e) => handleChange("neighborhood", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Cidade / Estado</Label>
              <div className="flex gap-2">
                <Input value={form.city} onChange={(e) => handleChange("city", e.target.value)} className="flex-1" />
                <Input value={form.state} onChange={(e) => handleChange("state", e.target.value)} className="w-16" maxLength={2} />
              </div>
            </div>
          </div>
          <Button onClick={handleSave} className="w-full mt-4" disabled={saving}>
            {saving ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
            ) : (
              <>
                <Save size={16} className="mr-2" />
                Salvar Alterações
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Refazer tour de boas-vindas */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-display flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Tour de boas-vindas
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Esqueceu como navegar pela intranet? Refaça o tour guiado de 6 passos a qualquer momento.
          </p>
          <Button
            variant="outline"
            onClick={handleRestartTour}
            disabled={restartingTour}
          >
            <Sparkles size={16} className="mr-2" />
            {restartingTour ? "Reiniciando..." : "Refazer tour de boas-vindas"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
