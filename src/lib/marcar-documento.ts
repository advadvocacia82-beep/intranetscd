import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import { abrirPdfEditavel } from '@/lib/pdf-abrir';
import { canvasParaBlob, escalaSegura } from '@/lib/canvas-seguro';
import QRCode from 'qrcode';

export type Intensidade = 'discreta' | 'ostensiva';

export interface MarcacaoInput {
  cliente: string;
  cpf: string; // com ou sem máscara
  data: string; // yyyy-mm-dd
  intensidade: Intensidade;
  observacao?: string;
}

export interface MarcacaoResultado {
  nome: string;
  blob: Blob;
  hashOriginal: string;
  hashMarcado: string;
  codigo: string;
  url: string;
}

const BASE_VERIFICACAO = 'https://intranetscd.lovable.app/verificar';
const ESCRITORIO = 'ScD Advocacia';

// A4 retrato e paisagem, em pontos
const A4_CURTO = 595.28;
const A4_LONGO = 841.89;
const MARGEM = 42.52; // 1,5 cm

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const isHeic = (f: File) =>
  /\.(heic|heif)$/i.test(f.name) || f.type === 'image/heic' || f.type === 'image/heif';

/** SHA-256 (hex) do arquivo, calculado antes de qualquer transformação. */
export async function sha256(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Código curto, aleatório e não sequencial (12 chars alfanuméricos). */
export function gerarCodigo(): string {
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alfabeto[b % alfabeto.length]).join('');
}

export function iniciaisDe(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 1 || /^[A-Za-zÀ-ÿ]$/.test(p))
    .map((p) => `${p[0].toLocaleUpperCase('pt-BR')}.`)
    .join(' ');
}

export function formatarData(iso: string): string {
  const [y, m, d] = iso.split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

const digitos = (v: string) => (v || '').replace(/\D/g, '');

export function formatarCpf(v: string): string {
  const d = digitos(v).slice(0, 11);
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d;
}

/** CPF mascarado para exibição pública: ***.456.789-** */
export function mascararCpf(v: string): string {
  const d = digitos(v);
  if (d.length !== 11) return '***.***.***-**';
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function textoMarca(input: MarcacaoInput): string {
  const partes = [
    `Documento de ${input.cliente.trim().toLocaleUpperCase('pt-BR')}`,
    `CPF ${formatarCpf(input.cpf)}`,
    `juntado por ${ESCRITORIO} em ${formatarData(input.data)}`,
  ];
  if (input.observacao?.trim()) partes.push(input.observacao.trim());
  return partes.join(' — ');
}

/** Remove caracteres fora do WinAnsi (Helvetica padrão do pdf-lib). */
function sanitize(texto: string): string {
  return texto.replace(/[^\x20-\x7E\u00A0-\u00FF—–]/g, '?').replace(/[—–]/g, '-');
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível ler a imagem'));
    img.src = url;
  });
}

async function toJpeg(file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  let atual: Blob = file;
  if (isHeic(file)) {
    const heic2any = (await import('heic2any')).default as (o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]>;
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    atual = Array.isArray(out) ? out[0] : out;
  }
  const url = URL.createObjectURL(atual);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    const s = escalaSegura(img.naturalWidth, img.naturalHeight, 1); // limite do aparelho
    canvas.width = Math.max(1, Math.round(img.naturalWidth * s));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * s));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob: Blob = await canvasParaBlob(canvas, 'image/jpeg', 0.92);
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Gera o PDF marcado: marca d'água diagonal em ladrilho em toda a área útil,
 * faixa de rodapé com hash e QR code de verificação no canto inferior direito.
 * Imagens são reduzidas para caber inteiras em A4 (margem de 1,5 cm + faixa de rodapé).
 * Todo o processamento acontece no navegador.
 */
