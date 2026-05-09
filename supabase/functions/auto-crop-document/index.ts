// Edge function: auto-crop-document
// Detects document boundaries / orientation via Lovable AI (Gemini Flash Lite)
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { requireApprovedUser } from "../_shared/auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CropResult {
  cropX: number;
  cropY: number;
  cropWidth: number;
  cropHeight: number;
  rotation: number;
  confidence: number;
  success: boolean;
  message?: string;
  documentType?: string;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  // Onda 2 — guardião de autenticação centralizado
  try {
    await requireApprovedUser(req);
  } catch (resp) {
    if (resp instanceof Response) return resp;
    throw resp;
  }

  try {
    const { imageBase64, imageType, originalWidth, originalHeight } = await req.json();
    if (!imageBase64) throw new Error('Imagem não fornecida');

    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) throw new Error('LOVABLE_API_KEY não configurada');

    console.log(`[auto-crop] Analisando ${originalWidth}x${originalHeight}`);

    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash-lite',
        messages: [
          {
            role: 'system',
            content: `Você é um especialista em análise de documentos. A imagem tem ${originalWidth}x${originalHeight}px.
Responda APENAS em JSON válido:
{
  "detected": true/false,
  "cropX": número 0-100 (% da largura),
  "cropY": número 0-100 (% da altura),
  "cropWidth": número 0-100 (% da largura),
  "cropHeight": número 0-100 (% da altura),
  "rotation": 0|90|180|270,
  "confidence": 0-1,
  "documentType": string
}
Regras: cropX+cropWidth ≤ 100; cropY+cropHeight ≤ 100. Se documento ocupa tudo, use 0,0,100,100. Remova bordas, sombras, dedos, mesa. Se não detectar claramente, detected=false.`
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Detecte os limites do documento e a rotação correta.' },
              { type: 'image_url', image_url: { url: `data:${imageType};base64,${imageBase64}` } }
            ]
          }
        ],
      }),
    });

    if (!response.ok) {
      const txt = await response.text();
      console.error('[auto-crop] AI error:', txt);
      return new Response(JSON.stringify({
        success: false, cropX: 0, cropY: 0, cropWidth: 100, cropHeight: 100,
        rotation: 0, confidence: 0, message: 'Falha na análise'
      } as CropResult), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return new Response(JSON.stringify({
        success: false, cropX: 0, cropY: 0, cropWidth: 100, cropHeight: 100,
        rotation: 0, confidence: 0, message: 'Resposta inválida'
      } as CropResult), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const result = JSON.parse(jsonMatch[0]);
    const cropX = Math.max(0, Math.min(100, result.cropX || 0));
    const cropY = Math.max(0, Math.min(100, result.cropY || 0));
    const cropWidth = Math.max(10, Math.min(100 - cropX, result.cropWidth || 100));
    const cropHeight = Math.max(10, Math.min(100 - cropY, result.cropHeight || 100));
    const rotation = [0, 90, 180, 270].includes(result.rotation) ? result.rotation : 0;
    const confidence = Math.max(0, Math.min(1, result.confidence || 0.5));
    const detected = result.detected !== false;

    return new Response(JSON.stringify({
      success: detected && confidence > 0.3,
      cropX, cropY, cropWidth, cropHeight, rotation, confidence,
      documentType: result.documentType,
      message: detected ? `Documento detectado (${Math.round(confidence * 100)}%)` : 'Não detectado'
    } as CropResult), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro desconhecido';
    console.error('[auto-crop] erro:', msg);
    return new Response(JSON.stringify({
      success: false, cropX: 0, cropY: 0, cropWidth: 100, cropHeight: 100,
      rotation: 0, confidence: 0, message: msg
    } as CropResult), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
