// Regras das respostas rápidas do WhatsApp ("/" no chat).

export type TipoResposta = "texto" | "audio" | "imagem" | "arquivo";

export interface EtapaResposta {
  id: string;
  setor: string;
  nome: string;
  ordem: number;
}

export interface RespostaRapida {
  id: string;
  setor: string;
  etapa_id: string | null;
  codigo: string;
  titulo: string | null;
  tipo: TipoResposta;
  conteudo: string;
  arquivo_path: string | null;
  arquivo_nome: string | null;
  arquivo_mime: string | null;
  ordem: number;
  ativo: boolean;
  usos?: number;
}

export interface Variaveis {
  nome?: string | null;
  atendente?: string | null;
}

const norm = (v: unknown) =>
  String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const capitalizar = (p: string) => (p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : "");

/** Nome "de gente": ignora telefone/número que às vezes vem como nome do contato. */
function nomeLimpo(v: string | null | undefined): string {
  const s = String(v ?? "").trim();
  if (!s || /^[\d\s()+-]+$/.test(s)) return "";
  return s;
}

/** Troca {nome}, {primeiro_nome} e {atendente}. Sem nome conhecido, some sem deixar "{nome}" no texto. */
export function preencherVariaveis(texto: string, v: Variaveis): string {
  const nome = nomeLimpo(v.nome);
  const primeiro = capitalizar(nome.split(/\s+/)[0] || "");
  const atendente = capitalizar(String(v.atendente ?? "").trim().split(/\s+/)[0] || "");
  return texto
    .replace(/\{\s*primeiro_nome\s*\}/gi, primeiro)
    .replace(/\{\s*nome\s*\}/gi, nome ? nome.split(/\s+/).map(capitalizar).join(" ") : "")
    .replace(/\{\s*atendente\s*\}/gi, atendente)
    // "Olá, !" quando faltou o nome → "Olá!"
    .replace(/\s+([,!.?])/g, "$1")
    .replace(/,\s*([!.?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** O campo está no modo "/": só a barra e um código, sem espaço. Devolve o termo buscado (sem a barra). */
export function termoDaBarra(rascunho: string): string | null {
  const m = rascunho.match(/^\/([^\s/]*)$/);
  return m ? m[1] : null;
}

/** Código normalizado para gravar: sem a barra, sem espaços, maiúsculas. */
export function normalizarCodigo(v: string): string {
  return String(v ?? "").trim().replace(/^\/+/, "").replace(/\s+/g, "-").toUpperCase();
}

export const codigoValido = (v: string) => /^[A-Za-z0-9._-]{1,40}$/.test(v);

/** Ordena pela etapa (ordem do funil) e depois pela ordem dentro da etapa; sem etapa vai por último. */
export function ordenarRespostas(lista: RespostaRapida[], etapas: EtapaResposta[]): RespostaRapida[] {
  const ordemEtapa = new Map(etapas.map((e) => [e.id, e.ordem]));
  const pos = (r: RespostaRapida) => (r.etapa_id && ordemEtapa.has(r.etapa_id) ? ordemEtapa.get(r.etapa_id)! : Number.MAX_SAFE_INTEGER);
  return [...lista].sort((a, b) => pos(a) - pos(b) || a.ordem - b.ordem || a.codigo.localeCompare(b.codigo, "pt-BR"));
}

/** Busca pelo código (começo vale mais), título ou texto, ignorando acentos. Só as ativas. */
export function filtrarRespostas(lista: RespostaRapida[], etapas: EtapaResposta[], termo: string): RespostaRapida[] {
  const ativas = ordenarRespostas(lista.filter((r) => r.ativo), etapas);
  const q = norm(termo);
  if (!q) return ativas;
  const comPeso = ativas
    .map((r) => {
      const cod = norm(r.codigo);
      const peso = cod.startsWith(q) ? 0 : cod.includes(q) ? 1
        : norm(r.titulo).includes(q) ? 2
        : norm(r.conteudo).includes(q) ? 3 : -1;
      return { r, peso };
    })
    .filter((x) => x.peso >= 0);
  // estável: dentro do mesmo peso, mantém a ordem do funil
  return comPeso.sort((a, b) => a.peso - b.peso).map((x) => x.r);
}

/** Tipo de envio no WhatsApp a partir do tipo da resposta / mime do arquivo. */
export function tipoDeEnvio(r: Pick<RespostaRapida, "tipo" | "arquivo_mime">): "text" | "audio" | "image" | "video" | "document" {
  if (r.tipo === "texto") return "text";
  if (r.tipo === "audio") return "audio";
  if (r.tipo === "imagem") return "image";
  const mime = String(r.arquivo_mime ?? "");
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return "document";
}

export function tipoPorArquivo(mime: string): TipoResposta {
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "imagem";
  return "arquivo";
}
