import type { Tables } from '@/integrations/supabase/types';
export type Sentenca = Tables<'sentencas'>;
export const resultados = { aguardando_analise: 'Aguardando análise', procedente: 'Procedente', parcialmente_procedente: 'Parcialmente procedente', improcedente: 'Improcedente', extincao_sem_merito: 'Extinção sem resolução do mérito', extincao_com_merito: 'Extinção com resolução do mérito', acordo: 'Homologação de acordo', outra: 'Outra decisão' };
export const statusRecursos = { aguardando_analise: 'Aguardando análise', prazo_em_andamento: 'Prazo em andamento', em_elaboracao: 'Recurso em elaboração', protocolado: 'Recurso protocolado', sem_recurso: 'Sem recurso', encerrado: 'Prazo encerrado' };
export function saldoSentenca(atualizado: number, recebido: number) { return Math.max(0, atualizado - recebido); }
export function conferirRecurso(r: { conferido: boolean; vencimento: string | null; prazo_dias: number | null; fundamento: string; responsavel_id: string | null }) { return r.conferido && Boolean(r.vencimento && r.prazo_dias && r.prazo_dias > 0 && r.fundamento.trim() && r.responsavel_id); }
export const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBr = (v: string | null) => v ? v.slice(0,10).split('-').reverse().join('/') : '—';
export async function exportarAnalise(texto: string, processo: string, imprimir = false) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  pdf.setFontSize(14); pdf.text('Análise de sentença — revisão jurídica', 15, 18);
  pdf.setFontSize(10); pdf.text(`Processo: ${processo}`, 15, 26);
  let y = 36;
  for (const line of pdf.splitTextToSize(texto, 180) as string[]) { if (y > 278) { pdf.addPage(); y=18; } pdf.text(line,15,y); y+=5; }
  if(imprimir){pdf.autoPrint();window.open(pdf.output('bloburl'),'_blank','noopener');}else pdf.save('analise-sentenca.pdf');
}