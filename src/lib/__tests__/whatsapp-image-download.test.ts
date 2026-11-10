import { describe, expect, it } from "vitest";
import { resolveImageDownload } from "../whatsapp-image-download";

describe("downloads de imagens WhatsApp", () => {
  it("salva bytes PNG como PNG mesmo quando o servidor informa PDF", () => {
    expect(resolveImageDownload(new Uint8Array([137,80,78,71,13,10,26,10]), "application/pdf", "https://media.test/foto.pdf"))
      .toEqual({ mime: "image/png", name: "foto.png" });
  });
  it("preserva JPEG original", () => {
    expect(resolveImageDownload(new Uint8Array([255,216,255]), "application/octet-stream", "https://media.test/foto.jpeg?token=temporary"))
      .toEqual({ mime: "image/jpeg", name: "foto.jpeg" });
  });
  it("preserva WebP sem conversão", () => {
    expect(resolveImageDownload(new TextEncoder().encode("RIFF0000WEBP"), "application/pdf", "https://media.test/imagem"))
      .toEqual({ mime: "image/webp", name: "imagem.webp" });
  });
  it("não disfarça um PDF real como imagem", () => {
    expect(() => resolveImageDownload(new TextEncoder().encode("%PDF-1.7"), "image/png", "https://media.test/foto.png")).toThrow();
  });
});