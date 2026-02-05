import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Plus, Search, QrCode } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import TotpCard from "@/components/autenticador/TotpCard";
import AddTotpDialog from "@/components/autenticador/AddTotpDialog";
import DeleteTotpDialog from "@/components/autenticador/DeleteTotpDialog";
import type { TotpEntry } from "@/lib/totp";

interface TotpRecord {
  id: string;
  name: string;
  issuer: string | null;
  secret: string;
  algorithm: string;
  digits: number;
  period: number;
  added_by: string;
  created_at: string;
}

export default function Autenticador() {
  const { user } = useAuth();
  const { isAdmin } = useUserRole();
  const { toast } = useToast();

  const [records, setRecords] = useState<TotpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TotpRecord | null>(null);

  const fetchRecords = useCallback(async () => {
    const { data, error } = await supabase
      .from("totp_secrets")
      .select("*")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Error fetching TOTP secrets:", error);
      return;
    }
    setRecords((data as TotpRecord[]) || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const handleAdd = async (entries: TotpEntry[]) => {
    if (!user) return;

    const rows = entries.map((e) => ({
      name: e.name,
      issuer: e.issuer || null,
      secret: e.secret,
      algorithm: e.algorithm,
      digits: e.digits,
      period: e.period,
      added_by: user.id,
    }));

    const { error } = await supabase.from("totp_secrets").insert(rows);
    if (error) {
      toast({ title: "Erro ao salvar códigos", description: error.message, variant: "destructive" });
      throw error;
    }

    toast({ title: `${entries.length} código(s) adicionado(s) com sucesso!` });
    fetchRecords();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    const { error } = await supabase.from("totp_secrets").delete().eq("id", deleteTarget.id);
    if (error) {
      toast({ title: "Erro ao excluir", description: error.message, variant: "destructive" });
      return;
    }

    toast({ title: "Código excluído com sucesso" });
    setDeleteTarget(null);
    fetchRecords();
  };

  const filtered = records.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      (r.issuer || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 text-primary">
            <ShieldCheck size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Autenticador</h1>
            <p className="text-sm text-muted-foreground">
              Códigos TOTP para acesso aos tribunais
            </p>
          </div>
        </div>

        {isAdmin && (
          <Button onClick={() => setAddOpen(true)} className="gap-2">
            <Plus size={16} />
            Adicionar Código
          </Button>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar tribunal ou serviço..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <QrCode className="text-muted-foreground/30 mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-1">
            {search ? "Nenhum resultado encontrado" : "Nenhum código cadastrado"}
          </h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            {search
              ? "Tente buscar com outros termos."
              : isAdmin
              ? "Adicione códigos TOTP fazendo upload de um QR Code do Google Authenticator ou inserindo manualmente."
              : "Solicite ao administrador que adicione os códigos de autenticação dos tribunais."}
          </p>
          {isAdmin && !search && (
            <Button onClick={() => setAddOpen(true)} className="mt-4 gap-2">
              <Plus size={16} />
              Adicionar Primeiro Código
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((record) => (
            <TotpCard
              key={record.id}
              id={record.id}
              name={record.name}
              issuer={record.issuer || ""}
              secret={record.secret}
              algorithm={record.algorithm}
              digits={record.digits}
              period={record.period}
              isAdmin={isAdmin}
              onDelete={(id) => {
                const target = records.find((r) => r.id === id);
                if (target) setDeleteTarget(target);
              }}
            />
          ))}
        </div>
      )}

      {/* Dialogs */}
      <AddTotpDialog open={addOpen} onOpenChange={setAddOpen} onAdd={handleAdd} />
      <DeleteTotpDialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        onConfirm={handleDelete}
        name={deleteTarget?.name || ""}
      />
    </div>
  );
}
