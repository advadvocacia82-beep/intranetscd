import { describe,it,expect,vi } from 'vitest';
import { oauthReturnPath } from '../oauth-return-path';
import { financialProposal,date } from './schemas';
import { access } from './access';
import requestTool from './tools/request-financial-operation';
import { readFileSync } from 'node:fs';
vi.mock('./supabase',()=>({supabaseForUser:vi.fn()}));
import { supabaseForUser } from './supabase';
import type { ToolContext } from '@lovable.dev/mcp-js';
const context=(client:string|null='claude')=>({isAuthenticated:()=>true,getUserId:()=> 'user',getClientId:()=>client??undefined}) as unknown as ToolContext;
describe('MCP authorization and financial safety',()=>{
 it('preserves consent return and rejects external redirects',()=>{expect(oauthReturnPath('/.lovable/oauth/consent?authorization_id=123#confirm')).toBe('/.lovable/oauth/consent?authorization_id=123#confirm');for(const path of ['//evil.test','/\\evil.test','/\nother','https://evil.test'])expect(oauthReturnPath(path)).toBe('/');});
 it('rejects copied browser sessions without OAuth client',async()=>{await expect(access(context(null))).rejects.toThrow('OAuth sign-in required');});
 it('denies unapproved accounts',async()=>{vi.mocked(supabaseForUser).mockReturnValue({rpc:async()=>({data:false,error:null})} as unknown as ReturnType<typeof supabaseForUser>);await expect(access(context())).rejects.toThrow('approval');});
 it('denies financial access to none and viewer cancellation',async()=>{for(const role of ['none','viewer','operator']){vi.mocked(supabaseForUser).mockReturnValue({rpc:async(name:string)=>({data:name==='is_approved'?true:role,error:null})} as unknown as ReturnType<typeof supabaseForUser>);await expect(access(context(),true,true)).rejects.toThrow('Financial');}});
 it('allows only boleto or PIX creation from existing revenue ID',()=>{const base={operation:'create_charge',payload:{lancamento_id:'11111111-1111-4111-8111-111111111111',billing_type:'BOLETO'}};expect(financialProposal.safeParse(base).success).toBe(true);expect(financialProposal.safeParse({...base,payload:{...base.payload,billing_type:'PIX'}}).success).toBe(true);expect(financialProposal.safeParse({...base,payload:{...base.payload,billing_type:'CREDIT_CARD'}}).success).toBe(false);expect(financialProposal.safeParse({...base,payload:{customer_name:'invented',value:1,billing_type:'PIX'}}).success).toBe(false);});
 it('rejects arbitrary financial operations and manual payment status',()=>{expect(financialProposal.safeParse({operation:'transfer',payload:{value:1}}).success).toBe(false);expect(financialProposal.safeParse({operation:'update_charge',payload:{asaas_id:'pay_123',status:'RECEIVED'}}).success).toBe(false);});
 it('rejects invalid calendar dates',()=>{expect(date.safeParse('2026-02-30').success).toBe(false);expect(date.safeParse('2026-11-05').success).toBe(true);});
 it('financial tool has no execution or approval capability',()=>{expect(requestTool.name).toBe('request_financial_operation');const source=readFileSync('src/lib/mcp/tools/request-financial-operation.ts','utf8');expect(source).not.toContain('functions.invoke');expect(source).not.toContain('mcp_decide_operation');});
 it('only master human session can atomically decide requests',()=>{const sql=readFileSync('drizzle/migrations/0018_mcp_authorized_requests.sql','utf8');expect(sql).toContain("auth.jwt()->>'client_id' IS NOT NULL");expect(sql).toContain("1d96955d-58cf-4060-8e7f-0803e2399bcd");expect(sql).toContain('FOR UPDATE');expect(sql).toContain("v_row.status<>'pending'");expect(sql).toContain('v_row.expires_at<=now()');});
});

describe('MCP cobertura e limites das ferramentas novas',()=>{
 it('registra todas as ferramentas por menu e mantém a lista da tela igual à do servidor',()=>{
  const idx=readFileSync('src/lib/mcp/index.ts','utf8');
  const guia=readFileSync('src/components/integracoes/McpConnectionGuide.tsx','utf8');
  const fontes=['juridico','comercial','write-transactions'].map(f=>readFileSync(`src/lib/mcp/tools/${f}.ts`,'utf8')).join('\n')
   +readFileSync('src/lib/mcp/tools/list-clients.ts','utf8');
  const nomes=[...fontes.matchAll(/name: ?'([a-z_]+)'/g)].map(m=>m[1]);
  for(const n of ['list_deadlines','list_movements','list_publications','list_sentences','list_inss','tasks_summary','list_crm_leads','list_crm_followups','create_crm_followup','list_potential_leads','list_whatsapp_conversations','get_whatsapp_messages','list_birthdays','list_agenda']){
   expect(nomes).toContain(n); expect(guia).toContain(`'${n}'`);
  }
  expect(idx).toContain('listAgenda');
 });
 it('ferramentas do Comercial/WhatsApp nunca enviam mensagem nem movem etapa',()=>{
  const src=readFileSync('src/lib/mcp/tools/comercial.ts','utf8');
  expect(src).not.toContain('functions.invoke');
  expect(src).not.toMatch(/zapi|send-text|send-message/i);
  expect(src).not.toMatch(/from\('crm_leads'\)\.update|\.update\(\{\s*etapa/);
  expect(src).not.toMatch(/crm_remarketing/);
 });
});
