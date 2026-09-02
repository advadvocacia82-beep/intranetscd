import { useEffect } from "react";
import { cssConteudo } from "@/lib/modelos/estiloDocumento";
import type { PadraoEscritorio } from "@/lib/modelos/estiloDocumento";
import { garantirWebfontes } from "@/lib/modelos/fontes";

const ID = "modelo-estilo-documento";

/**
 * Injeta a tipografia do documento no editor a partir da MESMA fonte usada na
 * prévia, na impressão e no .docx (`estiloDocumento.ts`). Sem isso, os números
 * ficariam escritos duas vezes (index.css + gerador de folha) e divergiriam.
 */
export function EstiloDocumentoCss({
  fonte,
  tamanho,
  padrao,
}: {
  fonte?: string;
  tamanho?: string;
  /** Padrão do escritório (alinhamento/entrelinha/espaços/recuo). */
  padrao?: PadraoEscritorio;
}) {
  useEffect(() => {
    // Substitutas metricamente compatíveis (Calibri/Cambria/Garamond).
    garantirWebfontes();
    let tag = document.getElementById(ID) as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement("style");
      tag.id = ID;
      document.head.appendChild(tag);
    }
    tag.textContent = cssConteudo(".modelo-editor-prose", { fonte, tamanho, padrao });
  }, [fonte, tamanho, padrao]);

  return null;
}

export default EstiloDocumentoCss;
