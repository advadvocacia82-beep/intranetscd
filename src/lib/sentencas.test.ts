import { describe, it, expect } from 'vitest';
import { conferirRecurso, saldoSentenca } from './sentencas';
describe('Sentenças — regras jurídicas', () => {
  it('não presume prazo de 15 dias', () => expect(conferirRecurso({ conferido:true, vencimento:'2026-11-01', prazo_dias:null, fundamento:'CPC', responsavel_id:'responsavel' })).toBe(false));
  it('exige conferência do advogado', () => expect(conferirRecurso({ conferido:false, vencimento:'2026-11-01', prazo_dias:5, fundamento:'CPC', responsavel_id:'responsavel' })).toBe(false));
  it('aceita prazo distinto de 15 quando conferido', () => expect(conferirRecurso({ conferido:true, vencimento:'2026-11-01', prazo_dias:5, fundamento:'CPC, calendário conferido', responsavel_id:'responsavel' })).toBe(true));
  it('calcula saldo a partir dos valores conferidos', () => expect(saldoSentenca(1200,400)).toBe(800));
});