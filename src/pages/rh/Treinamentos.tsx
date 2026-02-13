import { useState } from "react";
import { motion } from "framer-motion";
import { GraduationCap, BookOpen, Route, Award, Plus, Clock, Users, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useCursos, useCreateCurso, useDeleteCurso, useMinhasInscricoes, useInscreverCurso, useTrilhas, useCreateTrilha, useMinhasCertificacoes, useCreateCertificacao } from "@/hooks/useTreinamento";
import { useUserRole } from "@/hooks/useUserRole";
import { Link } from "react-router-dom";

export default function RHTreinamentos() {
  const { data: cursos = [], isLoading: loadingCursos } = useCursos();
  const { data: inscricoes = [], isLoading: loadingInsc } = useMinhasInscricoes();
  const { data: trilhas = [], isLoading: loadingTrilhas } = useTrilhas();
  const { data: certificacoes = [], isLoading: loadingCert } = useMinhasCertificacoes();
  const inscrever = useInscreverCurso();
  const criarCurso = useCreateCurso();
  const deleteCurso = useDeleteCurso();
  const criarTrilha = useCreateTrilha();
  const criarCert = useCreateCertificacao();
  const { isAdmin } = useUserRole();

  const [showCursoDialog, setShowCursoDialog] = useState(false);
  const [showTrilhaDialog, setShowTrilhaDialog] = useState(false);
  const [showCertDialog, setShowCertDialog] = useState(false);
  const [cursoForm, setCursoForm] = useState({ titulo: "", descricao: "", instrutor: "", duracao_horas: 0, area: "geral" });
  const [trilhaForm, setTrilhaForm] = useState({ nome: "", descricao: "" });
  const [certForm, setCertForm] = useState({ nome: "", data_emissao: "", data_validade: "", url_certificado: "" });
  const [busca, setBusca] = useState("");
  const [areaFiltro, setAreaFiltro] = useState("todas");

  const inscritoIds = new Set(inscricoes.map(i => i.curso_id));
  const emAndamento = inscricoes.filter(i => i.status === "em_andamento");

  const cursosFiltrados = cursos
    .filter(c => c.status === "ativo")
    .filter(c => !busca || c.titulo.toLowerCase().includes(busca.toLowerCase()))
    .filter(c => areaFiltro === "todas" || c.area === areaFiltro);

  const areas = [...new Set(cursos.map(c => c.area))];

  const handleCriarCurso = () => {
    criarCurso.mutate(cursoForm as any, { onSuccess: () => { setShowCursoDialog(false); setCursoForm({ titulo: "", descricao: "", instrutor: "", duracao_horas: 0, area: "geral" }); } });
  };
  const handleCriarTrilha = () => {
    criarTrilha.mutate(trilhaForm as any, { onSuccess: () => { setShowTrilhaDialog(false); setTrilhaForm({ nome: "", descricao: "" }); } });
  };
  const handleCriarCert = () => {
    criarCert.mutate({ ...certForm, tipo: "externa" } as any, { onSuccess: () => { setShowCertDialog(false); setCertForm({ nome: "", data_emissao: "", data_validade: "", url_certificado: "" }); } });
  };

  return (
    <div className="space-y-6 max-w-[1400px]">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-2">
            <GraduationCap className="w-6 h-6 text-primary" /> Treinamento e Desenvolvimento
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Catálogo de cursos, trilhas de aprendizado e certificações</p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowTrilhaDialog(true)}><Plus className="w-4 h-4 mr-1" /> Nova Trilha</Button>
            <Button size="sm" onClick={() => setShowCursoDialog(true)}><Plus className="w-4 h-4 mr-1" /> Novo Curso</Button>
          </div>
        )}
      </motion.div>

      {/* Quick stats */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg"><BookOpen className="w-5 h-5 text-primary" /></div>
          <div><p className="text-2xl font-bold">{cursos.length}</p><p className="text-xs text-muted-foreground">Cursos Disponíveis</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 bg-accent/50 rounded-lg"><BarChart3 className="w-5 h-5 text-accent-foreground" /></div>
          <div><p className="text-2xl font-bold">{emAndamento.length}</p><p className="text-xs text-muted-foreground">Em Andamento</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 bg-primary/10 rounded-lg"><Route className="w-5 h-5 text-primary" /></div>
          <div><p className="text-2xl font-bold">{trilhas.length}</p><p className="text-xs text-muted-foreground">Trilhas</p></div>
        </CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3">
          <div className="p-2 bg-accent/50 rounded-lg"><Award className="w-5 h-5 text-accent-foreground" /></div>
          <div><p className="text-2xl font-bold">{certificacoes.length}</p><p className="text-xs text-muted-foreground">Certificações</p></div>
        </CardContent></Card>
      </div>

      <Tabs defaultValue="catalogo">
        <TabsList>
          <TabsTrigger value="catalogo"><BookOpen className="w-4 h-4 mr-1" /> Catálogo</TabsTrigger>
          <TabsTrigger value="andamento"><BarChart3 className="w-4 h-4 mr-1" /> Em Andamento</TabsTrigger>
          <TabsTrigger value="trilhas"><Route className="w-4 h-4 mr-1" /> Trilhas</TabsTrigger>
          <TabsTrigger value="certificacoes"><Award className="w-4 h-4 mr-1" /> Certificações</TabsTrigger>
        </TabsList>

        {/* Catálogo */}
        <TabsContent value="catalogo" className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Input placeholder="Buscar curso..." value={busca} onChange={e => setBusca(e.target.value)} className="max-w-xs" />
            <Select value={areaFiltro} onValueChange={setAreaFiltro}>
              <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as áreas</SelectItem>
                {areas.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {loadingCursos ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{[1,2,3].map(i => <Skeleton key={i} className="h-48" />)}</div>
          ) : cursosFiltrados.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">Nenhum curso encontrado</CardContent></Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {cursosFiltrados.map(curso => (
                <Card key={curso.id} className="hover:shadow-md transition-shadow">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <Badge variant="secondary" className="text-[10px]">{curso.area}</Badge>
                      {inscritoIds.has(curso.id) && <Badge variant="default" className="text-[10px]">Inscrito</Badge>}
                    </div>
                    <CardTitle className="text-base">{curso.titulo}</CardTitle>
                    <CardDescription className="line-clamp-2">{curso.descricao || "Sem descrição"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      {curso.instrutor && <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {curso.instrutor}</span>}
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {curso.duracao_horas}h</span>
                    </div>
                    {!inscritoIds.has(curso.id) ? (
                      <Button size="sm" className="w-full" onClick={() => inscrever.mutate(curso.id)} disabled={inscrever.isPending}>
                        Inscrever-se
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" className="w-full" disabled>Já inscrito</Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Em Andamento */}
        <TabsContent value="andamento" className="space-y-4">
          {loadingInsc ? (
            <div className="space-y-3">{[1,2].map(i => <Skeleton key={i} className="h-20" />)}</div>
          ) : emAndamento.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">Nenhum curso em andamento</CardContent></Card>
          ) : (
            <div className="space-y-3">
              {emAndamento.map(insc => (
                <Card key={insc.id}>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-2 bg-primary/10 rounded-lg"><BookOpen className="w-5 h-5 text-primary" /></div>
                    <div className="flex-1">
                      <p className="font-medium text-sm">{insc.rh_cursos?.titulo || "Curso"}</p>
                      <p className="text-xs text-muted-foreground">{insc.rh_cursos?.area} • {insc.rh_cursos?.duracao_horas}h</p>
                      <div className="flex items-center gap-3 mt-2">
                        <Progress value={insc.progresso} className="flex-1 h-2" />
                        <span className="text-xs font-medium">{insc.progresso}%</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Trilhas */}
        <TabsContent value="trilhas" className="space-y-4">
          {loadingTrilhas ? (
            <div className="space-y-3">{[1,2].map(i => <Skeleton key={i} className="h-24" />)}</div>
          ) : trilhas.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">Nenhuma trilha cadastrada</CardContent></Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {trilhas.map(t => (
                <Card key={t.id} className="hover:shadow-md transition-shadow">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center gap-2"><Route className="w-4 h-4 text-primary" /> {t.nome}</CardTitle>
                    <CardDescription>{t.descricao || "Sem descrição"}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Badge variant="secondary">{t.status}</Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Certificações */}
        <TabsContent value="certificacoes" className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" variant="outline" onClick={() => setShowCertDialog(true)}>
              <Plus className="w-4 h-4 mr-1" /> Adicionar Certificação Externa
            </Button>
          </div>
          {loadingCert ? (
            <div className="space-y-3">{[1,2].map(i => <Skeleton key={i} className="h-20" />)}</div>
          ) : certificacoes.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">Nenhuma certificação registrada</CardContent></Card>
          ) : (
            <div className="space-y-3">
              {certificacoes.map(cert => (
                <Card key={cert.id}>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="p-2 bg-accent/50 rounded-lg"><Award className="w-5 h-5 text-accent-foreground" /></div>
                    <div className="flex-1">
                      <p className="font-medium text-sm">{cert.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        Emissão: {new Date(cert.data_emissao).toLocaleDateString("pt-BR")}
                        {cert.data_validade && ` • Validade: ${new Date(cert.data_validade).toLocaleDateString("pt-BR")}`}
                      </p>
                    </div>
                    <Badge variant={cert.tipo === "interna" ? "default" : "secondary"}>{cert.tipo}</Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Dialog Novo Curso */}
      <Dialog open={showCursoDialog} onOpenChange={setShowCursoDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Curso</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Título *</Label><Input value={cursoForm.titulo} onChange={e => setCursoForm(p => ({ ...p, titulo: e.target.value }))} /></div>
            <div><Label>Descrição</Label><Textarea value={cursoForm.descricao} onChange={e => setCursoForm(p => ({ ...p, descricao: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Instrutor</Label><Input value={cursoForm.instrutor} onChange={e => setCursoForm(p => ({ ...p, instrutor: e.target.value }))} /></div>
              <div><Label>Duração (horas)</Label><Input type="number" value={cursoForm.duracao_horas} onChange={e => setCursoForm(p => ({ ...p, duracao_horas: Number(e.target.value) }))} /></div>
            </div>
            <div><Label>Área</Label><Input value={cursoForm.area} onChange={e => setCursoForm(p => ({ ...p, area: e.target.value }))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCursoDialog(false)}>Cancelar</Button>
            <Button onClick={handleCriarCurso} disabled={!cursoForm.titulo || criarCurso.isPending}>Criar Curso</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Nova Trilha */}
      <Dialog open={showTrilhaDialog} onOpenChange={setShowTrilhaDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Nova Trilha de Aprendizado</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome *</Label><Input value={trilhaForm.nome} onChange={e => setTrilhaForm(p => ({ ...p, nome: e.target.value }))} /></div>
            <div><Label>Descrição</Label><Textarea value={trilhaForm.descricao} onChange={e => setTrilhaForm(p => ({ ...p, descricao: e.target.value }))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTrilhaDialog(false)}>Cancelar</Button>
            <Button onClick={handleCriarTrilha} disabled={!trilhaForm.nome || criarTrilha.isPending}>Criar Trilha</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Certificação Externa */}
      <Dialog open={showCertDialog} onOpenChange={setShowCertDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adicionar Certificação Externa</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Nome da Certificação *</Label><Input value={certForm.nome} onChange={e => setCertForm(p => ({ ...p, nome: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Data de Emissão *</Label><Input type="date" value={certForm.data_emissao} onChange={e => setCertForm(p => ({ ...p, data_emissao: e.target.value }))} /></div>
              <div><Label>Data de Validade</Label><Input type="date" value={certForm.data_validade} onChange={e => setCertForm(p => ({ ...p, data_validade: e.target.value }))} /></div>
            </div>
            <div><Label>URL do Certificado</Label><Input value={certForm.url_certificado} onChange={e => setCertForm(p => ({ ...p, url_certificado: e.target.value }))} placeholder="https://..." /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCertDialog(false)}>Cancelar</Button>
            <Button onClick={handleCriarCert} disabled={!certForm.nome || !certForm.data_emissao || criarCert.isPending}>Adicionar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
