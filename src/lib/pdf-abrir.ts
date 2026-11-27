/**
 * Abertura ÚNICA de PDF para edição estrutural (juntar, dividir, editar, marcar).
 *
 * - PDF normal: abre direto.
 * - PDF que abre sem senha mas tem restrição de permissões (senha só de proprietário, comum em tribunais
 *   e bancos): decifra com a senha de abertura vazia e devolve o documento já legível.
 * - PDF que exige senha para abrir: recusa com mensagem clara. Antes, `ignoreEncryption: true` sem checar
 *   gerava arquivos com páginas em branco/ilegíveis sem nenhum aviso.
 */
import { PDFDocument } from "@cantoo/pdf-lib";

export const ERRO_PDF_SENHA =
  "Este PDF está protegido por senha. Use a ferramenta “Proteger / remover senha” do RotaDoc para desbloquear antes.";

const criptografado = (d: PDFDocument) => (d as unknown as { isEncrypted?: boolean }).isEncrypted === true;

export async function abrirPdfEditavel(bytes: ArrayBuffer | Uint8Array): Promise<PDFDocument> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  if (!criptografado(doc)) return doc;
  try {
    const aberto = await PDFDocument.load(bytes, { password: "" });
    if (!criptografado(aberto)) return aberto;
  } catch {
    /* exige senha de abertura */
  }
  throw new Error(ERRO_PDF_SENHA);
}
