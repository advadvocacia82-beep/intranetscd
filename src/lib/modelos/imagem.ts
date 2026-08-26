/**
 * Imagens do editor de modelos.
 *
 * O arquivo escolhido pela usuária é reduzido no navegador e embutido no
 * próprio HTML como data URL. Assim a imagem sobrevive a salvar, reabrir,
 * baixar .docx, baixar .pdf e imprimir sem depender de link externo que pode
 * expirar ou exigir sessão.
 */

export const TIPOS_IMAGEM_ACEITOS = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
export const ACCEPT_IMAGEM = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

const LARGURA_MAXIMA = 1400;
const LIMITE_BYTES = 12 * 1024 * 1024;

export function imagemAceita(arquivo: File): boolean {
  if (TIPOS_IMAGEM_ACEITOS.includes(arquivo.type.toLowerCase())) return true;
  return /\.(png|jpe?g|webp)$/i.test(arquivo.name);
}

function carregarImagem(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    img.src = url;
  });
}

function lerComoDataUrl(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result ?? ""));
    leitor.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    leitor.readAsDataURL(arquivo);
  });
}

export interface ImagemPreparada {
  src: string;
  largura: number;
  altura: number;
}

/** Lê o arquivo, reduz para no máximo 1400px de largura e devolve data URL. */
export async function prepararImagem(arquivo: File): Promise<ImagemPreparada> {
  if (!imagemAceita(arquivo)) {
    throw new Error("Formato não aceito. Use PNG, JPG, JPEG ou WEBP.");
  }
  if (arquivo.size > LIMITE_BYTES) {
    throw new Error("Imagem muito grande (limite de 12 MB).");
  }

  const original = await lerComoDataUrl(arquivo);
  const img = await carregarImagem(original);

  const escala = img.naturalWidth > LARGURA_MAXIMA ? LARGURA_MAXIMA / img.naturalWidth : 1;
  const largura = Math.max(1, Math.round(img.naturalWidth * escala));
  const altura = Math.max(1, Math.round(img.naturalHeight * escala));

  // PNG mantém transparência; o resto vai para JPEG (arquivo bem menor).
  const transparente = /png/i.test(arquivo.type) || /\.png$/i.test(arquivo.name);
  if (escala === 1 && transparente) {
    return { src: original, largura, altura };
  }

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { src: original, largura, altura };
  if (!transparente) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, largura, altura);
  }
  ctx.drawImage(img, 0, 0, largura, altura);

  const src = transparente ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
  return { src, largura, altura };
}

/** Largura sugerida na folha (px de tela), limitada à área útil. */
export function larguraInicialNaFolha(largura: number): number {
  return Math.min(largura, 620);
}
