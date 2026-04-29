import { useEffect, useState } from "react";
import { Plus, Trash2, UserCog } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";

interface Advogado {
  id: string;
  nome: string;
  oab: string | null;
  tribunais: string[];
  ativo: boolean;
}

const TRIBUNAIS_OPCOES = [
  "TJMA","TJSP","TJMG","TJRJ","TJRS","TJBA","TJPR","TJSC",
  "TRF1","TRF2","TRF3","TRF4","TRF5","TRF6",
  "TRT16","TRT1","TRT2","TRT3","TRT4","TRT5","TRT6",
  "STJ","STF","TST",
];

export default function AdvogadosMonitoradosDialog({ onChange }: { onChange?: () => void }) {
  const { isAdmin } = useUserRole();
  const [open, setOpen] = useState(false);
  const [advs, setAdvs] = useState<Advogado[]>([]);
  const [loading, setLoading] = useState(false);

  const [novoNome, setNovoNome] = useState("");
  const [novoOab, setNovoOab] = useState("");
  const [novoTribs, setNovoTribs] = useState<string[]>(["TJMA"]);

  async function carregar() {
    setLoading(true);
    const { data, error } = await supabase
      .from("dje_advogados_monitorados" as any)
      .select("*")
      .order("created_at", { ascending: true });
    setLoading(false);
    if (error) return toast.error(error.message);
    setAdvs((data ?? []) as any);
  }

  useEffect(() => { if (open) void carregar(); }, [open]);

  async function adicionar() {
    if (!novoNome.trim()) return toast.error("Nome obrigatório");
    if (novoTribs.length === 0) return toast.error("Selecione ao menos um tribunal");
    const { error } = await supabase
      .from("dje_advogados_monitorados" as any)
      .insert({ nome: novoNome.trim(), oab: novoOab.trim() || null, tribunais: novoTribs, ativo: true });
    if (error) return toast.error(error.message);
    setNovoNome(""); setNovoOab(""); setNovoTribs(["TJMA"]);
    toast.success("Advogado cadastrado");
    await carregar();
    onChange?.();
  }

  async function toggleAtivo(a: Advogado) {
    const { error } = await supabase
      .from("dje_advogados_monitorados" as any)
      .update({ ativo: !a.ativo }).eq("id", a.id);
    if (error) return toast.error(error.message);
    await carregar();
    onChange?.();
  }

  async function remover(a: Advogado) {
    if (!confirm(`Remover ${a.nome} da lista de monitoramento?`)) return;
    const { error } = await supabase
      .from("dje_advogados_monitorados" as any)
      .delete().eq("id", a.id);
    if (error) return toast.error(error.message);
    toast.success("Removido");
    await carregar();
    onChange?.();
  }

  function toggleTrib(t: string) {
    setNovoTribs((prev) => prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]);
  }

  if (!isAdmin) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <UserCog className="w-4 h-4" /> Advogados monitorados
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Advogados monitorados pelo DJE</DialogTitle>
        </DialogHeader>

        {/* Lista */}
        <div className="space-y-2 mb-4">
          {loading && <p className="text-sm text-muted-foreground">Carregando…</p>}
          {!loading && advs.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum advogado cadastrado.</p>
          )}
          {advs.map((a) => (
            <div key={a.id} className="flex items-center gap-3 border rounded-lg p-3">
              <div className="flex-1 min-w-0">
                <div className="font-medium">{a.nome}</div>
                <div className="text-xs text-muted-foreground">
                  {a.oab && <>OAB {a.oab} · </>}
                  {(a.tribunais ?? []).map((t) => (
                    <Badge key={t} variant="outline" className="mr-1">{t}</Badge>
                  ))}
                </div>
              </div>
              <Switch checked={a.ativo} onCheckedChange={() => toggleAtivo(a)} />
              <Button variant="ghost" size="icon" onClick={() => remover(a)}>
                <Trash2 className="w-4 h-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>

        {/* Form novo */}
        <div className="border-t pt-4 space-y-3">
          <h4 className="font-medium">Adicionar novo advogado</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label>Nome completo</Label>
              <Input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} placeholder="Ex.: Sueli Pereira Dias" />
            </div>
            <div>
              <Label>OAB (opcional)</Label>
              <Input value={novoOab} onChange={(e) => setNovoOab(e.target.value)} placeholder="Ex.: MA 6834" />
            </div>
          </div>
          <div>
            <Label className="mb-2 block">Tribunais a monitorar</Label>
            <div className="flex flex-wrap gap-2">
              {TRIBUNAIS_OPCOES.map((t) => (
                <Badge
                  key={t}
                  variant={novoTribs.includes(t) ? "default" : "outline"}
                  className="cursor-pointer"
                  onClick={() => toggleTrib(t)}
                >
                  {t}
                </Badge>
              ))}
            </div>
          </div>
          <Button onClick={adicionar}>
            <Plus className="w-4 h-4" /> Adicionar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
