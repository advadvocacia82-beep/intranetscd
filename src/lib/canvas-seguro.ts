/**
 * Limite de tamanho de canvas para não travar a aba (sobretudo no iPhone/Android).
 *
 * O Safari/iOS recusa canvas acima de ~16,7 milhões de pixels: `toBlob` devolve null e o botão "não faz nada";
 * no Android/desktop uma foto de 48 MP ou uma página A3 em escala alta consome centenas de MB e derruba a aba.
 */
export const MAX_CANVAS_PX = 16_000_000;
export const MAX_CANVAS_LADO = 8192;

/** Maior escala ≤ `desejada` que mantém (w·s)×(h·s) dentro dos limites. */
export function escalaSegura(w: number, h: number, desejada = 1): number {
  if (!(w > 0) || !(h > 0)) return desejada;
  const porArea = Math.sqrt(MAX_CANVAS_PX / (w * h));
  const porLado = MAX_CANVAS_LADO / Math.max(w, h);
  return Math.max(0.01, Math.min(desejada, porArea, porLado));
}

/** toBlob que falha com mensagem clara em vez de devolver null em silêncio. */
export function canvasParaBlob(canvas: HTMLCanvasElement, tipo = "image/jpeg", qualidade = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("A imagem é grande demais para este aparelho. Tente uma foto menor ou outro navegador."));
    }, tipo, qualidade);
  });
}
