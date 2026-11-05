import { z } from 'zod';
export const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(`${v}T00:00:00Z`);return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v;},'Invalid calendar date');
export const paymentId=z.string().regex(/^pay_[a-zA-Z0-9]+$/).max(60);
export const paging={offset:z.number().int().min(0).default(0),limit:z.number().int().min(1).max(100).default(50)};
export const createCharge=z.object({lancamento_id:z.string().uuid(),billing_type:z.enum(['BOLETO','PIX'])}).strict();
export const cancelCharge=z.object({asaas_id:paymentId,motivo:z.string().trim().min(5).max(300)}).strict();
export const updateCharge=z.object({asaas_id:paymentId,value:z.number().positive().optional(),due_date:date.optional(),description:z.string().max(500).optional()}).strict().refine(v=>v.value!==undefined || v.due_date!==undefined || v.description!==undefined,'Specify a change');
export const financialProposal=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('create_charge'),payload:createCharge}),
 z.object({operation:z.literal('cancel_charge'),payload:cancelCharge}),
 z.object({operation:z.literal('delete_charge'),payload:cancelCharge}),
 z.object({operation:z.literal('update_charge'),payload:updateCharge}),
]);
