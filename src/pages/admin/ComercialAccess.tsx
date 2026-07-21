import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useComercialAllowedIds } from "@/hooks/useComercialAccess";
import { useUserRole } from "@/hooks/useUserRole";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { Loader2, Search, ShieldCheck } from "lucide-react";
import { Navigate } from "react-router-dom";

type Profile = {
  user_id: string;
  full_name: string | null;
  email?: string | null;
  approved?: boolean | null;
};

export default function ComercialAccess() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const { ids, loading, save } = useComercialAllowedIds();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingProfiles, setLoadingProfiles] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("get_all_profiles");
      setProfiles((data as any) || []);
      setLoadingProfiles(false);
    })();
  }, []);

  useEffect(() => {
    setSelected(new Set(ids));
  }, [ids]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = [...profiles].sort((a, b) =>
      (a.full_name || "").localeCompare(b.full_name || "")
    );
    if (!term) return list;
    return list.filter((p) =>
      [p.full_name, p.email].filter(Boolean).some((v) =>
        (v as string).toLowerCase().includes(term)
      )
    );
  }, [profiles, q]);

  if (!roleLoading && !isAdmin) return <Navigate to="/" replace />;

  const toggle = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await save(Array.from(selected));
    setSaving(false);
    if (error) toast.error("Erro ao salvar: " + error.message);
    else toast.success("Acessos do Comercial atualizados");
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-semibold">Acesso ao Menu Comercial</h1>
          <p className="text-sm text-muted-foreground">
            Selecione quais usuários poderão ver e usar o menu Comercial.
            Administradores têm acesso automático.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-base">
            Usuários autorizados ({selected.size})
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar usuário..."
                className="pl-8 w-64"
              />
            </div>
            <Button onClick={handleSave} disabled={saving || loading}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Salvar
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loadingProfiles ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum usuário encontrado.
            </p>
          ) : (
            <div className="divide-y">
              {filtered.map((p) => (
                <label
                  key={p.user_id}
                  className="flex items-center gap-3 py-2 cursor-pointer hover:bg-muted/40 px-2 rounded"
                >
                  <Checkbox
                    checked={selected.has(p.user_id)}
                    onCheckedChange={() => toggle(p.user_id)}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">
                      {p.full_name || "(sem nome)"}
                    </div>
                    {p.email && (
                      <div className="text-xs text-muted-foreground truncate">
                        {p.email}
                      </div>
                    )}
                  </div>
                  {p.approved === false && (
                    <span className="text-xs text-amber-600">pendente</span>
                  )}
                </label>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
