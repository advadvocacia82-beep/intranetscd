// Módulo Formulários — captação e triagem de clientes novos.
// Regras puras (sem React/Supabase) para permitir teste unitário.

export type TipoCampo =
  | "texto"
  | "texto_longo"
  | "cpf"
  | "data"
  | "telefone"
  | "cidade"
  | "email"
  | "valor"
  | "escolha_unica"
  | "escolha_multipla"
  | "sim_nao"
  | "sim_nao_naosei"
  | "foto"
  | "arquivo"
  | "anexo";

export const TIPOS_CAMPO: { valor: TipoCampo; label: string }[] = [
  { valor: "texto", label: "Texto curto" },
  { valor: "texto_longo", label: "Texto longo" },
  { valor: "telefone", label: "Telefone" },
  { valor: "cpf", label: "CPF" },
  { valor: "email", label: "E-mail" },
  { valor: "data", label: "Data" },
  { valor: "valor", label: "Valor em reais" },
  { valor: "cidade", label: "Cidade" },
  { valor: "escolha_unica", label: "Escolha única" },
  { valor: "escolha_multipla", label: "Múltipla escolha" },
  { valor: "sim_nao", label: "Sim ou Não" },
  { valor: "sim_nao_naosei", label: "Sim, Não ou Não sei" },
  { valor: "foto", label: "Envio de foto" },
  { valor: "arquivo", label: "Envio de arquivo" },
  { valor: "anexo", label: "Foto ou arquivo" },
];

/** Tipos que aceitam upload de documentos. */
export const TIPOS_ARQUIVO: TipoCampo[] = ["foto", "arquivo", "anexo"];

export function ehCampoArquivo(tipo: TipoCampo): boolean {
  return TIPOS_ARQUIVO.includes(tipo);
}

/** Tipos que podem controlar perguntas condicionais. */
export const TIPOS_CONDICAO: TipoCampo[] = [
  "escolha_unica",
  "escolha_multipla",
  "sim_nao",
  "sim_nao_naosei",
];

export type StatusResposta =
  | "novo"
  | "em_analise"
  | "aguardando_documentos"
  | "aprovado"
  | "convertido"
  | "nao_atendido"
  | "arquivado";

