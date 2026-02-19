import { FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportToCSV, exportToPDF, type ExportColumn } from "@/lib/export-utils";

interface ExportButtonsProps {
  data: any[];
  columns: ExportColumn[];
  filename: string;
  title: string;
}

export default function ExportButtons({ data, columns, filename, title }: ExportButtonsProps) {
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => exportToCSV(data, columns, filename)}
        disabled={data.length === 0}
      >
        <FileSpreadsheet className="w-4 h-4 mr-1" />
        CSV
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => exportToPDF(data, columns, title)}
        disabled={data.length === 0}
      >
        <FileText className="w-4 h-4 mr-1" />
        PDF
      </Button>
    </div>
  );
}
