import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { audited,textResult } from '../access';
export default defineTool({name:'get_operation_status',title:'Consultar autorização',description:'Consulta resultado da solicitação; não aprova nem executa operações.',inputSchema:{request_id:z.string().uuid()},annotations:{readOnlyHint:true},handler:({request_id},ctx)=>audited(ctx,'get_operation_status',async db=>{const {data,error}=await db.from('mcp_operation_requests').select('id,operation,status,created_at,expires_at,decided_at,result').eq('id',request_id).single();if(error) throw error;return textResult(data);},true)});
