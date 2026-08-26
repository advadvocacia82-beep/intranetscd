import { FileText } from "lucide-react";
import { limparHtmlParaPreview } from "@/lib/modelos/texto";

interface Props {
  conteudo: string;
}

/**
 * Miniatura da primeira página do modelo: renderiza o HTML numa folha de
 * 794px (A4 a 96dpi) reduzida em escala, com degradê branco no rodapé.
 */
export default function TemplateMiniatura({ conteudo }: Props) {
  const vazio = !conteudo || !conteudo.replace(/<[^>]*>/g, "").trim();

  if (vazio) {
    return (
      <div className="relative h-[190px] overflow-hidden rounded-t-xl bg-muted/40 flex items-center justify-center">
        <FileText className="text-muted-foreground/50" size={32} />
      </div>
    );
  }

  return (
    <div className="relative h-[190px] overflow-hidden rounded-t-xl bg-white">
      <div
        aria-hidden
        className="origin-top-left pointer-events-none select-none px-10 py-8 text-[13px] leading-snug text-neutral-800 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:text-base [&_h2]:font-semibold [&_p]:mb-2 [&_table]:w-full [&_td]:border [&_td]:border-neutral-300 [&_td]:p-1 [&_img]:max-w-full"
        style={{ width: 794, transform: "scale(0.34)" }}
        dangerouslySetInnerHTML={{ __html: limparHtmlParaPreview(conteudo) }}
      />
      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white to-transparent" />
    </div>
  );
}
