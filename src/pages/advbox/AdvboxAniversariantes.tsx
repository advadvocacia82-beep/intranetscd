import { useState, useMemo } from "react";
import { Cake, Loader2, Phone, Mail, Calendar, User } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAdvboxBirthdays } from "@/hooks/useAdvbox";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";

const meses = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const exportColumns: ExportColumn[] = [
  { key: "name", label: "Nome" },
  { key: "identification", label: "CPF/CNPJ" },
  { key: "birthdate", label: "Data Nascimento" },
  { key: "email", label: "E-mail" },
  { key: "cellphone", label: "Telefone", format: (v, r) => v || r.phone || "—" },
];

export default function AdvboxAniversariantes() {
  const currentMonth = new Date().getMonth();
  const [filterType, setFilterType] = useState<"month" | "week" | "day">("month");
  const [selectedMonth, setSelectedMonth] = useState(String(currentMonth));

  const { data, isLoading, error } = useAdvboxBirthdays();
  const allBirthdays: any[] = data?.data || data || [];

  const filtered = useMemo(() => {
    if (!Array.isArray(allBirthdays)) return [];
    const now = new Date();
    const targetMonth = parseInt(selectedMonth);

    return allBirthdays.filter((c: any) => {
      if (!c.birthdate) return false;
      let day: number, month: number;
      if (c.birthdate.includes("/")) {
        const parts = c.birthdate.split("/");
        day = parseInt(parts[0]);
        month = parseInt(parts[1]) - 1;
      } else {
        const d = new Date(c.birthdate);
        day = d.getDate();
        month = d.getMonth();
      }

      if (filterType === "month") return month === targetMonth;
      if (filterType === "week") {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        const thisYear = now.getFullYear();
        const bday = new Date(thisYear, month, day);
        return bday >= startOfWeek && bday <= endOfWeek;
      }
      if (filterType === "day") return month === now.getMonth() && day === now.getDate();
      return true;
    });
  }, [allBirthdays, filterType, selectedMonth]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <Cake className="w-7 h-7 text-primary" />
            Aniversariantes ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Clientes que fazem aniversário</p>
        </div>
        <ExportButtons data={filtered} columns={exportColumns} filename="aniversariantes-advbox" title="Aniversariantes ADVBOX" />
      </div>

      <Card>
        <CardContent className="p-4 flex flex-wrap gap-3 items-center">
          <Select value={filterType} onValueChange={(v: any) => setFilterType(v)}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="month">Mês</SelectItem>
              <SelectItem value="week">Semana Atual</SelectItem>
              <SelectItem value="day">Hoje</SelectItem>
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
            <p className="text-muted-foreground text-sm col-span-full text-center py-8">Nenhum aniversariante encontrado</p>
          ) : filtered.map((c: any) => (
            <Card key={c.id} className="hover:shadow-md transition-shadow">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2"><Cake className="w-4 h-4 text-pink-500" />{c.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs text-muted-foreground">
                <div className="flex items-center gap-2"><Calendar className="w-3 h-3" />{c.birthdate}</div>
                {c.identification && <div className="flex items-center gap-2"><User className="w-3 h-3" />{c.identification}</div>}
                {(c.cellphone || c.phone) && <div className="flex items-center gap-2"><Phone className="w-3 h-3" />{c.cellphone || c.phone}</div>}
                {c.email && <div className="flex items-center gap-2"><Mail className="w-3 h-3" />{c.email}</div>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
