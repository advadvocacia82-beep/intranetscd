import { describe, expect, it } from 'vitest';
import { registrationReport, weekRange, REGISTRATION_REPORT_SECTOR, type RegistrationData, registrationMessage } from './advboxRegistrationReport';
const data: RegistrationData = {
 clients: [{ id:1,name:'Cliente',created:'2026-11-02 00:00:00' },{id:2,name:'Antigo',created:'2026-11-01 23:59:59'},{id:3,name:'Sem data',created:null}],
 processes:[{id:10,number:null,name:null,created:'2026-11-03 10:00:00',clientIds:[2,1]},{id:20,number:null,name:null,created:'2026-11-03 10:00:00',clientIds:[2]}],
 tasks:[{id:'a',processId:10,title:'Feita',status:'completed',responsible:'',created:'',syncedAt:'2026-11-05'},{id:'b',processId:20,title:'Outra',status:'pending',responsible:'',created:'',syncedAt:'2026-11-05'}],syncedAt:null
};
describe('Relatório semanal ADVBox',()=>{
 it('conta cadastros da semana de segunda a domingo em Fortaleza',()=>{expect(weekRange('2026-11-05')).toEqual({start:'2026-11-02',end:'2026-11-08'}); expect(registrationReport(data,'2026-11-05').clients.map(c=>c.id)).toEqual([1]);});
 it('não inventa data de cadastro para registros sem data oficial',()=>{expect(registrationReport(data,'2026-11-05').unknownDates).toBe(1);});
 it('vincula tarefas pelos processos de todos os clientes, não apenas o primeiro',()=>{const r=registrationReport(data,'2026-11-05'); expect(r.tasks.map(t=>t.id)).toEqual(['a']); expect(r.completed.length).toBe(1);});
 it('separa processos novos globais dos processos dos novos clientes',()=>{const r=registrationReport(data,'2026-11-05');expect(r.newProcesses.length).toBe(2);expect(r.processes.length).toBe(1);});
 it('envia exclusivamente pelo WhatsApp Escritório',()=>{expect(REGISTRATION_REPORT_SECTOR).toBe('atendimento');});
 it('conta uma única tarefa e preserva a conclusão mais recente',()=>{const r=registrationReport({...data,tasks:[{...data.tasks[0],status:'pending',syncedAt:'2026-11-01'},...data.tasks]},'2026-11-05');expect(r.tasks.length).toBe(1);expect(r.completed.length).toBe(1);});
 it('monta a mensagem no modelo oficial do escritório',()=>{const m=registrationMessage(registrationReport(data,'2026-11-05'));expect(m).toContain('📅 *Período: 02 a 08 de novembro de 2026*');expect(m).toContain('👤 *01* novos clientes cadastrados');expect(m).toContain('*01 | CLIENTE*');expect(m).toContain('Período de referência: 02/11 a 08/11/2026');});
});
