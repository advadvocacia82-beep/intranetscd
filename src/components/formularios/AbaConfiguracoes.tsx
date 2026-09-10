import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { useFormConfig, useSalvarFormConfig, type FormConfig } from "@/hooks/useFormularios";

const FORMATOS = [
  { mime: "application/pdf", label: "PDF" },
  { mime: "image/jpeg", label: "Foto JPG" },
  { mime: "image/png", label: "Foto PNG" },
  { mime: "image/webp", label: "Foto WEBP" },
  { mime: "image/heic", label: "Foto do iPhone (HEIC)" },
];

export default function AbaConfiguracoes() {
  const { data, isLoading } = useFormConfig();
  const salvar = useSalvarFormConfig();
  const [form, setForm] = useState<FormConfig | null>(null);

  useEffect(() => {
    if (data && !form) setForm(data);
  }, [data, form]);

  if (isLoading || !form) {
    return (
      <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="animate-spin" size={16} /> Carregando configurações…
      </p>
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Card className="rounded-2xl">
        <CardContent className="space-y-3 p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck size={16} className="text-primary" /> Consentimento (LGPD)
          </h3>
          <p className="text-xs text-muted-foreground">
            Texto exibido antes das perguntas. O cliente precisa aceitar para continuar.
          </p>
          <Textarea
            rows={5}
            value={form.consentimento_texto}
            onChange={(e) => setForm({ ...form, consentimento_texto: e.target.value })}
          />
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="space-y-4 p-5">
          <h3 className="text-sm font-semibold">Arquivos permitidos</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {FORMATOS.map((f) => (
              <label key={f.mime} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={form.formatos_permitidos.includes(f.mime)}
                  onCheckedChange={(c) =>
                    setForm({
                      ...form,
                      formatos_permitidos: c
                        ? [...form.formatos_permitidos, f.mime]
                        : form.formatos_permitidos.filter((m) => m !== f.mime),
                    })
                  }
                />
                {f.label}
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Tamanho máximo por arquivo (MB)</Label>
              <Input
                type="number"
                min={1}
                max={20}
                value={form.tamanho_max_mb}
                onChange={(e) => setForm({ ...form, tamanho_max_mb: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Máximo de arquivos por envio</Label>
              <Input
                type="number"
                min={1}
                max={30}
                value={form.max_arquivos}
                onChange={(e) => setForm({ ...form, max_arquivos: Number(e.target.value) })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="space-y-4 p-5">
          <h3 className="text-sm font-semibold">Mensagens do formulário</h3>
          <div className="space-y-1.5">
            <Label className="text-xs">Mensagem de boas-vindas</Label>
            <p className="text-xs text-muted-foreground">
              Aparece antes das perguntas, junto do aviso sobre uso dos dados.
            </p>
            <Textarea
              rows={3}
              value={form.mensagem_inicial}
              onChange={(e) => setForm({ ...form, mensagem_inicial: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Mensagem final</Label>
            <p className="text-xs text-muted-foreground">
              Exibida ao cliente depois de enviar as informações.
            </p>
            <Textarea
              rows={3}
              value={form.mensagem_final}
              onChange={(e) => setForm({ ...form, mensagem_final: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardContent className="space-y-4 p-5">
          <h3 className="text-sm font-semibold">Prazos e avisos</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Validade do link em dias (0 = sem prazo)</Label>
              <Input
                type="number"
                min={0}
                max={365}
                value={form.validade_dias}
                onChange={(e) => setForm({ ...form, validade_dias: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">
                Guardar documentos não usados por (dias, 0 = sem limite)
              </Label>
              <Input
                type="number"
                min={0}
                max={365}
                value={form.retencao_dias}
                onChange={(e) => setForm({ ...form, retencao_dias: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">
              Avisar por e-mail quando chegar uma resposta (separe por vírgula)
            </Label>
            <Input
              value={form.notificar_emails.join(", ")}
              placeholder="atendimento@escritorio.com, triagem@escritorio.com"
              onChange={(e) =>
                setForm({
                  ...form,
                  notificar_emails: e.target.value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">
              Perguntas sempre obrigatórias nos novos formulários (identificadores, separe por vírgula)
            </Label>
            <Input
              value={form.obrigatorios_padrao.join(", ")}
              placeholder="nome, telefone, cidade"
              onChange={(e) =>
                setForm({
                  ...form,
                  obrigatorios_padrao: e.target.value
                    .split(",")
                    .map((v) => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Button onClick={() => salvar.mutate(form)} disabled={salvar.isPending}>
        {salvar.isPending ? (
          <Loader2 className="mr-2 animate-spin" size={15} />
        ) : (
          <Save className="mr-2" size={15} />
        )}
        Salvar configurações
      </Button>
    </div>
  );
}
