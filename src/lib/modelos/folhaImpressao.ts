/**
 * Fonte ÚNICA de renderização da folha do documento (menu Documentos > Modelos).
 *
 * O mesmo HTML/CSS serve para a prévia do sistema e para a impressão/PDF, então
 * o que aparece no editor A4 é exatamente o que sai no papel: timbre em sangria
 * na largura total, margens do modelo, fonte, recuos, alinhamentos, tabelas,
 * imagens e quebras de página. Nada é remontado nem redimensionado.
 */
import type { IdentidadeVisual } from "@/lib/papelTimbrado";
import { aplicarPlaceholders } from "@/lib/papelTimbrado";
import { padraoDoConfig, type MargensCm } from "@/lib/modelos/configDocumento";
import { cssConteudo as cssBase } from "@/lib/modelos/estiloDocumento";
import { LINK_WEBFONTS } from "@/lib/modelos/fontes";
import type { SaidaDocumento } from "@/lib/modelos/exportarDocumento";

export type ModoFolha = "previa" | "impressao";

const escapar = (t: string) => t.replace(/[<>&]/g, "");

function timbre(saida: SaidaDocumento) {
  const ident: IdentidadeVisual | null = saida.usarTimbrado ? saida.identidade ?? null : null;
  const cabecalho = saida.usarTimbrado
    ? saida.config?.cabecalho_html ?? ident?.cabecalho_html ?? ""
    : "";
  const rodape = saida.usarTimbrado ? saida.config?.rodape_html ?? ident?.rodape_html ?? "" : "";
  const aplicar = (html: string) => (ident && html ? aplicarPlaceholders(html, ident) : html);
  return { cabecalho: aplicar(cabecalho), rodape: aplicar(rodape) };
}

function paginaCm(orientacao: SaidaDocumento["orientacao"]) {
  return orientacao === "paisagem"
    ? { largura: 29.7, altura: 21 }
    : { largura: 21, altura: 29.7 };
}

/** CSS do conteúdo — vem da fonte única de tipografia (estiloDocumento.ts). */
function cssConteudo(
  fonte: string,
  tamanho: string,
  padrao: ReturnType<typeof padraoDoConfig>
) {
  return `${cssBase(".doc-conteudo", { fonte, tamanho, padrao })}
  .doc-conteudo .modelo-img-box { position: relative; display: block; max-width: 100%; margin: 0.4rem 0; }
  .doc-conteudo .modelo-img-box[data-alinhamento="center"] { margin-left: auto; margin-right: auto; width: fit-content; }
  .doc-conteudo .modelo-img-box[data-alinhamento="right"] { margin-left: auto; width: fit-content; }
  .doc-conteudo .modelo-img-box img { display: block; max-width: 100%; height: auto; }
  .doc-conteudo .modelo-img-alca { display: none !important; }

  /* Pílulas de variável e marcadores da interface não são parte do papel. */
  .doc-conteudo .var-pill,
  .doc-conteudo .var-vazia,
  .doc-conteudo .var-preenchida {
    background: transparent !important;
    color: inherit !important;
    border: 0 !important;
    padding: 0 !important;
    border-radius: 0 !important;
    font-family: inherit !important;
    font-size: inherit !important;
    font-weight: inherit !important;
  }
  /* O negrito estrutural do valor (<strong>) precisa sobreviver à regra acima. */
  .doc-conteudo .var-preenchida strong,
  .doc-conteudo .var-preenchida b { font-weight: 700 !important; }

  /* Quebra manual de página: some a linha guia, mantém a quebra real. */
  .doc-conteudo [data-quebra-pagina] {
    height: 0;
    margin: 0;
    border: 0;
    break-before: page;
    page-break-before: always;
  }
  .doc-conteudo [data-quebra-pagina]::after { content: none !important; }

  .doc-conteudo tr,
  .doc-conteudo img,
  .doc-conteudo table { break-inside: avoid; page-break-inside: avoid; }
  .doc-conteudo thead { display: table-header-group; }
  .doc-conteudo h1, .doc-conteudo h2, .doc-conteudo h3 { break-after: avoid; page-break-after: avoid; }`;
}


/**
 * Documento completo da folha.
 *
 * `modo="impressao"` usa paginação REAL do navegador: as margens do modelo vão
 * para `@page`, e timbre/rodapé são elementos fixos repetidos em toda página
 * (Chrome repete `position: fixed` em cada folha impressa). O corpo reserva a
 * altura medida do timbre, então o texto nunca fica por baixo dele.
 * `modo="previa"` mostra a mesma folha em fluxo contínuo na tela, com guias de
 * quebra a cada página.
 */
