import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type Sector = "atendimento" | "comercial";
type Defaults = {
  sector: Sector;
  purpose: string | null;
  communication_style: string | null;
  use_emojis: boolean;
  sign_agent_name: boolean;
  restrict_to_training: boolean;
  split_long_messages: boolean;
  response_delay_seconds: number;
  min_send_interval_seconds: number;
  send_jitter_seconds: number;
  split_threshold_chars: number;
  max_split_parts: number;
  split_min_pause_seconds: number;
  split_max_pause_seconds: number;
  inactivity_timeout_minutes: number | null;
  inactivity_message: string | null;
};

const BLANK = (sector: Sector): Defaults => ({
  sector,
  purpose: "atendimento ao cliente",
  communication_style: "formal",
  use_emojis: true,
  sign_agent_name: false,
  restrict_to_training: false,
  split_long_messages: true,
  response_delay_seconds: 0,
  min_send_interval_seconds: 60,
  send_jitter_seconds: 60,
  split_threshold_chars: 500,
  max_split_parts: 3,
  split_min_pause_seconds: 2,
  split_max_pause_seconds: 8,
  inactivity_timeout_minutes: null,
  inactivity_message: null,
});

export default function SectorDefaultsTab() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Record<Sector, Defaults>>({
    atendimento: BLANK("atendimento"),
    comercial: BLANK("comercial"),
  });
  const [saving, setSaving] = useState<Sector | null>(null);

  async function reload() {
    setLoading(true);
    const { data, error } = await supabase.from("whatsapp_ai_sector_defaults" as any).select("*");
    if (error) toast.error(error.message);
    const next: Record<Sector, Defaults> = {
      atendimento: BLANK("atendimento"),
      comercial: BLANK("comercial"),
    };
    ((data as any[]) || []).forEach((r: any) => { if (r.sector === "atendimento" || r.sector === "comercial") next[r.sector as Sector] = r; });
    setRows(next);
    setLoading(false);
  }
  useEffect(() => { reload(); }, []);

  function update(sector: Sector, patch: Partial<Defaults>) {
    setRows(r => ({ ...r, [sector]: { ...r[sector], ...patch } }));
  }

  async function save(sector: Sector) {
    setSaving(sector);
    const row = rows[sector];
    const { error } = await supabase
      .from("whatsapp_ai_sector_defaults" as any)
      .upsert(row as any, { onConflict: "sector" });
    setSaving(null);
    if (error) { toast.error("Falha: " + error.message); return; }
    toast.success(`Defaults do setor ${sector} salvos`);
    reload();
  }

  if (roleLoading) return <Skeleton className="h-32 w-full" />;
  if (!isAdmin) {
    return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">
      Somente administradores podem editar defaults por setor.
    </CardContent></Card>;
  }

  if (loading) return <div className="grid md:grid-cols-2 gap-4">{[1,2].map(i => <Skeleton key={i} className="h-96 w-full" />)}</div>;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Valores padrão herdados por todos os agentes do setor quando o agente não define overrides.
      </p>
      <div className="grid md:grid-cols-2 gap-4">
        {(["atendimento", "comercial"] as Sector[]).map(sector => {
          const r = rows[sector];
          return (
            <Card key={sector} className="min-w-[264px]">
              <CardHeader>
                <CardTitle className="capitalize text-base">{sector}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div><Label>Purpose</Label><Input value={r.purpose || ""} onChange={e => update(sector, { purpose: e.target.value })} /></div>
                <div><Label>Communication Style</Label><Input value={r.communication_style || ""} onChange={e => update(sector, { communication_style: e.target.value })} /></div>

                <SwitchRow label="Use Emojis" v={r.use_emojis} onChange={v => update(sector, { use_emojis: v })} />
                <SwitchRow label="Sign Agent Name" v={r.sign_agent_name} onChange={v => update(sector, { sign_agent_name: v })} />
                <SwitchRow label="Restrict to Training" v={r.restrict_to_training} onChange={v => update(sector, { restrict_to_training: v })} />
                <SwitchRow label="Split Long Messages" v={r.split_long_messages} onChange={v => update(sector, { split_long_messages: v })} />

                <div className="grid grid-cols-2 gap-2">
                  <NumField label="Response Delay (s)" v={r.response_delay_seconds} on={v => update(sector, { response_delay_seconds: v })} />
                  <NumField label="Min Send Interval (s)" v={r.min_send_interval_seconds} on={v => update(sector, { min_send_interval_seconds: v })} />
                  <NumField label="Send Jitter (s)" v={r.send_jitter_seconds} on={v => update(sector, { send_jitter_seconds: v })} />
                  <NumField label="Split Threshold (chars)" v={r.split_threshold_chars} on={v => update(sector, { split_threshold_chars: v })} />
                  <NumField label="Max Split Parts (1-3)" v={r.max_split_parts} on={v => update(sector, { max_split_parts: Math.max(1, Math.min(3, v)) })} min={1} max={3} />
                  <NumField label="Split Min Pause (s)" v={r.split_min_pause_seconds} on={v => update(sector, { split_min_pause_seconds: v })} />
                  <NumField label="Split Max Pause (s)" v={r.split_max_pause_seconds} on={v => update(sector, { split_max_pause_seconds: v })} />
                  <NumField label="Inactivity Timeout (min)" v={r.inactivity_timeout_minutes ?? 0} on={v => update(sector, { inactivity_timeout_minutes: v || null })} />
                </div>

                <div>
                  <Label>Inactivity Message</Label>
                  <Textarea rows={2} value={r.inactivity_message || ""} onChange={e => update(sector, { inactivity_message: e.target.value || null })} />
                </div>

                <div className="flex justify-end">
                  <Button onClick={() => save(sector)} disabled={saving === sector}>
                    {saving === sector ? "Salvando..." : "Salvar"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function SwitchRow({ label, v, onChange }: { label: string; v: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <Label className="text-sm">{label}</Label>
      <Switch checked={v} onCheckedChange={onChange} />
    </div>
  );
}

function NumField({ label, v, on, min, max }: { label: string; v: number; on: (v: number) => void; min?: number; max?: number }) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type="number" min={min} max={max} value={v} onChange={e => on(Number(e.target.value))} />
    </div>
  );
}
