const imageExtensions: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp",
  "image/gif": "gif", "image/bmp": "bmp", "image/avif": "avif",
  "image/heic": "heic", "image/heif": "heif", "image/tiff": "tiff",
};

export function resolveImageDownload(bytes: Uint8Array, contentType: string, url: string) {
  const starts = (...values: number[]) => values.every((v, i) => bytes[i] === v);
  let mime = contentType.split(";")[0].trim().toLowerCase();
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) mime = "image/png";
  else if (starts(0xff, 0xd8, 0xff)) mime = "image/jpeg";
  else if (starts(0x47, 0x49, 0x46, 0x38)) mime = "image/gif";
  else if (starts(0x52, 0x49, 0x46, 0x46) && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP") mime = "image/webp";
  else if (starts(0x25, 0x50, 0x44, 0x46) || starts(0x3c)) {
    throw new Error("O arquivo recebido não é uma imagem. Tente sincronizar a conversa novamente.");
  }
  let originalName = "";
  try { originalName = decodeURIComponent(new URL(url).pathname.split("/").pop() || ""); } catch { /* URL sem nome */ }
  const originalExtension = originalName.split(".").pop()?.toLowerCase();
  const knownOriginal = Object.entries(imageExtensions).find(([, ext]) => ext === originalExtension || (ext === "jpg" && originalExtension === "jpeg"));
  if (!imageExtensions[mime] && knownOriginal) mime = knownOriginal[0];
  const extension = imageExtensions[mime];
  if (!extension) throw new Error("Não foi possível identificar o formato da imagem. Tente sincronizar a conversa novamente.");
  const matchingExtension = originalExtension === extension || (extension === "jpg" && originalExtension === "jpeg");
  const name = matchingExtension ? originalName : `${originalName.replace(/\.[^.]+$/, "") || "imagem"}.${extension}`;
  return { mime, name: name.replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") };
}

export async function downloadWhatsAppImage(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Não foi possível baixar a imagem. Tente novamente.");
  const buffer = await response.arrayBuffer();
  if (!buffer.byteLength) throw new Error("A imagem recebida está vazia.");
  const { mime, name } = resolveImageDownload(new Uint8Array(buffer), response.headers.get("Content-Type") || "", url);
  const objectUrl = URL.createObjectURL(new Blob([buffer], { type: mime }));
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}