// Arquivo gerado por scripts/flow-templates/gerar.mjs — não editar à mão.
import type { FlowTemplate } from "@/types/automacao";

import t0 from "./prev-aposentadoria-idade-urbana.json";
import t1 from "./prev-aposentadoria-rural.json";
import t2 from "./prev-bpc-loas-deficiencia.json";
import t3 from "./prev-bpc-loas-idoso.json";
import t4 from "./prev-auxilio-incapacidade.json";
import t5 from "./prev-pensao-por-morte.json";
import t6 from "./banc-revisional-contrato.json";
import t7 from "./banc-superendividamento.json";
import t8 from "./banc-descontos-indevidos-beneficio.json";
import t9 from "./banc-negativacao-indevida.json";
import t10 from "./fam-divorcio.json";
import t11 from "./fam-investigacao-paternidade.json";
import t12 from "./fam-alimentos.json";
import t13 from "./trab-reclamatoria-verbas.json";
import t14 from "./trab-reconhecimento-vinculo.json";
import t15 from "./trab-acidente-insalubridade.json";

export const FLOW_TEMPLATES = [
  t0,
  t1,
  t2,
  t3,
  t4,
  t5,
  t6,
  t7,
  t8,
  t9,
  t10,
  t11,
  t12,
  t13,
  t14,
  t15,
] as unknown as FlowTemplate[];

export const AREAS_TEMPLATES = Array.from(new Set(FLOW_TEMPLATES.map((t) => t.area)));