export function htmlFolha(saida: SaidaDocumento, modo: ModoFolha = "impressao"): string {
  const { html, titulo, margens, orientacao } = saida;
  const { cabecalho, rodape } = timbre(saida);
  const fonte = saida.config?.fonte_padrao || '"Times New Roman", Times, serif';
  const tamanho = saida.config?.tamanho_fonte || "12pt";
  const pagina = paginaCm(orientacao);
  const m: MargensCm = margens;
  const previa = modo === "previa";

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8" />
<title>${escapar(titulo || "Documento")}</title>
<link rel="stylesheet" href="${LINK_WEBFONTS}" />
<style>
  @page {
    size: ${orientacao === "paisagem" ? "A4 landscape" : "A4 portrait"};
    margin: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${previa ? "#e5e7eb" : "#ffffff"};
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  /* Timbre em sangria: largura total da folha, colado no topo/base. */
  .doc-timbre { width: 100%; margin: 0; padding: 0; }
  .doc-timbre > * { margin: 0; }
  .doc-timbre img { display: block; width: 100%; height: auto; max-width: none; }

  /* --------------------------- TELA (prévia) --------------------------- */
  @media screen {
    #print-document {
      width: ${pagina.largura}cm;
      min-height: ${pagina.altura}cm;
      margin: 16px auto;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      ${previa ? "box-shadow: 0 10px 30px -12px rgba(15,23,42,.35);" : ""}
    }
    .doc-corpo {
      flex: 1 1 auto;
      padding: ${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm;
      /* Guias de quebra: uma linha a cada folha. */
      background-image: repeating-linear-gradient(
        to bottom,
        transparent 0,
        transparent calc(${pagina.altura}cm - 1px),
        rgba(148,163,184,.55) calc(${pagina.altura}cm - 1px),
        rgba(148,163,184,.55) ${pagina.altura}cm
      );
    }
    .doc-timbre-base { margin-top: auto; }
  }

  /* ------------------------ IMPRESSÃO / PDF --------------------------- */
  @media print {
    html, body { background: #fff !important; }
    .no-print { display: none !important; }
    #print-document { width: auto; margin: 0; }

    /* Repetidos em TODA página, em sangria até a borda do papel. */
    .doc-timbre-topo,
    .doc-timbre-base {
      position: fixed;
      left: -${m.left}cm;
      width: ${pagina.largura}cm;
    }
    .doc-timbre-topo { top: -${m.top}cm; }
    .doc-timbre-base { bottom: -${m.bottom}cm; }

    /* Espaço reservado para o timbre (medido em tempo de execução). */
    .doc-corpo {
      padding-top: var(--altura-cabecalho, 0px);
      padding-bottom: var(--altura-rodape, 0px);
    }
  }
${cssConteudo(fonte, tamanho, padraoDoConfig(saida.config))}
</style></head>
<body>
  <div id="print-document">
    ${cabecalho ? `<div class="doc-timbre doc-timbre-topo">${cabecalho}</div>` : ""}
    <div class="doc-corpo"><div class="doc-conteudo">${html}</div></div>
    ${rodape ? `<div class="doc-timbre doc-timbre-base">${rodape}</div>` : ""}
  </div>
  <script>
    // Reserva a altura real do timbre para o corpo nunca ficar por baixo dele.
    (function () {
      function medir() {
        var raiz = document.documentElement;
        var cab = document.querySelector('.doc-timbre-topo');
        var rod = document.querySelector('.doc-timbre-base');
        raiz.style.setProperty('--altura-cabecalho', (cab ? cab.offsetHeight : 0) + 'px');
        raiz.style.setProperty('--altura-rodape', (rod ? rod.offsetHeight : 0) + 'px');
      }
      medir();
      window.addEventListener('load', medir);
      window.addEventListener('beforeprint', medir);
      if (window.matchMedia) {
        var mm = window.matchMedia('print');
        if (mm.addEventListener) mm.addEventListener('change', medir);
      }
    })();
  </script>
</body></html>`;
}


/** Espera fontes e imagens do documento do iframe antes de imprimir. */
export async function aguardarRecursos(doc: Document, tetoMs = 6000): Promise<void> {
  const pronto = (async () => {
    try {
      await (doc as Document & { fonts?: FontFaceSet }).fonts?.ready;
    } catch {
      /* navegador sem Font Loading API */
    }
    await Promise.all(
      [...doc.images].map((img) =>
        img.complete && img.naturalWidth
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            })
      )
    );
  })();
  await Promise.race([pronto, new Promise<void>((r) => window.setTimeout(r, tetoMs))]);
}
