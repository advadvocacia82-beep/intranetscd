export interface ExportColumn {
  key: string;
  label: string;
  format?: (value: any, row: any) => string;
}

export function exportToCSV(data: any[], columns: ExportColumn[], filename: string) {
  const header = columns.map((c) => `"${c.label}"`).join(",");
  const rows = data.map((row) =>
    columns
      .map((col) => {
        const raw = col.format ? col.format(row[col.key], row) : row[col.key];
        const val = raw == null ? "" : String(raw).replace(/"/g, '""');
        return `"${val}"`;
      })
      .join(",")
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToPDF(data: any[], columns: ExportColumn[], title: string) {
  const rows = data.map((row) =>
    columns.map((col) => {
      const raw = col.format ? col.format(row[col.key], row) : row[col.key];
      return raw == null ? "—" : String(raw);
    })
  );

  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${title}</title>
<style>
  body { font-family: Arial, sans-serif; padding: 20px; font-size: 12px; }
  h1 { font-size: 18px; margin-bottom: 10px; }
  p.meta { color: #666; font-size: 11px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #ddd; padding: 6px 8px; text-align: left; }
  th { background: #f5f5f5; font-weight: 600; }
  tr:nth-child(even) { background: #fafafa; }
  @media print { body { padding: 0; } }
</style></head><body>
<h1>${title}</h1>
<p class="meta">Gerado em ${new Date().toLocaleString("pt-BR")} — ${data.length} registro(s)</p>
<table>
<thead><tr>${columns.map((c) => `<th>${c.label}</th>`).join("")}</tr></thead>
<tbody>${rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody>
</table></body></html>`;

  const win = window.open("", "_blank");
  if (win) {
    win.document.write(html);
    win.document.close();
    setTimeout(() => win.print(), 400);
  }
}
