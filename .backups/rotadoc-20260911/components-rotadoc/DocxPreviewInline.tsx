import { useEffect, useRef, useState } from "react";
import { Loader2, FileWarning } from "lucide-react";

/** Prévia fiel de um .docx renderizada dentro da própria tela da ferramenta. */
export function DocxPreviewInline({ blob, altura = "h-[520px]" }: { blob: Blob; altura?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    let cancelado = false;
    setCarregando(true);
    setErro(false);
    (async () => {
      try {
        const { renderAsync } = await import("docx-preview");
        if (cancelado || !ref.current) return;
        ref.current.innerHTML = "";
        await renderAsync(blob, ref.current, undefined, {
          className: "docx", inWrapper: true, breakPages: true,
        });
      } catch {
        if (!cancelado) setErro(true);
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();
    return () => { cancelado = true; };
  }, [blob]);

  return (
    <div className={`rounded-2xl border bg-muted/30 overflow-auto ${altura}`}>
      {carregando && (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Montando a prévia do Word…
        </div>
      )}
      {erro && (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <FileWarning className="h-7 w-7 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Não foi possível montar esta prévia. Baixe para conferir.</p>
        </div>
      )}
      <div ref={ref} className="mx-auto p-3" />
    </div>
  );
}
