import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { maskCPF, maskPhone, maskCEP } from "@/lib/masks";
import { Camera, Save } from "lucide-react";

interface ProfileData {
  id: string;
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  birth_date: string | null;
  join_date: string | null;
  phone: string | null;
  cpf: string | null;
  cep: string | null;
  address: string | null;
  address_number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  approved: boolean;
  created_at: string;
}

interface Props {
  profile: ProfileData;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: () => void;
  isAdmin?: boolean;
}

export default function UserProfileDialog({ profile, open, onOpenChange, onSave, isAdmin }: Props) {
  const [form, setForm] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const fileExt = file.name.split(".").pop();
    const filePath = `${profile.user_id}/avatar.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (uploadError) {
      toast({ variant: "destructive", title: "Erro", description: "Falha ao enviar foto." });
      setUploading(false);
      return;
    }

    const { data: { publicUrl } } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const avatarUrl = `${publicUrl}?t=${Date.now()}`;

    await supabase.from("profiles").update({ avatar_url: avatarUrl } as any).eq("user_id", profile.user_id);
    setForm((prev) => ({ ...prev, avatar_url: avatarUrl }));
    setUploading(false);
    toast({ title: "Foto atualizada!" });
    onSave();
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name,
        birth_date: form.birth_date,
        join_date: form.join_date,
        phone: form.phone,
        cpf: form.cpf,
        cep: form.cep,
        address: form.address,
        address_number: form.address_number,
        complement: form.complement,
        neighborhood: form.neighborhood,
        city: form.city,
        state: form.state,
      } as any)
      .eq("user_id", profile.user_id);

    if (error) {
      toast({ variant: "destructive", title: "Erro", description: "Não foi possível salvar." });
    } else {
      toast({ title: "Perfil salvo com sucesso!" });
      onSave();
      onOpenChange(false);
    }
    setSaving(false);
  };

  const initials = form.full_name
    ? form.full_name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Perfil do Colaborador</DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {/* Avatar */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar className="h-16 w-16">
                <AvatarImage src={form.avatar_url || undefined} />
                <AvatarFallback className="bg-primary text-primary-foreground text-lg">{initials}</AvatarFallback>
              </Avatar>
              <label
                htmlFor="avatar-upload"
                className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-accent flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity"
              >
                <Camera size={12} className="text-accent-foreground" />
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarUpload}
                disabled={uploading}
              />
            </div>
            <div>
              <p className="font-medium text-foreground">{form.full_name || "Sem nome"}</p>
              <p className="text-xs text-muted-foreground">
                Cadastrado em {new Date(form.created_at).toLocaleDateString("pt-BR")}
              </p>
            </div>
          </div>

          {/* Form fields */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs font-medium">Nome Completo</Label>
              <Input
                value={form.full_name || ""}
                onChange={(e) => handleChange("full_name", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Data de Nascimento</Label>
              <Input
                type="date"
                value={form.birth_date || ""}
                onChange={(e) => handleChange("birth_date", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Data de Ingresso</Label>
              <Input
                type="date"
                value={form.join_date || ""}
                onChange={(e) => handleChange("join_date", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Telefone</Label>
              <Input
                value={form.phone ? maskPhone(form.phone) : ""}
                onChange={(e) => handleChange("phone", e.target.value.replace(/\D/g, ""))}
                disabled={!isAdmin}
                maxLength={15}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">CPF</Label>
              <Input
                value={form.cpf ? maskCPF(form.cpf) : ""}
                onChange={(e) => handleChange("cpf", e.target.value.replace(/\D/g, ""))}
                disabled={!isAdmin}
                maxLength={14}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">CEP</Label>
              <Input
                value={form.cep ? maskCEP(form.cep) : ""}
                onChange={(e) => handleChange("cep", e.target.value.replace(/\D/g, ""))}
                disabled={!isAdmin}
                maxLength={9}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Número</Label>
              <Input
                value={form.address_number || ""}
                onChange={(e) => handleChange("address_number", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label className="text-xs font-medium">Endereço</Label>
              <Input
                value={form.address || ""}
                onChange={(e) => handleChange("address", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Bairro</Label>
              <Input
                value={form.neighborhood || ""}
                onChange={(e) => handleChange("neighborhood", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Complemento</Label>
              <Input
                value={form.complement || ""}
                onChange={(e) => handleChange("complement", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Cidade</Label>
              <Input
                value={form.city || ""}
                onChange={(e) => handleChange("city", e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Estado</Label>
              <Input
                value={form.state || ""}
                onChange={(e) => handleChange("state", e.target.value)}
                disabled={!isAdmin}
                maxLength={2}
              />
            </div>
          </div>

          {isAdmin && (
            <Button onClick={handleSave} className="w-full" disabled={saving}>
              {saving ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
              ) : (
                <>
                  <Save size={16} className="mr-2" />
                  Salvar Alterações
                </>
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
