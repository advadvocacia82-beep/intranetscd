// Parser de número CNJ — Formato: NNNNNNN-DD.AAAA.J.TR.OOOO
// J = segmento de justiça, TR = tribunal/UF

const TRIBUNAL_MAP: Record<string, Record<string, { sigla: string; endpoint: string }>> = {
  // Justiça Estadual (8)
  "8": {
    "01": { sigla: "TJAC", endpoint: "api_publica_tjac" },
    "02": { sigla: "TJAL", endpoint: "api_publica_tjal" },
    "03": { sigla: "TJAP", endpoint: "api_publica_tjap" },
    "04": { sigla: "TJAM", endpoint: "api_publica_tjam" },
    "05": { sigla: "TJBA", endpoint: "api_publica_tjba" },
    "06": { sigla: "TJCE", endpoint: "api_publica_tjce" },
    "07": { sigla: "TJDFT", endpoint: "api_publica_tjdft" },
    "08": { sigla: "TJES", endpoint: "api_publica_tjes" },
    "09": { sigla: "TJGO", endpoint: "api_publica_tjgo" },
    "10": { sigla: "TJMA", endpoint: "api_publica_tjma" },
    "11": { sigla: "TJMT", endpoint: "api_publica_tjmt" },
    "12": { sigla: "TJMS", endpoint: "api_publica_tjms" },
    "13": { sigla: "TJMG", endpoint: "api_publica_tjmg" },
    "14": { sigla: "TJPA", endpoint: "api_publica_tjpa" },
    "15": { sigla: "TJPB", endpoint: "api_publica_tjpb" },
    "16": { sigla: "TJPR", endpoint: "api_publica_tjpr" },
    "17": { sigla: "TJPE", endpoint: "api_publica_tjpe" },
    "18": { sigla: "TJPI", endpoint: "api_publica_tjpi" },
    "19": { sigla: "TJRJ", endpoint: "api_publica_tjrj" },
    "20": { sigla: "TJRN", endpoint: "api_publica_tjrn" },
    "21": { sigla: "TJRS", endpoint: "api_publica_tjrs" },
    "22": { sigla: "TJRO", endpoint: "api_publica_tjro" },
    "23": { sigla: "TJRR", endpoint: "api_publica_tjrr" },
    "24": { sigla: "TJSC", endpoint: "api_publica_tjsc" },
    "25": { sigla: "TJSP", endpoint: "api_publica_tjsp" },
    "26": { sigla: "TJSE", endpoint: "api_publica_tjse" },
    "27": { sigla: "TJTO", endpoint: "api_publica_tjto" },
  },
  // Justiça Federal (5)
  "5": {
    "01": { sigla: "TRF1", endpoint: "api_publica_trf1" },
    "02": { sigla: "TRF2", endpoint: "api_publica_trf2" },
    "03": { sigla: "TRF3", endpoint: "api_publica_trf3" },
    "04": { sigla: "TRF4", endpoint: "api_publica_trf4" },
    "05": { sigla: "TRF5", endpoint: "api_publica_trf5" },
    "06": { sigla: "TRF6", endpoint: "api_publica_trf6" },
  },
  // Justiça do Trabalho (5 - segmento diferente)
  // Na realidade, Trabalho = segmento 5 com TRs específicos
  // Mas no CNJ, Trabalho usa J=5 e os TRTs têm numeração própria
};

// TRTs (1-24) — Justiça do Trabalho usa J=5 mas com tribunais TRT
const TRT_MAP: Record<string, { sigla: string; endpoint: string }> = {};
for (let i = 1; i <= 24; i++) {
  const key = i.toString().padStart(2, "0");
  TRT_MAP[key] = { sigla: `TRT${i}`, endpoint: `api_publica_trt${i}` };
}

// Tribunais Superiores
const SUPERIOR_MAP: Record<string, { sigla: string; endpoint: string }> = {
  "1": { sigla: "STF", endpoint: "api_publica_stf" },
  "2": { sigla: "STJ", endpoint: "api_publica_stj" },
  "3": { sigla: "TST", endpoint: "api_publica_tst" },
};

export interface CNJInfo {
  numero: string;
  justica: string;
  tribunalCodigo: string;
  tribunal: string;
  endpoint: string;
  ano: string;
  origem: string;
}

