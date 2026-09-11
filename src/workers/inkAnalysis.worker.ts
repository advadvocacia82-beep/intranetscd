/**
 * RotaDoc — análise de tinta da página fora da thread principal.
 *
 * PROBLEMA CORRIGIDO: percorrer ~3 milhões de pixels por página A4 na thread
 * principal congelava a aba em arquivos grandes. Agora o pixel a pixel roda
 * neste Web Worker e a interface continua respondendo (progresso e cancelar).
 */
export interface PedidoTinta {
  buffer: ArrayBuffer;
  width: number;
  height: number;
  limite: number;
}

export interface RespostaTinta {
  tinta: Uint8Array;
  primeira: Int32Array;
  ultima: Int32Array;
}

self.onmessage = (ev: MessageEvent<PedidoTinta>) => {
  const { buffer, width, height, limite } = ev.data;
  const dados = new Uint8ClampedArray(buffer);
  const tinta = new Uint8Array(height);
  const primeira = new Int32Array(height).fill(-1);
  const ultima = new Int32Array(height).fill(-1);

  for (let y = 0; y < height; y++) {
    const inicioLinha = y * width * 4;
    for (let x = 0; x < width; x++) {
      const i = inicioLinha + x * 4;
      const lum = 0.299 * dados[i] + 0.587 * dados[i + 1] + 0.114 * dados[i + 2];
      if (lum < limite) {
        tinta[y] = 1;
        if (primeira[y] < 0) primeira[y] = x;
        ultima[y] = x;
      }
    }
  }

  (self as unknown as { postMessage: (m: RespostaTinta, t: Transferable[]) => void }).postMessage(
    { tinta, primeira, ultima },
    [tinta.buffer, primeira.buffer, ultima.buffer],
  );
};
