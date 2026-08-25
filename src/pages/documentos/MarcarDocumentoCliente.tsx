import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ModulePage from '@/components/layout/ModulePage';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { toast } from 'sonner';
import { saveAs } from 'file-saver';
import { ArrowLeft, Copy, Download, Info, Loader2, ShieldCheck, Upload, X, CheckCircle2, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import {
  gerarCodigo,
  iniciaisDe,
  marcarDocumento,
  sha256,
  type Intensidade,
  type MarcacaoResultado,
} from '@/lib/marcar-documento';

const MAX_BYTES = 100 * 1024 * 1024;
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,.heic,.heif';

const hoje = () => new Date().toISOString().slice(0, 10);

export default function MarcarDocumentoCliente() {
  const [files, setFiles] = useState<File[]>([]);
  const [cliente, setCliente] = useState('');
  const [processo, setProcesso] = useState('');
  const [data, setData] = useState(hoje());
  const [intensidade, setIntensidade] = useState<Intensidade>('discreta');
  const [observacao, setObservacao] = useState('');
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [results, setResults] = useState<MarcacaoResultado[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (list: File[]) => {
    const validos = list.filter((f) => {
      if (f.size > MAX_BYTES) {
        toast.error(`"${f.name}" tem mais de 100 MB e não pode ser processado.`);
        return false;
      }
      return true;
    });
    if (validos.length) {
      setResults([]);
      setFiles((prev) => [...prev, ...validos]);
    }
  };

  const reset = () => {
    setFiles([]);
    setResults([]);
    setPct(0);
  };

  const copiar = async (texto: string) => {
    await navigator.clipboard.writeText(texto);
    toast.success('Copiado.');
  };

  const processar = async () => {
    if (!cliente.trim()) {
      toast.error('Informe o nome do cliente.');
      return;
    }
    if (!files.length) return;

    setBusy(true);
    setPct(1);
    setResults([]);
    const { data: sessao } = await supabase.auth.getUser();
    const out: MarcacaoResultado[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setPct(Math.round(((i + 0.2) / files.length) * 100));

        // Hash do arquivo ORIGINAL, antes de qualquer transformação
        const hashOriginal = await sha256(file);
        const codigo = gerarCodigo();
        const entrada = {
          cliente: cliente.trim(),
          processo: processo.trim() || undefined,
          data,
          intensidade,
          observacao: observacao.trim() || undefined,
        };

        const { blob, nome, url } = await marcarDocumento(file, entrada, codigo, hashOriginal);
        const hashMarcado = await sha256(blob);

        const { error } = await supabase.from('documentos_marcados').insert({
          codigo_verificacao: codigo,
          nome_cliente: entrada.cliente,
          iniciais_cliente: iniciaisDe(entrada.cliente),
          numero_processo: entrada.processo ?? null,
          data_marcacao: data,
          hash_original: hashOriginal,
          hash_marcado: hashMarcado,
          nome_arquivo: file.name,
          intensidade,
          observacao: entrada.observacao ?? null,
          created_by: sessao.user?.id ?? null,
        });
        if (error) throw new Error(`Não foi possível registrar a marcação: ${error.message}`);

        out.push({ nome, blob, hashOriginal, hashMarcado, codigo, url });
        setPct(Math.round(((i + 1) / files.length) * 100));
      }

      setResults(out);
      toast.success(`${out.length} documento(s) marcado(s).`);
    } catch (e: any) {
      console.error('[MarcarDocumento]', e);
      toast.error(e?.message || 'Não foi possível marcar o documento.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModulePage
      title="Marcar documento do cliente"
      description="Aplica marca de origem indelével (marca d'água em ladrilho, rodapé com hash e QR de verificação) em documentos do cliente antes da juntada. Todo o processamento acontece no seu computador."
      icon={ShieldCheck}
    >
      <div className="space-y-5 max-w-4xl">
        <Button variant="ghost" asChild>
          <Link to="/documentos/rotadoc/ferramentas">
            <ArrowLeft className="h-4 w-4 mr-2" /> Voltar para as ferramentas
          </Link>
        </Button>

        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Antes de usar</AlertTitle>
          <AlertDescription className="text-sm">
            A marcação identifica a origem do documento; não altera seu conteúdo. Ao juntar aos autos, considere
            declarar na petição que a marca é identificação de origem. Se o conteúdo do documento for controvertido,
            avalie juntar também a via sem marcação.
          </AlertDescription>
        </Alert>

        {!results.length && (
          <>
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>Nome do cliente *</Label>
                    <Input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="ex.: Maria Gomes da Silva Lima" />
                  </div>
                  <div>
                    <Label>Número do processo (opcional)</Label>
                    <Input value={processo} onChange={(e) => setProcesso(e.target.value)} placeholder="0000000-00.0000.0.00.0000" />
                  </div>
                  <div>
                    <Label>Data</Label>
                    <Input type="date" value={data} onChange={(e) => setData(e.target.value || hoje())} />
                  </div>
                  <div>
                    <Label>Intensidade da marca</Label>
                    <RadioGroup
                      value={intensidade}
                      onValueChange={(v) => setIntensidade(v as Intensidade)}
                      className="flex gap-6 mt-2"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="discreta" id="mi-discreta" />
                        <Label htmlFor="mi-discreta" className="cursor-pointer font-normal">Discreta</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value="ostensiva" id="mi-ostensiva" />
                        <Label htmlFor="mi-ostensiva" className="cursor-pointer font-normal">Ostensiva</Label>
                      </div>
                    </RadioGroup>
                  </div>
                </div>
                <div>
                  <Label>Observação adicional (opcional)</Label>
                  <Textarea
                    value={observacao}
                    onChange={(e) => setObservacao(e.target.value.slice(0, 120))}
                    rows={2}
                    placeholder="texto curto que entra na marca"
                  />
                </div>
              </CardContent>
            </Card>

            <div
              onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
              onDragOver={(e) => e.preventDefault()}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)); }}
              className={`rounded-2xl border-2 border-dashed p-10 text-center transition-all ${
                dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT}
                multiple
                className="hidden"
                onChange={(e) => { if (e.target.files) addFiles(Array.from(e.target.files)); e.target.value = ''; }}
              />
              <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <p className="font-medium">Arraste os documentos aqui</p>
              <p className="text-sm text-muted-foreground mb-4">JPG, PNG, WEBP, HEIC ou PDF — até 100 MB por arquivo</p>
              <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
                Selecionar arquivos
              </Button>
            </div>

            {files.length > 0 && (
              <div className="space-y-2">
                {files.map((f, i) => (
                  <div key={`${f.name}-${i}`} className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{f.name}</p>
                      <p className="text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(2)} MB</p>
                    </div>
                    <Button size="icon" variant="ghost" onClick={() => setFiles((p) => p.filter((_, x) => x !== i))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {busy && <Progress value={pct} className="h-2" />}

            <Button size="lg" disabled={busy || !files.length} onClick={processar}>
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {busy ? 'Marcando...' : 'Marcar documentos'}
            </Button>
          </>
        )}

        {results.length > 0 && (
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
                <p className="font-semibold">Documentos marcados</p>
              </div>

              <div className="space-y-3">
                {results.map((r) => (
                  <div key={r.codigo} className="rounded-xl border p-4 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium truncate">{r.nome}</p>
                      <Button size="sm" variant="outline" onClick={() => saveAs(r.blob, r.nome)}>
                        <Download className="h-4 w-4 mr-1.5" /> Baixar
                      </Button>
                    </div>
                    <div className="text-xs text-muted-foreground space-y-1.5">
                      <div className="flex items-start gap-2">
                        <span className="shrink-0 font-medium">SHA-256 original:</span>
                        <code className="break-all">{r.hashOriginal}</code>
                        <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" onClick={() => copiar(r.hashOriginal)}>
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 font-medium">Verificação:</span>
                        <a href={r.url} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all inline-flex items-center gap-1">
                          {r.url} <ExternalLink className="h-3 w-3" />
                        </a>
                        <Button size="icon" variant="ghost" className="h-6 w-6 shrink-0" onClick={() => copiar(r.url)}>
                          <Copy className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {results.length > 1 && (
                  <Button onClick={() => results.forEach((r) => saveAs(r.blob, r.nome))}>Baixar todos</Button>
                )}
                <Button variant="outline" onClick={reset}>Marcar outros documentos</Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </ModulePage>
  );
}