export const STATUS_RESPOSTA: {
  valor: StatusResposta;
  label: string;
  classe: string;
}[] = [
  { valor: "novo", label: "Novo", classe: "bg-primary/10 text-primary border-primary/30" },
  { valor: "em_analise", label: "Em análise", classe: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
  {
    valor: "aguardando_documentos",
    label: "Aguardando documentos",
    classe: "bg-orange-500/10 text-orange-600 border-orange-500/30",
  },
  {
    valor: "aprovado",
    label: "Aprovado para atendimento",
    classe: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  },
  { valor: "convertido", label: "Convertido em cliente", classe: "bg-sky-500/10 text-sky-600 border-sky-500/30" },
  {
    valor: "nao_atendido",
    label: "Não atendido",
    classe: "bg-destructive/10 text-destructive border-destructive/30",
  },
  { valor: "arquivado", label: "Arquivado", classe: "bg-muted text-muted-foreground border-border" },
];

/** Situação antiga que ainda pode existir em respostas já gravadas. */
const LEGADO: Record<string, StatusResposta> = {
  documentacao_incompleta: "aguardando_documentos",
};

function normalizar(status: string): StatusResposta {
  return (LEGADO[status] ?? status) as StatusResposta;
}

export function rotuloStatus(status: string): string {
  const alvo = normalizar(status);
  return STATUS_RESPOSTA.find((s) => s.valor === alvo)?.label ?? status;
}

export function classeStatus(status: string): string {
  const alvo = normalizar(status);
  return STATUS_RESPOSTA.find((s) => s.valor === alvo)?.classe ?? "bg-muted text-muted-foreground";
}

/** Transições permitidas do andamento do atendimento. */
export const TRANSICOES: Record<StatusResposta, StatusResposta[]> = {
  novo: ["em_analise", "aguardando_documentos", "nao_atendido", "arquivado"],
  em_analise: ["aguardando_documentos", "aprovado", "nao_atendido", "arquivado"],
  aguardando_documentos: ["em_analise", "aprovado", "nao_atendido", "arquivado"],
  aprovado: ["convertido", "em_analise", "nao_atendido", "arquivado"],
  convertido: ["arquivado"],
  nao_atendido: ["em_analise", "arquivado"],
  arquivado: ["em_analise"],
};

export function podeMudarStatus(de: string, para: string): boolean {
  const origem = normalizar(de);
  const destino = normalizar(para);
  if (origem === destino) return false;
  return (TRANSICOES[origem] ?? []).includes(destino);
}

export interface CampoFormulario {
  id?: string;
  chave: string;
  rotulo: string;
  tipo: TipoCampo;
  ajuda?: string | null;
  obrigatorio: boolean;
  ordem: number;
  opcoes: string[];
  /** Chave do campo que controla a exibição (ex.: "assunto"). */
  condicao_chave?: string | null;
  /** Valores que fazem este campo aparecer. */
  condicao_valores: string[];
  /** Etapa do formulário (1, 2, 3…). */
  etapa: number;
  /** Título amigável da etapa. */
  etapa_titulo?: string | null;
  /** Pergunta desativada continua salva, mas não aparece para o cliente. */
  ativo: boolean;
}

/** Completa um campo parcial com os padrões do módulo. */
export function normalizarCampo(c: Partial<CampoFormulario>): CampoFormulario {
  return {
    chave: c.chave ?? "",
    rotulo: c.rotulo ?? "",
    tipo: (c.tipo ?? "texto") as TipoCampo,
    ajuda: c.ajuda ?? null,
    obrigatorio: !!c.obrigatorio,
    ordem: c.ordem ?? 0,
    opcoes: Array.isArray(c.opcoes) ? c.opcoes : [],
    condicao_chave: c.condicao_chave ?? null,
    condicao_valores: Array.isArray(c.condicao_valores) ? c.condicao_valores : [],
    etapa: Number(c.etapa ?? 1) || 1,
    etapa_titulo: c.etapa_titulo ?? null,
    ativo: c.ativo === undefined ? true : !!c.ativo,
    ...(c.id ? { id: c.id } : {}),
  };
}

/** Um campo só é exibido quando sua condição casa com a resposta atual. */
export function campoVisivel(campo: CampoFormulario, respostas: Record<string, unknown>): boolean {
  if (campo.ativo === false) return false;
  if (!campo.condicao_chave || !campo.condicao_valores?.length) return true;
  const atual = respostas[campo.condicao_chave];
  const lista = Array.isArray(atual) ? atual.map(String) : [String(atual ?? "")];
  return campo.condicao_valores.some((v) => lista.includes(v));
}

export function camposVisiveis(
  campos: CampoFormulario[],
  respostas: Record<string, unknown>
): CampoFormulario[] {
  return [...campos]
    .sort((a, b) => (a.etapa ?? 1) - (b.etapa ?? 1) || a.ordem - b.ordem)
    .filter((c) => campoVisivel(c, respostas));
}

export interface EtapaFormulario {
  numero: number;
  titulo: string;
  campos: CampoFormulario[];
}

/** Agrupa os campos visíveis em etapas, na ordem em que serão exibidas. */
export function etapasVisiveis(
  campos: CampoFormulario[],
  respostas: Record<string, unknown>
): EtapaFormulario[] {
  const grupos = new Map<number, EtapaFormulario>();
  for (const campo of camposVisiveis(campos, respostas)) {
    const numero = Number(campo.etapa ?? 1) || 1;
    if (!grupos.has(numero)) {
      grupos.set(numero, { numero, titulo: campo.etapa_titulo || `Etapa ${numero}`, campos: [] });
    }
    const grupo = grupos.get(numero)!;
    if (!grupo.titulo && campo.etapa_titulo) grupo.titulo = campo.etapa_titulo;
    grupo.campos.push(campo);
  }
  return [...grupos.values()].sort((a, b) => a.numero - b.numero);
}

function vazio(valor: unknown): boolean {
  if (valor == null) return true;
  if (Array.isArray(valor)) return valor.length === 0;
  return String(valor).trim() === "";
}

export function cpfValido(valor: string): boolean {
  const d = (valor || "").replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (fim: number) => {
    let soma = 0;
    for (let i = 0; i < fim; i++) soma += Number(d[i]) * (fim + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function telefoneValido(valor: string): boolean {
  const d = (valor || "").replace(/\D/g, "");
  return d.length === 10 || d.length === 11;
}

/**
 * Valida as respostas contra os campos visíveis.
 * Quando `apenasCampos` é informado, valida somente aquelas chaves (uma etapa).
 * Retorna um mapa chave → mensagem (vazio quando tudo está certo).
 */
export function validarRespostas(
  campos: CampoFormulario[],
  respostas: Record<string, unknown>,
  anexosPorCampo: Record<string, number> = {},
  apenasCampos?: string[]
): Record<string, string> {
  const erros: Record<string, string> = {};
  const filtro = apenasCampos ? new Set(apenasCampos) : null;

  for (const campo of camposVisiveis(campos, respostas)) {
    if (filtro && !filtro.has(campo.chave)) continue;
    const valor = respostas[campo.chave];

    if (ehCampoArquivo(campo.tipo)) {
      if (campo.obrigatorio && !(anexosPorCampo[campo.chave] > 0)) {
        erros[campo.chave] = "Envie pelo menos um arquivo.";
      }
      continue;
    }

    if (vazio(valor)) {
      if (campo.obrigatorio) erros[campo.chave] = "Esta resposta é obrigatória.";
      continue;
    }

    const texto = String(valor);
    if (campo.tipo === "cpf" && !cpfValido(texto)) erros[campo.chave] = "CPF inválido.";
    if (campo.tipo === "telefone" && !telefoneValido(texto)) {
      erros[campo.chave] = "Telefone inválido. Use DDD + número.";
    }
    if (campo.tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) {
      erros[campo.chave] = "E-mail inválido.";
    }
    if (campo.tipo === "data" && Number.isNaN(new Date(texto).getTime())) {
      erros[campo.chave] = "Data inválida.";
    }
    if (campo.tipo === "valor" && !/\d/.test(texto)) {
      erros[campo.chave] = "Informe um valor em reais.";
    }
  }
  return erros;
}

export interface RegrasArquivo {
  formatos: string[];
  tamanhoMaxMb: number;
  maxArquivos: number;
}

export const REGRAS_PADRAO: RegrasArquivo = {
  formatos: ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"],
  tamanhoMaxMb: 15,
  maxArquivos: 15,
};

/** Valida um arquivo contra as regras configuradas. `null` = válido. */
export function validarArquivo(
  arquivo: { name: string; type: string; size: number },
  regras: RegrasArquivo
): string | null {
  const mime = (arquivo.type || "").toLowerCase();
  const permitido = regras.formatos.some((f) => {
    const alvo = f.toLowerCase();
    if (alvo.endsWith("/")) return mime.startsWith(alvo);
    return mime === alvo;
  });
  if (!permitido) return `"${arquivo.name}": formato não permitido.`;
  if (arquivo.size > regras.tamanhoMaxMb * 1024 * 1024) {
    return `"${arquivo.name}": maior que ${regras.tamanhoMaxMb} MB.`;
  }
  if (arquivo.size <= 0) return `"${arquivo.name}": arquivo vazio ou ilegível.`;
  return null;
}

export interface ArquivoResposta {
  id: string;
  nome: string;
  mime: string | null;
  tamanho: number | null;
  storage_path: string;
  drive_file_id: string | null;
  drive_folder_id: string | null;
  enviado_drive_em: string | null;
}

/**
 * Anti-duplicação do envio ao Drive: bloqueia arquivo já enviado antes
 * (mesmo arquivo) e nome já existente na pasta de destino.
 */
export function filtrarEnvioDrive(
  selecionados: ArquivoResposta[],
  nomesNaPasta: string[]
): { enviar: ArquivoResposta[]; duplicados: { nome: string; motivo: string }[] } {
  const existentes = new Set(nomesNaPasta.map((n) => n.trim().toLowerCase()));
  const enviar: ArquivoResposta[] = [];
  const duplicados: { nome: string; motivo: string }[] = [];

  for (const arq of selecionados) {
    if (arq.drive_file_id) {
      duplicados.push({ nome: arq.nome, motivo: "Já enviado ao Drive anteriormente" });
      continue;
    }
    if (existentes.has(arq.nome.trim().toLowerCase())) {
      duplicados.push({ nome: arq.nome, motivo: "Já existe arquivo com este nome na pasta" });
      continue;
    }
    existentes.add(arq.nome.trim().toLowerCase());
    enviar.push(arq);
  }
  return { enviar, duplicados };
}

export function formatarTamanho(bytes?: number | null): string {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/** Link público do formulário (token longo e aleatório). */
export function linkPublico(token: string): string {
  const base = String(import.meta.env.VITE_PUBLIC_APP_URL ?? "https://intranetscd.lovable.app")
    .trim()
    .replace(/\/+$/, "");
  const origem = base && !/id-preview--/i.test(base)
    ? base
    : "https://intranetscd.lovable.app";
  return `${origem}/f/${encodeURIComponent(token)}`;
}

/** Link vencido quando a data de validade já passou. */
export function linkVencido(expiraEm?: string | null): boolean {
  if (!expiraEm) return false;
  return new Date(expiraEm).getTime() < Date.now();
}

/** Máscara parcial para não expor CPF completo na tela. */
export function cpfParcial(valor?: string | null): string {
  const d = (valor || "").replace(/\D/g, "");
  if (d.length !== 11) return valor || "—";
  return `${d.slice(0, 3)}.***.**${d.slice(8, 9)}-${d.slice(9)}`;
}
