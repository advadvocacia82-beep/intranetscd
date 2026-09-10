// Módulo Formulários — captação de clientes novos.
// Regras puras (sem React/Supabase) para permitir teste unitário.

export type TipoCampo =
  | "texto"
  | "texto_longo"
  | "cpf"
  | "data"
  | "telefone"
  | "cidade"
  | "email"
  | "escolha_unica"
  | "escolha_multipla"
  | "sim_nao"
  | "anexo";

export const TIPOS_CAMPO: { valor: TipoCampo; label: string }[] = [
  { valor: "texto", label: "Texto curto" },
  { valor: "texto_longo", label: "Texto longo" },
  { valor: "cpf", label: "CPF" },
  { valor: "data", label: "Data" },
  { valor: "telefone", label: "Telefone" },
  { valor: "cidade", label: "Cidade" },
  { valor: "email", label: "E-mail" },
  { valor: "escolha_unica", label: "Escolha única" },
  { valor: "escolha_multipla", label: "Múltipla escolha" },
  { valor: "sim_nao", label: "Sim / Não" },
  { valor: "anexo", label: "Anexo (foto ou PDF)" },
];

export type StatusResposta =
  | "novo"
  | "em_analise"
  | "documentacao_incompleta"
  | "aprovado"
  | "convertido"
  | "arquivado";

export const STATUS_RESPOSTA: {
  valor: StatusResposta;
  label: string;
  classe: string;
}[] = [
  { valor: "novo", label: "Novo", classe: "bg-primary/10 text-primary border-primary/30" },
  { valor: "em_analise", label: "Em análise", classe: "bg-amber-500/10 text-amber-600 border-amber-500/30" },
  {
    valor: "documentacao_incompleta",
    label: "Documentação incompleta",
    classe: "bg-orange-500/10 text-orange-600 border-orange-500/30",
  },
  { valor: "aprovado", label: "Aprovado", classe: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30" },
  { valor: "convertido", label: "Convertido em cliente", classe: "bg-sky-500/10 text-sky-600 border-sky-500/30" },
  { valor: "arquivado", label: "Arquivado", classe: "bg-muted text-muted-foreground border-border" },
];

export function rotuloStatus(status: string): string {
  return STATUS_RESPOSTA.find((s) => s.valor === status)?.label ?? status;
}

export function classeStatus(status: string): string {
  return STATUS_RESPOSTA.find((s) => s.valor === status)?.classe ?? "bg-muted text-muted-foreground";
}

/** Transições permitidas do andamento do atendimento. */
export const TRANSICOES: Record<StatusResposta, StatusResposta[]> = {
  novo: ["em_analise", "documentacao_incompleta", "arquivado"],
  em_analise: ["documentacao_incompleta", "aprovado", "arquivado"],
  documentacao_incompleta: ["em_analise", "aprovado", "arquivado"],
  aprovado: ["convertido", "em_analise", "arquivado"],
  convertido: ["arquivado"],
  arquivado: ["em_analise"],
};

export function podeMudarStatus(de: string, para: string): boolean {
  if (de === para) return false;
  return (TRANSICOES[de as StatusResposta] ?? []).includes(para as StatusResposta);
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
  /** Chave do campo que controla a exibição (ex.: "area"). */
  condicao_chave?: string | null;
  /** Valores que fazem este campo aparecer. */
  condicao_valores: string[];
}

/** Um campo só é exibido quando sua condição casa com a resposta atual. */
export function campoVisivel(campo: CampoFormulario, respostas: Record<string, unknown>): boolean {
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
    .sort((a, b) => a.ordem - b.ordem)
    .filter((c) => campoVisivel(c, respostas));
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
 * Retorna um mapa chave → mensagem (vazio quando tudo está certo).
 */
export function validarRespostas(
  campos: CampoFormulario[],
  respostas: Record<string, unknown>,
  anexosPorCampo: Record<string, number> = {}
): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const campo of camposVisiveis(campos, respostas)) {
    const valor = respostas[campo.chave];

    if (campo.tipo === "anexo") {
      if (campo.obrigatorio && !(anexosPorCampo[campo.chave] > 0)) {
        erros[campo.chave] = "Envie pelo menos um arquivo.";
      }
      continue;
    }

    if (vazio(valor)) {
      if (campo.obrigatorio) erros[campo.chave] = "Campo obrigatório.";
      continue;
    }

    const texto = String(valor);
    if (campo.tipo === "cpf" && !cpfValido(texto)) erros[campo.chave] = "CPF inválido.";
    if (campo.tipo === "telefone" && !telefoneValido(texto)) erros[campo.chave] = "Telefone inválido.";
    if (campo.tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) {
      erros[campo.chave] = "E-mail inválido.";
    }
    if (campo.tipo === "data" && Number.isNaN(new Date(texto).getTime())) {
      erros[campo.chave] = "Data inválida.";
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
  if (arquivo.size <= 0) return `"${arquivo.name}": arquivo vazio.`;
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
  return `${window.location.origin}/f/${token}`;
}