export function parseCNJ(numero: string): CNJInfo | null {
  // Remove espaços
  const clean = numero.trim();

  // Formato: NNNNNNN-DD.AAAA.J.TR.OOOO
  const match = clean.match(/^(\d{7})-(\d{2})\.(\d{4})\.(\d)\.(\d{2})\.(\d{4})$/);
  if (!match) return null;

  const [, , , ano, justica, tr, origem] = match;

  let tribunalInfo: { sigla: string; endpoint: string } | undefined;
  let justicaNome = "";

  // Tribunais Superiores (J=1,2,3)
  if (SUPERIOR_MAP[justica]) {
    tribunalInfo = SUPERIOR_MAP[justica];
    justicaNome = "Superior";
  }
  // Justiça do Trabalho (J=5, TRTs)
  else if (justica === "5") {
    // Verificar se é TRT ou TRF — diferenciação pelo TR
    // TRFs: 01-06, TRTs: 01-24
    // Na prática, J=5 pode ser Federal ou Trabalho
    // O CNJ usa J=5 para Federal e J=5 para Trabalho com segmentos diferentes
    // Correção: J=5 = Federal, J=5 com TR>6 = provavelmente Trabalho... 
    // Na verdade: J=5 = Justiça do Trabalho no padrão antigo, mas no novo padrão:
    // J=5 = Federal, J=5 com subsegmento = Trabalho
    // Vamos usar o mapeamento correto do CNJ:
    // J=5 = Justiça Estadual Militar... na verdade:
    // J=1 = STF, J=2 = STJ (CNJ), J=3 = Justiça Federal (CJF)
    // J=4 = Justiça do Trabalho (TST), J=5 = Justiça Federal (TRFs)
    // J=6 = Justiça Eleitoral, J=7 = Justiça Militar, J=8 = Justiça Estadual, J=9 = Justiça Militar Estadual

    // Correção final do mapeamento CNJ:
    tribunalInfo = TRIBUNAL_MAP["5"]?.[tr];
    if (tribunalInfo) {
      justicaNome = "Federal";
    } else {
      // fallback
      tribunalInfo = { sigla: `TRF${parseInt(tr)}`, endpoint: `api_publica_trf${parseInt(tr)}` };
      justicaNome = "Federal";
    }
  }
  // Justiça do Trabalho (J=4 no padrão CNJ correto) — TST e TRTs  
  else if (justica === "4") {
    tribunalInfo = TRT_MAP[tr];
    justicaNome = "Trabalho";
    if (!tribunalInfo) {
      tribunalInfo = { sigla: `TRT${parseInt(tr)}`, endpoint: `api_publica_trt${parseInt(tr)}` };
    }
  }
  // Justiça Estadual (J=8)
  else if (justica === "8") {
    tribunalInfo = TRIBUNAL_MAP["8"]?.[tr];
    justicaNome = "Estadual";
    if (!tribunalInfo) {
      tribunalInfo = { sigla: `TJ${tr}`, endpoint: `api_publica_tj${tr}` };
    }
  }
  // Justiça Eleitoral (J=6)
  else if (justica === "6") {
    tribunalInfo = { sigla: `TRE${parseInt(tr)}`, endpoint: `api_publica_tre${tr}` };
    justicaNome = "Eleitoral";
  }
  // Justiça Militar (J=7)
  else if (justica === "7") {
    tribunalInfo = { sigla: `STM`, endpoint: `api_publica_stm` };
    justicaNome = "Militar";
  }

  if (!tribunalInfo) return null;

  return {
    numero: clean,
    justica: justicaNome,
    tribunalCodigo: tr,
    tribunal: tribunalInfo.sigla,
    endpoint: tribunalInfo.endpoint,
    ano,
    origem,
  };
}

export function getTribunalLabel(sigla: string): string {
  const labels: Record<string, string> = {
    STF: "Supremo Tribunal Federal",
    STJ: "Superior Tribunal de Justiça",
    TST: "Tribunal Superior do Trabalho",
    TJAC: "TJ Acre", TJAL: "TJ Alagoas", TJAP: "TJ Amapá", TJAM: "TJ Amazonas",
    TJBA: "TJ Bahia", TJCE: "TJ Ceará", TJDFT: "TJ Distrito Federal",
    TJES: "TJ Espírito Santo", TJGO: "TJ Goiás", TJMA: "TJ Maranhão",
    TJMT: "TJ Mato Grosso", TJMS: "TJ Mato Grosso do Sul", TJMG: "TJ Minas Gerais",
    TJPA: "TJ Pará", TJPB: "TJ Paraíba", TJPR: "TJ Paraná", TJPE: "TJ Pernambuco",
    TJPI: "TJ Piauí", TJRJ: "TJ Rio de Janeiro", TJRN: "TJ Rio Grande do Norte",
    TJRS: "TJ Rio Grande do Sul", TJRO: "TJ Rondônia", TJRR: "TJ Roraima",
    TJSC: "TJ Santa Catarina", TJSP: "TJ São Paulo", TJSE: "TJ Sergipe",
    TJTO: "TJ Tocantins",
  };
  return labels[sigla] || sigla;
}
