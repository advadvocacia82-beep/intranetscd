import { createClient } from '@supabase/supabase-js';
import type { ToolContext } from '@lovable.dev/mcp-js';
type Globals = typeof globalThis & { Deno?: { env?: { get?: (name:string)=>string|undefined } }; process?: { env?: Record<string,string|undefined> } };
function runtimeEnv(name:string) { const g=globalThis as Globals; return g.Deno?.env?.get?.(name) ?? g.process?.env?.[name]; }
function configuredEnv(names:readonly string[]) { for(const name of names) { const value=runtimeEnv(name)?.trim(); if(value) return value; } }
function supabaseProjectUrl() { const url=configuredEnv(['SUPABASE_URL','VITE_SUPABASE_URL']); if(!url) throw new Error('Project URL missing'); return url; }
function supabasePublishableKey() {
 const direct=configuredEnv(['SUPABASE_PUBLISHABLE_KEY','VITE_SUPABASE_PUBLISHABLE_KEY']); if(direct) return direct;
 const keyset=runtimeEnv('SUPABASE_PUBLISHABLE_KEYS');
 if(keyset) { try { const parsed:unknown=JSON.parse(keyset); if(parsed && typeof parsed==='object' && !Array.isArray(parsed)) { const keys=parsed as Record<string,unknown>; const key=[keys.default,...Object.values(keys)].find((v):v is string=>typeof v==='string' && v.trim().startsWith('sb_publishable_'))?.trim(); if(key) return key; } } catch { /* legacy fallback */ } }
 const legacy=configuredEnv(['SUPABASE_ANON_KEY','VITE_SUPABASE_ANON_KEY']); if(legacy) return legacy; throw new Error('Public key missing');
}
export function supabaseForUser(ctx:ToolContext) { const token=ctx.getToken(); if(!token) throw new Error('Verified OAuth required'); return createClient(supabaseProjectUrl(),supabasePublishableKey(),{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}}); }
