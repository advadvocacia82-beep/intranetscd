import { useState } from "react";
import { DollarSign, Search, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useAdvboxTransactions } from "@/hooks/useAdvbox";
import ExportButtons from "@/components/advbox/ExportButtons";
import type { ExportColumn } from "@/lib/export-utils";

const exportColumns: ExportColumn[] = [
  { key: "type", label: "Tipo", format: (v) => v === "income" ? "Receita" : "Despesa" },
  { key: "description", label: "Descrição" },
  { key: "category", label: "Categoria" },
  { key: "responsible", label: "Responsável" },
  { key: "date_due", label: "Vencimento" },
  { key: "date_payment", label: "Pagamento" },
  { key: "amount", label: "Valor", format: (v) => `R$ ${(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` },
];

export default function AdvboxTransacoes() {
  const [offset, setOffset] = useState(0);
  const [category, setCategory] = useState("");
  const [responsible, setResponsible] = useState("");
  const [description, setDescription] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");

  const params: Record<string, string> = { offset: String(offset) };
  if (category.trim()) params.category = category.trim();
  if (responsible.trim()) params.responsible = responsible.trim();
  if (description.trim()) params.description = description.trim();
  if (dateStart && dateEnd) { params.date_due_start = dateStart; params.date_due_end = dateEnd; }

  const { data, isLoading, error } = useAdvboxTransactions(params);
  const transactions = data?.data || [];
  const totalCount = data?.totalCount || 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
            <DollarSign className="w-7 h-7 text-primary" />
            Transações Financeiras ADVBOX
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Consulte receitas e despesas registradas no ADVBOX</p>
        </div>
        <ExportButtons data={transactions} columns={exportColumns} filename="transacoes-advbox" title="Transações Financeiras ADVBOX" />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <Input className="w-44" placeholder="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} />
            <Input className="w-40" placeholder="Responsável" value={responsible} onChange={(e) => setResponsible(e.target.value)} />
            <Input className="w-44" placeholder="Descrição" value={description} onChange={(e) => setDescription(e.target.value)} />
            <Input className="w-36" type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} />
            <Input className="w-36" type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} />
            <Button onClick={() => setOffset(0)}><Search className="w-4 h-4 mr-2" />Buscar</Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Pagamento</TableHead>
                    <TableHead className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactions.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhuma transação encontrada</TableCell></TableRow>
                  ) : transactions.map((t: any) => (
                    <TableRow key={t.id}>
                      <TableCell><Badge variant={t.type === "income" ? "default" : "destructive"} className="text-[10px]">{t.type === "income" ? "Receita" : "Despesa"}</Badge></TableCell>
                      <TableCell className="text-sm">{t.description || "—"}</TableCell>
                      <TableCell className="text-xs">{t.category || "—"}</TableCell>
                      <TableCell className="text-xs">{t.responsible || "—"}</TableCell>
                      <TableCell className="text-xs">{t.date_due || "—"}</TableCell>
                      <TableCell className="text-xs">{t.date_payment || "—"}</TableCell>
                      <TableCell className={`text-right font-mono text-sm ${t.type === "income" ? "text-emerald-600" : "text-red-500"}`}>
                        R$ {(t.amount || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground">{totalCount} transação(ões)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Anterior</Button>
                  <Button size="sm" variant="outline" disabled={offset + 50 >= totalCount} onClick={() => setOffset(offset + 50)}>Próximo</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
