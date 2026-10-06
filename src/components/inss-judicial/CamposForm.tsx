import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

export type Campo = {
  k: string;
  label: string;
  type?: "text" | "date" | "time" | "number" | "bool" | "check" | "select" | "textarea";
  options?: readonly string[];
  full?: boolean;
};

export function CamposForm({ campos, valor, onChange }: { campos: Campo[]; valor: Record<string, any>; onChange: (v: Record<string, any>) => void }) {
  const set = (k: string, v: any) => onChange({ ...valor, [k]: v });
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {campos.map((c) => {
        const v = valor?.[c.k];
        const wrap = c.full || c.type === "textarea" ? "md:col-span-3" : "";
        if (c.type === "bool")
          return (
            <div key={c.k} className={`flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 ${wrap}`}>
              <Label className="text-sm">{c.label}</Label>
              <Switch checked={!!v} onCheckedChange={(x) => set(c.k, x)} />
            </div>
          );
        if (c.type === "check")
          return (
            <label key={c.k} className={`flex items-center gap-2 text-sm cursor-pointer ${wrap}`}>
              <Checkbox checked={!!v} onCheckedChange={(x) => set(c.k, !!x)} /> {c.label}
            </label>
          );
        return (
          <div key={c.k} className={`space-y-1.5 ${wrap}`}>
            <Label className="text-xs text-muted-foreground">{c.label}</Label>
            {c.type === "textarea" ? (
              <Textarea rows={3} value={v ?? ""} onChange={(e) => set(c.k, e.target.value)} />
            ) : c.type === "select" ? (
              <Select value={v || "__none__"} onValueChange={(x) => set(c.k, x === "__none__" ? null : x)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">—</SelectItem>
                  {c.options!.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Input
                type={c.type ?? "text"}
                step={c.type === "number" ? "0.01" : undefined}
                value={v ?? ""}
                onChange={(e) => set(c.k, c.type === "number" ? (e.target.value === "" ? null : Number(e.target.value)) : e.target.value || null)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
