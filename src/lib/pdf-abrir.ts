/**
 * Abertura ÚNICA de PDF para edição estrutural (juntar, dividir, editar, marcar).
 *
 * - PDF normal: abre direto.
 * - PDF que abre sem senha mas tem restrição de permissões (senha só de proprietário, comum em tribunais
 *   e bancos): decifra com a senha de abertura vazia e devolve o documento já legível.
 * - PDF que exige senha para abrir: recusa com mensagem clara. Antes, `ignoreEncryption: true` sem checar
 *   gerava arquivos com páginas em branco/ilegíveis sem nenhum aviso.
 */
import { PDFDict, PDFDocument, PDFName, PDFNumber } from "@cantoo/pdf-lib";

export const ERRO_PDF_SENHA =
  "Este PDF está protegido por senha. Use a ferramenta “Proteger / remover senha” do RotaDoc para desbloquear antes.";

export const ERRO_PDF_INCOMPLETO =
  "O PDF está incompleto ou corrompido (faltam páginas). Baixe o arquivo de novo e tente outra vez.";

/**
 * A biblioteca reconstrói o que consegue de um PDF truncado SEM dar erro (ex.: 50 páginas viram 19).
 * O catálogo ainda declara o total original: se não bater com o que foi lido, o arquivo está incompleto.
 */
export function verificarIntegridade(doc: PDFDocument): void {
  let declaradas: number | undefined;
  try {
    const pages = doc.catalog.lookup(PDFName.of("Pages"), PDFDict);
    const c = pages.get(PDFName.of("Count"));
    declaradas = c instanceof PDFNumber ? c.asNumber() : undefined;
  } catch {
    declaradas = undefined;
  }
  if (declaradas !== undefined && declaradas > 0 && declaradas !== doc.getPageCount()) {
    throw new Error(ERRO_PDF_INCOMPLETO);
  }
}

const criptografado = (d: PDFDocument) => (d as unknown as { isEncrypted?: boolean }).isEncrypted === true;

export async function abrirPdfEditavel(bytes: ArrayBuffer | Uint8Array): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (!criptografado(doc)) {
    verificarIntegridade(doc);
    return doc;
  }
  try {
    const aberto = await PDFDocument.load(bytes, { password: "" });
    if (!criptografado(aberto)) {
      verificarIntegridade(aberto);
      return aberto;
    }
  } catch {
    /* exige senha de abertura */
  }
  throw new Error(ERRO_PDF_SENHA);
}
