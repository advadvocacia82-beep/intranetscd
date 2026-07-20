import { Download, FileSpreadsheet, FileText, FileType2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";

interface Props {
  data: any[];
  columns: ExportColumn[];
  filename: string;
  title: string;
}

export default function ExportMenu({ data, columns, filename, title }: Props) {
  const disabled = !data || data.length === 0;

  function toXLSX() {
    // XLSX-flavored CSV for Excel compatibility
    exportToCSV(data, columns, `${filename}-excel`);
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2" disabled={disabled}>
          <Download className="w-4 h-4" /> Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onClick={() => exportToCSV(data, columns, filename)}>
          <FileSpreadsheet className="w-4 h-4 mr-2" /> CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={toXLSX}>
          <FileType2 className="w-4 h-4 mr-2" /> Excel
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => exportToPDF(data, columns, title)}>
          <FileText className="w-4 h-4 mr-2" /> PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
