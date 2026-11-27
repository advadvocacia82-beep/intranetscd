import { escalaSegura } from '@/lib/canvas-seguro';
/** Recorte/rotação de imagens usado pelo RotaDoc. */
export function applyCrop(file: File, cxP: number, cyP: number, cwP: number, chP: number, rotation: number): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = img;
      const cx = Math.round((cxP / 100) * width);
      const cy = Math.round((cyP / 100) * height);
      const cw = Math.round((cwP / 100) * width);
      const ch = Math.round((chP / 100) * height);
      // Saída limitada ao tamanho que o aparelho aguenta (fotos de 48 MP travavam a aba).
      const s = escalaSegura(cw, ch, 1);
      const ow = Math.max(1, Math.round(cw * s)), oh = Math.max(1, Math.round(ch * s));
      if (rotation === 90 || rotation === 270) { canvas.width = oh; canvas.height = ow; }
      else { canvas.width = ow; canvas.height = oh; }
      if (!ctx) { reject(new Error('canvas')); return; }
      ctx.save();
      if (rotation === 90) { ctx.translate(canvas.width, 0); ctx.rotate(Math.PI / 2); }
      else if (rotation === 180) { ctx.translate(canvas.width, canvas.height); ctx.rotate(Math.PI); }
      else if (rotation === 270) { ctx.translate(0, canvas.height); ctx.rotate(3 * Math.PI / 2); }
      ctx.drawImage(img, cx, cy, cw, ch, 0, 0, ow, oh);
      ctx.restore();
      canvas.toBlob((blob) => {
        if (blob) resolve(new File([blob], file.name, { type: 'image/jpeg' }));
        else reject(new Error('blob'));
      }, 'image/jpeg', 0.92);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
    img.src = url;
  });
}
