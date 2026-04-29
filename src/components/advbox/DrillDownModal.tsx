import { ReactNode, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, Search } from "lucide-react";
import { exportToCSV, type ExportColumn } from "@/lib/export-utils";

interface DrillDownModalProps<T> {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  items: T[];
  columns: Array<{ key: string; label: string; render?: (item: T) => ReactNode }>;
  searchKeys?: (keyof T | string)[];
  onRowClick?: (item: T) => void;
  exportFilename?: string;
}

export function DrillDownModal<T extends Record<string, any>>({
  open, onOpenChange, title, items, columns, searchKeys = [], onRowClick, exportFilename = "drilldown",
}: DrillDownModalProps<T>) {
  const [search, setSearch] = useState("");
  const filtered = search
    ? items.filter((it) =>
        searchKeys.some((k) => String(it[k as string] ?? "").toLowerCase().includes(search.toLowerCase()))
      )
    : items;

  const handleExport = () => {
    const exportCols: ExportColumn[] = columns.map((c) => ({ key: c.key, label: c.label }));
    exportToCSV(filtered, exportCols, exportFilename);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>{title}</span>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground font-normal">{filtered.length} {filtered.length === 1 ? "item" : "itens"}</span>
              <Button size="sm" variant="outline" onClick={handleExport}>
                <Download className="w-3.5 h-3.5 mr-2" /> Exportar CSV
              </Button>
            </div>
          </DialogTitle>
        </DialogHeader>
        {searchKeys.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar..." className="pl-9" />
          </div>
        )}
        <div className="overflow-auto flex-1 border rounded-md">
          <Table>
            <TableHeader>
              <TableRow>{columns.map((c) => <TableHead key={c.key}>{c.label}</TableHead>)}</TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 ? (
                <TableRow><TableCell colSpan={columns.length} className="text-center text-muted-foreground py-8">Nenhum resultado</TableCell></TableRow>
              ) : filtered.map((item, i) => (
                <TableRow key={i} className={onRowClick ? "cursor-pointer hover:bg-muted/50" : ""} onClick={() => onRowClick?.(item)}>
                  {columns.map((c) => (
                    <TableCell key={c.key} className="text-sm">
                      {c.render ? c.render(item) : String(item[c.key] ?? "—")}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  );
}