export async function marcarDocumento(
  file: File,
  input: MarcacaoInput,
  codigo: string,
  hashOriginal: string,
): Promise<{ blob: Blob; nome: string; url: string }> {
  const urlVerificacao = `${BASE_VERIFICACAO}/${codigo}`;

  let pdf: PDFDocument;
  if (isPdf(file)) {
    pdf = await abrirPdfEditavel(new Uint8Array(await file.arrayBuffer()));
  } else {
    pdf = await PDFDocument.create();
    const { bytes, width: iw, height: ih } = await toJpeg(file);
    const jpg = await pdf.embedJpg(bytes);

    // Paisagem quando a imagem é claramente horizontal
    const paisagem = iw / ih > 1.15;
    const pw = paisagem ? A4_LONGO : A4_CURTO;
    const ph = paisagem ? A4_CURTO : A4_LONGO;

    // Faixa reservada no rodapé (identificação + QR), acima da margem inferior
    const reservaRodape = 96;
    const dispW = pw - MARGEM * 2;
    const dispH = ph - MARGEM * 2 - reservaRodape;

    const escala = Math.min(dispW / iw, dispH / ih, 1);
    const w = iw * escala;
    const h = ih * escala;

    const page = pdf.addPage([pw, ph]);
    page.drawImage(jpg, {
      x: (pw - w) / 2,
      y: MARGEM + reservaRodape + (dispH - h) / 2,
      width: w,
      height: h,
    });
  }

  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const qrDataUrl = await QRCode.toDataURL(urlVerificacao, { margin: 0, width: 256 });
  const qrBytes = Uint8Array.from(atob(qrDataUrl.split(',')[1]), (c) => c.charCodeAt(0));
  const qrImage = await pdf.embedPng(qrBytes);

  const ostensiva = input.intensidade === 'ostensiva';
  const marca = sanitize(textoMarca(input));
  const rodape = sanitize(
    [
      ESCRITORIO,
      input.cliente.trim(),
      `CPF ${formatarCpf(input.cpf)}`,
      formatarData(input.data),
      `SHA-256: ${hashOriginal.slice(0, 16)}`,
      `Verifique: ${urlVerificacao}`,
    ].join('  |  '),
  );

  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize();
    const escala = Math.min(width, height) / 595; // referência A4
    const fontSize = Math.max(7, (ostensiva ? 16 : 11) * Math.max(escala, 0.6));
    const opacity = ostensiva ? 0.25 : 0.09;
    const textWidth = font.widthOfTextAtSize(marca, fontSize);

    // Ladrilho diagonal cobrindo toda a área útil da página
    const stepX = textWidth * 0.55 + fontSize * 2;
    const stepY = fontSize * (ostensiva ? 6 : 5);
    for (let y = -height; y < height * 2; y += stepY) {
      for (let x = -width; x < width * 2; x += stepX) {
        // Passe claro por baixo, para a marca permanecer perceptível também
        // sobre áreas escuras do documento
        page.drawText(marca, {
          x: x + fontSize * 0.08,
          y: y - fontSize * 0.08,
          size: fontSize,
          font,
          color: rgb(1, 1, 1),
          opacity,
          rotate: degrees(45),
        });
        page.drawText(marca, {
          x,
          y,
          size: fontSize,
          font,
          color: ostensiva ? rgb(0.3, 0.3, 0.3) : rgb(0.45, 0.45, 0.45),
          opacity,
          rotate: degrees(45),
        });
      }
    }


    // Faixa de rodapé — fonte ajustada para caber em uma única linha
    const qrLargura = Math.min(Math.max(38, width * 0.09), 78);
    const dispRodape = Math.max(60, width - 24);
    const larguraUnit = bold.widthOfTextAtSize(rodape, 10) / 10;
    const rodapeSize = Math.max(4.2, Math.min(7 * Math.max(escala, 0.7), dispRodape / larguraUnit));
    const faixaAltura = Math.max(rodapeSize * 2.6, 12);
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height: faixaAltura,
      color: rgb(1, 1, 1),
      opacity: 0.82,
    });
    page.drawText(rodape, {
      x: 8,
      y: faixaAltura / 2 - rodapeSize / 2 + 1,
      size: rodapeSize,
      font: bold,
      color: rgb(0.2, 0.2, 0.2),
      opacity: 0.9,
    });

    // QR code no canto inferior direito, acima da faixa
    const qrSize = qrLargura;
    page.drawRectangle({
      x: width - qrSize - 10,
      y: faixaAltura + 4,
      width: qrSize,
      height: qrSize,
      color: rgb(1, 1, 1),
      opacity: 0.9,
    });
    page.drawImage(qrImage, {
      x: width - qrSize - 10,
      y: faixaAltura + 4,
      width: qrSize,
      height: qrSize,
      opacity: 0.95,
    });
  }

  const bytes = await pdf.save();
  const nome = `${file.name.replace(/\.[^.]+$/, '')}_marcado.pdf`;
  return { blob: new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }), nome, url: urlVerificacao };
}
