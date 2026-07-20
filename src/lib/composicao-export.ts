// Exportação de composição do Relatório Gerencial (PDF/Excel/CSV).
// Recebe exatamente as linhas exibidas no drill-down (já filtradas/ordenadas).
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export type ComposicaoRow = {
  cliente_nome?: string | null;
  cliente_documento?: string | null;
  descricao?: string | null;
  origem?: string | null;
  competencia?: string | null;
  data_vencimento?: string | null;
  data_pagamento?: string | null;
  valor?: number | string | null;
  status?: string | null;
  responsavel?: string | null;
};

export type ComposicaoMeta = {
  indicador: string;
  periodoLabel: string;
  totalRegistros: number;
  valorTotal: number;
  usuario?: string | null;
};

const BRL = (v: number) =>
  Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const DT = (d?: string | null) =>
  d ? new Date(String(d).slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR") : "";
const now = () => new Date().toLocaleString("pt-BR");
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const COLS: { key: keyof ComposicaoRow; label: string; fmt?: (v: any) => string }[] = [
  { key: "cliente_nome", label: "Cliente" },
  { key: "cliente_documento", label: "CPF/CNPJ" },
  { key: "descricao", label: "Descrição" },
  { key: "origem", label: "Origem" },
  { key: "competencia", label: "Competência", fmt: DT },
  { key: "data_vencimento", label: "Vencimento", fmt: DT },
  { key: "data_pagamento", label: "Pagamento", fmt: DT },
  { key: "valor", label: "Valor", fmt: (v) => BRL(Number(v || 0)) },
  { key: "status", label: "Status" },
  { key: "responsavel", label: "Responsável" },
];

function cell(row: ComposicaoRow, c: (typeof COLS)[number]) {
  const raw = row[c.key] as any;
  if (raw == null || raw === "") return "";
  return c.fmt ? c.fmt(raw) : String(raw);
}

function filename(meta: ComposicaoMeta, ext: string) {
  return `composicao-${slug(meta.indicador)}-${slug(meta.periodoLabel)}.${ext}`;
}

export function exportComposicaoCSV(rows: ComposicaoRow[], meta: ComposicaoMeta) {
  const header = COLS.map((c) => `"${c.label}"`).join(";");
  const body = rows
    .map((r) =>
      COLS.map((c) => `"${cell(r, c).replace(/"/g, '""')}"`).join(";"),
    )
    .join("\n");
  const meta_lines = [
    `"Indicador";"${meta.indicador}"`,
    `"Período";"${meta.periodoLabel}"`,
    `"Registros";"${meta.totalRegistros}"`,
    `"Valor total";"${BRL(meta.valorTotal)}"`,
    `"Gerado em";"${now()}"`,
    meta.usuario ? `"Usuário";"${meta.usuario}"` : "",
  ].filter(Boolean).join("\n");
  const csv = `${meta_lines}\n\n${header}\n${body}`;
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename(meta, "csv");
  a.click();
  URL.revokeObjectURL(url);
}

export function exportComposicaoXLSX(rows: ComposicaoRow[], meta: ComposicaoMeta) {
  const wb = XLSX.utils.book_new();
  const aoa: any[][] = [
    [meta.indicador],
    [`Período: ${meta.periodoLabel}`],
    [`Registros: ${meta.totalRegistros}   •   Valor total: ${BRL(meta.valorTotal)}`],
    [`Gerado em: ${now()}${meta.usuario ? `   •   Usuário: ${meta.usuario}` : ""}`],
    [],
    COLS.map((c) => c.label),
    ...rows.map((r) =>
      COLS.map((c) => {
        if (c.key === "valor") return Number(r.valor || 0);
        if (c.key === "data_vencimento" || c.key === "data_pagamento" || c.key === "competencia") {
          return r[c.key] ? DT(r[c.key] as string) : "";
        }
        return (r[c.key] as any) ?? "";
      }),
    ),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // largura das colunas
  ws["!cols"] = COLS.map((c) => ({ wch: c.key === "descricao" ? 40 : c.key === "cliente_nome" ? 28 : 16 }));
  // moeda para coluna valor (índice 7)
  const valorCol = COLS.findIndex((c) => c.key === "valor");
  const startRow = 7; // depois cabeçalhos (linhas 1-6 + header linha 6 = índice 5). AOA é 0-indexed.
  for (let i = 0; i < rows.length; i++) {
    const addr = XLSX.utils.encode_cell({ r: startRow - 1 + i, c: valorCol });
    if (ws[addr]) ws[addr].z = 'R$ #,##0.00;[Red]-R$ #,##0.00';
  }
  // AutoFilter no cabeçalho
  const lastCol = XLSX.utils.encode_col(COLS.length - 1);
  ws["!autofilter"] = { ref: `A6:${lastCol}6` };
  XLSX.utils.book_append_sheet(wb, ws, "Composição");
  XLSX.writeFile(wb, filename(meta, "xlsx"));
}

export function exportComposicaoPDF(rows: ComposicaoRow[], meta: ComposicaoMeta) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(14);
  doc.text(meta.indicador, 14, 14);
  doc.setFontSize(10);
  doc.text(`Período: ${meta.periodoLabel}`, 14, 21);
  doc.text(
    `Registros: ${meta.totalRegistros}   •   Valor total: ${BRL(meta.valorTotal)}`,
    14,
    27,
  );
  doc.text(
    `Gerado em: ${now()}${meta.usuario ? `   •   Usuário: ${meta.usuario}` : ""}`,
    14,
    33,
  );
  autoTable(doc, {
    startY: 38,
    head: [COLS.map((c) => c.label)],
    body: rows.map((r) => COLS.map((c) => cell(r, c))),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [30, 41, 59] },
    columnStyles: { 7: { halign: "right" } },
    didDrawPage: (data) => {
      const page = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.text(
        `Página ${page}`,
        doc.internal.pageSize.getWidth() - 20,
        doc.internal.pageSize.getHeight() - 6,
      );
    },
  });
  doc.save(filename(meta, "pdf"));
}
