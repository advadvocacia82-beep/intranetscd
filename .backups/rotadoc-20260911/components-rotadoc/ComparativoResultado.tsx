import { ArrowRight } from "lucide-react";
import { PdfPreview } from "@/components/rotadoc/PdfPreview";
import { DocxPreviewInline } from "@/components/rotadoc/DocxPreviewInline";
import { formatarBytes } from "@/lib/rotadoc-ops";

const ext = (nome: string) => (nome.split(".").pop() ?? "").toLowerCase();

function Painel({ nome, blob, altura }: { nome: string; blob: Blob; altura: string }) {
  const tipo = ext(nome);
  if (tipo === "docx" || tipo === "doc") return <DocxPreviewInline blob={blob} altura={altura} />;
  if (tipo === "zip") {
    return (
      <div className={`rounded-2xl border bg-muted/30 flex items-center justify-center text-sm text-muted-foreground ${altura}`}>
        Pacote ZIP com {formatarBytes(blob.size)} — baixe para conferir os arquivos.
      </div>
    );
  }
  return <PdfPreview arquivo={blob} compacto altura={altura} />;
}

/**
 * Comparação obrigatória "Antes → Resultado" exibida após o processamento,
 * para o usuário conferir antes de baixar.
 */
export function ComparativoResultado({
  original, resultadoNome, resultadoBlob, altura = "h-[440px]",
}: {
  original: File | null;
  resultadoNome: string;
  resultadoBlob: Blob;
  altura?: string;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto_1fr] items-center">
      <div className="space-y-2 min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Antes</p>
        {original ? (
          <Painel nome={original.name} blob={original} altura={altura} />
        ) : (
          <div className={`rounded-2xl border bg-muted/30 flex items-center justify-center text-sm text-muted-foreground ${altura}`}>
            Vários arquivos de entrada
          </div>
        )}
      </div>
      <ArrowRight className="hidden lg:block h-5 w-5 text-muted-foreground" />
      <div className="space-y-2 min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-emerald-600">Resultado</p>
        <Painel nome={resultadoNome} blob={resultadoBlob} altura={altura} />
      </div>
    </div>
  );
}
