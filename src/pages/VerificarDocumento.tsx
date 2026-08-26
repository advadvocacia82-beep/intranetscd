import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { ShieldCheck, ShieldQuestion, Loader2 } from 'lucide-react';

interface Registro {
  iniciais_cliente: string;
  cpf_mascarado: string | null;
  data_marcacao: string;
  hash_original: string;
}

const formatarData = (iso: string) => {
  const [y, m, d] = (iso || '').split('-');
  return d ? `${d}/${m}/${y}` : iso;
};

export default function VerificarDocumento() {
  const { codigo } = useParams<{ codigo: string }>();
  const [loading, setLoading] = useState(true);
  const [registro, setRegistro] = useState<Registro | null>(null);

  useEffect(() => {
    document.title = 'Verificação de documento — ScD Advocacia';
    let ativo = true;
    (async () => {
      const { data, error } = await supabase.rpc('verificar_documento_marcado', { p_codigo: codigo ?? '' });
      if (!ativo) return;
      if (error) console.error('[verificar]', error.message);
      const row = Array.isArray(data) ? data[0] : null;
      setRegistro(row ? (row as unknown as Registro) : null);
      setLoading(false);
    })();
    return () => { ativo = false; };
  }, [codigo]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-xl rounded-2xl">
        <CardContent className="p-8 space-y-6">
          {loading ? (
            <div className="flex items-center gap-3 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /> Consultando o registro...
            </div>
          ) : registro ? (
            <>
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-8 w-8 text-emerald-600 shrink-0" />
                <div>
                  <h1 className="text-2xl font-bold">Documento verificado</h1>
                  <p className="text-sm text-muted-foreground mt-1">
                    Este documento foi marcado e juntado aos autos pelo escritório ScD Advocacia.
                  </p>
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-muted-foreground">Data da marcação</dt>
                  <dd className="font-medium">{formatarData(registro.data_marcacao)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Iniciais do cliente</dt>
                  <dd className="font-medium">{registro.iniciais_cliente}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">CPF (parcialmente oculto)</dt>
                  <dd className="font-mono font-medium">{registro.cpf_mascarado || '***.***.***-**'}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Hash SHA-256 do arquivo original</dt>
                  <dd className="font-mono text-xs break-all">{registro.hash_original}</dd>
                </div>
              </dl>

              <p className="text-xs text-muted-foreground border-t pt-4">
                Por respeito à privacidade e à LGPD, esta página não divulga dados pessoais completos do titular
                do documento.
              </p>
            </>
          ) : (
            <div className="flex items-start gap-3">
              <ShieldQuestion className="h-8 w-8 text-muted-foreground shrink-0" />
              <div>
                <h1 className="text-2xl font-bold">Registro não localizado</h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Não foi possível localizar o registro para este código de verificação.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
