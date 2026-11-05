import { defineTool } from '@lovable.dev/mcp-js';
import { z } from 'zod';
import { audited,textResult } from '../access';
import { date,paymentId,paging } from '../schemas';
export default defineTool({
 name:'consult_asaas',title:'Consultar Asaas ao vivo',description:'Consulta saldo, clientes, pagamentos, cobranças, boleto ou PIX existentes ao vivo. Nunca cria ou cancela cobranças.',
 inputSchema:{resource:z.enum(['balance','customers','payments','payment','boleto','pix']),payment_id:paymentId.optional(),customer_id:z.string().regex(/^cus_[a-zA-Z0-9]+$/).optional(),status:z.enum(['PENDING','OVERDUE','RECEIVED','CONFIRMED','RECEIVED_IN_CASH','REFUNDED']).optional(),from:date.optional(),to:date.optional(),date_field:z.enum(['paymentDate','dueDate']).default('paymentDate'),...paging},
 annotations:{readOnlyHint:true,openWorldHint:true},
 handler:(args,ctx)=>audited(ctx,'consult_asaas',async db=>{
 const {data,error}=await db.functions.invoke('mcp-asaas-read',{body:args}); if(error || data?.error) throw error ?? new Error('Provider refused'); return textResult(data);
 },true)
});
