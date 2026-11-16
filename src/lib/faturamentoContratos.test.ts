import { describe, it, expect } from 'vitest';
import { resumoContrato, aggregateComContratos, atribuirLancamentos, contarExitoIndefinido, type Contrato, type Vinculo } from './faturamentoContratos';
import type { FinRow } from './faturamentoCliente';
const contrato = (patch: Partial<Contrato> = {}): Contrato => ({ id: 'c1', cliente_nome: 'DEVENIR DIAS MEDEIROS', cliente_advbox_id: null, descricao: null, valor_total: 60000, data_contrato: '2026-10-08', status: 'ativo', observacoes: null, deleted_at: null, tipo_honorario: 'fixo', ...patch });
const receita = (id: string, valor: number, data: string, pago = false, patch: Partial<FinRow> = {}): FinRow => ({ id, tipo: 'receita', valor, status: pago ? 'pago' : 'pendente', data_vencimento: data, data_pagamento: pago ? data : null, cliente_nome: '  Devenir   Días Medeiros  ', descricao: null, categoria: null, origem: null, fonte: null, centro_custo_id: null, ...patch });
const parcelas = [receita('p1',10000,'2026-10-12',true), ...['2026-11-12','2026-12-12','2027-01-12','2027-02-12','2027-03-12'].map((d,i) => receita(`p${i+2}`,10000,d))];
const calc = (rows: FinRow[], cs = [contrato()], vs: Vinculo[] = [], mes?: number) => aggregateComContratos(rows, {}, cs, vs, { start: new Date(2026, mes ?? 0, 1), end: mes === undefined ? new Date(2026,11,31) : new Date(2026,mes+1,0), hoje: '2026-11-16' });
describe('sete casos obrigatórios de contratos', () => {
  it('1: outubro 60.000 / 10.000 / 50.000 sem vínculo, nunca 70.000', () => {
    expect(calc(parcelas, undefined, [], 9).kpis).toMatchObject({ contratado: 60000, recebido: 10000, saldo: 50000 });
    expect(atribuirLancamentos(parcelas,[contrato()],[]).size).toBe(6);
  });
  it('2: ano inteiro não soma novamente as parcelas', () => {
    expect(calc(parcelas).kpis).toMatchObject({ contratado: 60000, recebido: 10000 });
  });
  it('3: contrato 6.500, entrada 5.500 e saldo 1.000', () => {
    const rows = [receita('a',5500,'2026-10-12',true), receita('b',1000,'2026-11-12')];
    expect(calc(rows,[contrato({valor_total:6500})]).kpis).toMatchObject({contratado:6500,recebido:5500,saldo:1000});
    expect(resumoContrato(contrato({valor_total:6500}), rows.map(r => ({...r, id: r.id || ''})), '2026-11-16').emAtraso).toBe(1000);
  });
  it('4: percentual 30% indefinido e depois honorário lançado de 15.000', () => {
    const cs = [contrato({tipo_honorario:'percentual',valor_total:null,percentual:30})];
    expect(calc([],cs).kpis.contratado).toBe(0);
    expect(contarExitoIndefinido(cs,[],[])).toBe(1);
    const rows = [receita('a',15000,'2026-10-12',true)];
    expect(calc(rows,cs).kpis).toMatchObject({contratado:15000,recebido:15000,saldo:0});
    expect(contarExitoIndefinido(cs,rows,[])).toBe(0);
  });
  it('5: receita 40 dias antes do contrato é avulsa na data dela', () => {
    const rows = [receita('a',1000,'2026-08-29',true)];
    expect(atribuirLancamentos(rows,[contrato()],[]).size).toBe(0);
    expect(calc(rows,undefined,[],7).kpis.contratado).toBe(1000);
    expect(calc(rows,undefined,[],9).kpis.contratado).toBe(60000);
  });
  it('6: exclusão manual permanece avulsa e não é atribuída', () => {
    const rows = [receita('a',10000,'2026-10-12',true)];
    const links: Vinculo[] = [{contrato_id:null,lancamento_id:'a',modo:'excluido'}];
    expect(atribuirLancamentos(rows,[contrato()],links).size).toBe(0);
    expect(calc(rows,undefined,links,9).kpis).toMatchObject({contratado:70000,recebido:10000});
  });
  it('7: soma dos 12 meses igual ao ano, inclusive excedentes e êxito', () => {
    const cs = [contrato(), contrato({id:'c2',cliente_nome:'Outro',tipo_honorario:'percentual',valor_total:null,percentual:30})];
    const rows = [...parcelas, receita('extra',5000,'2026-12-20',true), receita('exito',15000,'2026-09-02',true,{cliente_nome:'Outro'}), receita('avulso',1200,'2026-07-01',true,{cliente_nome:'Avulso'})];
    const ano = calc(rows,cs).kpis;
    const soma = Array.from({length:12},(_,m) => calc(rows,cs,[],m).kpis).reduce((a,k) => ({contratado:a.contratado+k.contratado,recebido:a.recebido+k.recebido,emAtraso:a.emAtraso+k.emAtraso}),{contratado:0,recebido:0,emAtraso:0});
    expect(soma).toEqual({contratado:ano.contratado,recebido:ano.recebido,emAtraso:ano.emAtraso});
    expect(ano.contratado).toBe(76200);
  });
});
describe('precedência e preservação', () => {
  it('manual prevalece e automático escolhe contrato mais recente elegível', () => {
    const cs=[contrato(),contrato({id:'c2',data_contrato:'2026-11-08'})];
    const rows=[receita('a',100,'2026-10-12')];
    expect(atribuirLancamentos(rows,cs,[]).get('a')).toEqual({contrato_id:'c2',origem:'automatico'});
    expect(atribuirLancamentos(rows,cs,[{contrato_id:'c1',lancamento_id:'a',modo:'manual'}]).get('a')).toEqual({contrato_id:'c1',origem:'manual'});
  });
  it('ignora cancelado, excluído, despesas; limite exato de 30 dias é elegível', () => {
    const rows=[receita('limite',100,'2026-09-08'),receita('cancelado',100,'2026-10-12',false,{status:'cancelado'}),receita('despesa',100,'2026-10-12',false,{tipo:'despesa'}),{...receita('apagado',100,'2026-10-12'),deleted_at:'2026-10-13'}];
    const before=JSON.stringify(rows);
    expect([...atribuirLancamentos(rows,[contrato()],[]).keys()]).toEqual(['limite']);
    calc(rows); expect(JSON.stringify(rows)).toBe(before);
  });
  it('8: contrato encerrado mantém a atribuição e nunca duplica', () => {
    const cs = [contrato({ valor_total: 6500, status: 'encerrado' })];
    const rows = [receita('a', 5500, '2026-10-12', true), receita('b', 1000, '2026-11-12', true)];
    expect(atribuirLancamentos(rows, cs, []).size).toBe(2);
    expect(calc(rows, cs).kpis).toMatchObject({ contratado: 6500, recebido: 6500, saldo: 0 });
  });
  it('misto só gera contratado excedente após superar o fixo', () => {
    const cs=[contrato({tipo_honorario:'misto',valor_total:6500,percentual:30})];
    const rows=[receita('entrada',5500,'2026-10-12',true),receita('exito',3000,'2026-11-12',true)];
    expect(calc(rows,cs,[],9).kpis.contratado).toBe(6500);
    expect(calc(rows,cs,[],10).kpis.contratado).toBe(2000);
    expect(calc(rows,cs).kpis.contratado).toBe(8500);
  });
});
