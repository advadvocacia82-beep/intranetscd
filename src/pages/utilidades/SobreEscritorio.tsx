import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Building2, Award, Scale, Target, Eye, Heart, Edit, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useUserRole } from "@/hooks/useUserRole";
import { toast } from "sonner";
import logo from "@/assets/logo-scd.jpeg";

const areasAtuacao = [
  "Direito Civil", "Direito Trabalhista", "Direito Empresarial",
  "Direito Tributário", "Direito Administrativo", "Direito do Consumidor",
];

// Onda 4 — Sobre o Escritório com história e prêmios persistidos
export default function SobreEscritorio() {
  const qc = useQueryClient();
  const { isAdmin } = useUserRole();
  const [openHist, setOpenHist] = useState(false);
  const [openPremio, setOpenPremio] = useState(false);
  const [histText, setHistText] = useState("");
  const [premioForm, setPremioForm] = useState({ titulo: "", descricao: "", ano: "", foto_url: "" });

  const { data: cfg } = useQuery({
    queryKey: ["esc_cfg"],
    queryFn: async () => (await supabase.from("escritorio_config").select("*").maybeSingle()).data,
  });
  const { data: historia, isLoading: loadingH } = useQuery({
    queryKey: ["esc_historia"],
    queryFn: async () => (await supabase.from("escritorio_historia").select("*").maybeSingle()).data,
  });
  const { data: premios, isLoading: loadingP } = useQuery({
    queryKey: ["esc_premios"],
    queryFn: async () => (await supabase.from("escritorio_premios").select("*").order("ordem")).data ?? [],
  });

  const saveHistoria = useMutation({
    mutationFn: async () => {
      if (historia) {
        await supabase.from("escritorio_historia").update({ conteudo_md: histText }).eq("id", historia.id);
      } else {
        await supabase.from("escritorio_historia").insert({ conteudo_md: histText });
      }
    },
    onSuccess: () => { toast.success("História atualizada"); setOpenHist(false); qc.invalidateQueries({ queryKey: ["esc_historia"] }); },
  });
  const addPremio = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("escritorio_premios").insert({
        titulo: premioForm.titulo, descricao: premioForm.descricao,
        ano: premioForm.ano ? parseInt(premioForm.ano) : null, foto_url: premioForm.foto_url || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Prêmio adicionado"); setOpenPremio(false); setPremioForm({ titulo: "", descricao: "", ano: "", foto_url: "" }); qc.invalidateQueries({ queryKey: ["esc_premios"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const delPremio = useMutation({
    mutationFn: async (id: string) => { await supabase.from("escritorio_premios").delete().eq("id", id); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["esc_premios"] }),
  });

  return (
    <ModulePage title="Sobre o Escritório" description="Conheça a ScD Advocacia" icon={Building2}>
      <div className="max-w-4xl mx-auto space-y-8">
        <Card className="overflow-hidden">
          <CardContent className="flex flex-col md:flex-row items-center gap-6 p-8">
            <img src={logo} alt="ScD Advocacia" className="w-28 h-28 rounded-2xl object-cover shadow-lg" />
            <div>
              <h2 className="text-2xl font-bold text-foreground font-display">{cfg?.nome ?? "ScD Advocacia"}</h2>
              <p className="text-muted-foreground mt-2 leading-relaxed">{cfg?.descricao ?? "Fundada com o compromisso de oferecer serviços jurídicos de excelência."}</p>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { icon: Target, title: "Missão", text: cfg?.missao ?? "Oferecer soluções jurídicas inovadoras e eficazes." },
            { icon: Eye, title: "Visão", text: cfg?.visao ?? "Ser referência nacional em advocacia." },
            { icon: Heart, title: "Valores", text: cfg?.valores ?? "Ética, transparência, compromisso, inovação." },
          ].map((item) => (
            <Card key={item.title}>
              <CardHeader className="pb-2">
                <item.icon className="h-8 w-8 text-primary mb-2" />
                <CardTitle className="text-lg">{item.title}</CardTitle>
              </CardHeader>
              <CardContent><p className="text-sm text-muted-foreground leading-relaxed">{item.text}</p></CardContent>
            </Card>
          ))}
        </div>

        {/* Histórico/Timeline */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5 text-primary" />Nossa História</CardTitle>
            {isAdmin && (
              <Dialog open={openHist} onOpenChange={(o) => { setOpenHist(o); if (o) setHistText(historia?.conteudo_md ?? ""); }}>
                <DialogTrigger asChild><Button size="sm" variant="outline"><Edit className="w-4 h-4 mr-1" />Editar</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Editar história</DialogTitle></DialogHeader>
                  <Textarea rows={10} value={histText} onChange={e => setHistText(e.target.value)} placeholder="Conteúdo em markdown..." />
                  <Button onClick={() => saveHistoria.mutate()}>Salvar</Button>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            {loadingH ? <Skeleton className="h-24 w-full" /> : (
              <pre className="whitespace-pre-wrap text-sm text-foreground font-sans">{historia?.conteudo_md || "Conteúdo ainda não adicionado."}</pre>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><div className="flex items-center gap-2"><Scale className="h-5 w-5 text-primary" /><CardTitle>Áreas de Atuação</CardTitle></div></CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {areasAtuacao.map((area) => (
                <div key={area} className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 text-sm font-medium">
                  <div className="w-2 h-2 rounded-full bg-primary shrink-0" />{area}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Award className="h-5 w-5 text-primary" />Prêmios e Reconhecimentos</CardTitle>
            {isAdmin && (
              <Dialog open={openPremio} onOpenChange={setOpenPremio}>
                <DialogTrigger asChild><Button size="sm"><Plus className="w-4 h-4 mr-1" />Adicionar</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Novo prêmio</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <Input placeholder="Título" value={premioForm.titulo} onChange={e => setPremioForm({...premioForm, titulo: e.target.value})} />
                    <Textarea placeholder="Descrição" value={premioForm.descricao} onChange={e => setPremioForm({...premioForm, descricao: e.target.value})} />
                    <Input placeholder="Ano" type="number" value={premioForm.ano} onChange={e => setPremioForm({...premioForm, ano: e.target.value})} />
                    <Input placeholder="URL da foto (opcional)" value={premioForm.foto_url} onChange={e => setPremioForm({...premioForm, foto_url: e.target.value})} />
                    <Button className="w-full" onClick={() => addPremio.mutate()} disabled={!premioForm.titulo}>Adicionar</Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            {loadingP ? <Skeleton className="h-32 w-full" /> : !premios?.length ? (
              <p className="text-sm text-muted-foreground">Nenhum prêmio cadastrado ainda.</p>
            ) : (
              <div className="space-y-3">
                {premios.map((p: any) => (
                  <div key={p.id} className="flex gap-3 p-3 rounded-lg border">
                    {p.foto_url && <img src={p.foto_url} alt={p.titulo} className="w-16 h-16 rounded object-cover" />}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="font-semibold">{p.titulo} {p.ano && <span className="text-xs text-muted-foreground">({p.ano})</span>}</h4>
                        {isAdmin && <Button size="icon" variant="ghost" onClick={() => delPremio.mutate(p.id)}><Trash2 className="w-4 h-4" /></Button>}
                      </div>
                      {p.descricao && <p className="text-sm text-muted-foreground">{p.descricao}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
