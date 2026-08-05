import { useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Search, Plus, Users, Briefcase, ArrowRight, History as HistoryIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useVagas, useCreateVaga, useUpdateVaga, useAplicacoes, useCreateAplicacao, useUpdateAplicacao, useCandidatos, useRegistrarEtapaAplicacao, useAplicacaoEventos, type RhVaga } from "@/hooks/useRH";

const ETAPAS = ["triagem", "entrevista_rh", "entrevista_tecnica", "proposta", "contratado", "reprovado"] as const;
const ETAPA_LABELS: Record<string, string> = { triagem: "Triagem", entrevista_rh: "Entrevista RH", entrevista_tecnica: "Entrevista Técnica", proposta: "Proposta", contratado: "Contratado", reprovado: "Reprovado" };
const ETAPA_COLORS: Record<string, string> = { triagem: "bg-blue-100 text-blue-800", entrevista_rh: "bg-purple-100 text-purple-800", entrevista_tecnica: "bg-indigo-100 text-indigo-800", proposta: "bg-yellow-100 text-yellow-800", contratado: "bg-green-100 text-green-800", reprovado: "bg-red-100 text-red-800" };

export default function RHRecrutamento() {
  const { data: vagas, isLoading: loadingVagas } = useVagas();
  const { data: aplicacoes } = useAplicacoes();
  const { data: candidatos } = useCandidatos();
  const createVaga = useCreateVaga();
  const updateVaga = useUpdateVaga();
  const createAplicacao = useCreateAplicacao();
  const updateAplicacao = useUpdateAplicacao();
  const registrarEtapa = useRegistrarEtapaAplicacao();

  const [search, setSearch] = useState("");
  const [selectedVaga, setSelectedVaga] = useState<RhVaga | null>(null);
  const [vagaDialogOpen, setVagaDialogOpen] = useState(false);
  const [vincularDialogOpen, setVincularDialogOpen] = useState(false);
  const [historicoApp, setHistoricoApp] = useState<{ id: string; nome: string } | null>(null);
  const [vagaForm, setVagaForm] = useState({ titulo: "", descricao: "", requisitos: "", tipo_contrato: "clt", faixa_salarial: "", status: "aberta" });

  const filteredVagas = vagas?.filter((v) => v.titulo.toLowerCase().includes(search.toLowerCase())) || [];
  const vagaAplicacoes = aplicacoes?.filter((a) => a.vaga_id === selectedVaga?.id) || [];
  const candidatosDisponiveis = candidatos?.filter((c) => !vagaAplicacoes.some((a) => a.candidato_id === c.id)) || [];

  const getAplicacoesCount = (vagaId: string) => aplicacoes?.filter((a) => a.vaga_id === vagaId).length || 0;

  const handleCreateVaga = (e: React.FormEvent) => {
    e.preventDefault();
    createVaga.mutate(vagaForm as any, { onSuccess: () => { setVagaDialogOpen(false); setVagaForm({ titulo: "", descricao: "", requisitos: "", tipo_contrato: "clt", faixa_salarial: "", status: "aberta" }); } });
  };

  const handleVincular = (candidatoId: string) => {
    if (!selectedVaga) return;
    createAplicacao.mutate({ candidato_id: candidatoId, vaga_id: selectedVaga.id, etapa: "triagem" } as any, { onSuccess: () => setVincularDialogOpen(false) });
  };

  const handleAvancarEtapa = (aplicacaoId: string, etapaAtual: string) => {
    const idx = ETAPAS.indexOf(etapaAtual as any);
    if (idx < ETAPAS.length - 2) {
      const proxima = ETAPAS[idx + 1];
      updateAplicacao.mutate({ id: aplicacaoId, etapa: proxima } as any);
      registrarEtapa.mutate({ aplicacao_id: aplicacaoId, etapa_anterior: etapaAtual, etapa_nova: proxima });
    }
  };

  const statusBadge = (s: string) => {
    const map: Record<string, string> = { aberta: "bg-green-100 text-green-800", pausada: "bg-yellow-100 text-yellow-800", encerrada: "bg-muted text-muted-foreground" };
    return <Badge className={map[s] || ""}>{s.charAt(0).toUpperCase() + s.slice(1)}</Badge>;
  };

  return (
    <ModulePage title="Recrutamento" description="Pipeline de seleção e vagas abertas" icon={Search}>
      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Vagas Abertas</p><p className="text-2xl font-bold text-primary">{vagas?.filter((v) => v.status === "aberta").length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total Candidatos</p><p className="text-2xl font-bold">{candidatos?.length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Em Processo</p><p className="text-2xl font-bold text-blue-600">{aplicacoes?.filter((a) => !["contratado", "reprovado"].includes(a.etapa)).length || 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Contratados</p><p className="text-2xl font-bold text-green-600">{aplicacoes?.filter((a) => a.etapa === "contratado").length || 0}</p></CardContent></Card>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} /><Input placeholder="Buscar vagas..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
        <Button onClick={() => setVagaDialogOpen(true)}><Plus size={16} className="mr-1" /> Nova Vaga</Button>
      </div>

      {/* Vagas List */}
      {!selectedVaga ? (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Vaga</TableHead><TableHead>Tipo</TableHead><TableHead>Faixa Salarial</TableHead><TableHead>Candidatos</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Ações</TableHead></TableRow></TableHeader>
              <TableBody>
                {loadingVagas ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow> :
                !filteredVagas.length ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma vaga cadastrada</TableCell></TableRow> :
                filteredVagas.map((v) => (
                  <TableRow key={v.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedVaga(v)}>
                    <TableCell className="font-medium">{v.titulo}</TableCell>
                    <TableCell className="capitalize">{v.tipo_contrato}</TableCell>
                    <TableCell>{v.faixa_salarial || "—"}</TableCell>
                    <TableCell><Badge variant="secondary">{getAplicacoesCount(v.id)}</Badge></TableCell>
                    <TableCell>{statusBadge(v.status)}</TableCell>
                    <TableCell className="text-right"><Button size="sm" variant="ghost"><ArrowRight size={16} /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        /* Pipeline View */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedVaga(null)}>← Voltar</Button>
              <h3 className="text-lg font-semibold mt-1">{selectedVaga.titulo}</h3>
              {selectedVaga.descricao && <p className="text-sm text-muted-foreground">{selectedVaga.descricao}</p>}
            </div>
            <Button size="sm" onClick={() => setVincularDialogOpen(true)}><Plus size={14} className="mr-1" /> Vincular Candidato</Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {ETAPAS.filter((e) => e !== "reprovado").map((etapa) => {
              const etapaApps = vagaAplicacoes.filter((a) => a.etapa === etapa);
              return (
                <Card key={etapa}>
                  <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <Badge className={ETAPA_COLORS[etapa]}>{ETAPA_LABELS[etapa]}</Badge>
                      <span className="text-muted-foreground">({etapaApps.length})</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-3 pb-3 space-y-2">
                    {etapaApps.map((app) => (
                      <div key={app.id} className="p-2 border rounded-lg text-sm space-y-1">
                        <p className="font-medium">{app.rh_candidatos?.nome || "Candidato"}</p>
                        <p className="text-xs text-muted-foreground">{app.rh_candidatos?.email}</p>
                        <div className="flex gap-1 pt-1 flex-wrap">
                          {etapa !== "contratado" && (
                            <>
                              <Button size="sm" variant="outline" className="h-6 text-xs" onClick={() => handleAvancarEtapa(app.id, etapa)}>Avançar</Button>
                              <Button
                                size="sm" variant="ghost" className="h-6 text-xs text-destructive"
                                onClick={() => {
                                  updateAplicacao.mutate({ id: app.id, etapa: "reprovado" } as any);
                                  registrarEtapa.mutate({ aplicacao_id: app.id, etapa_anterior: etapa, etapa_nova: "reprovado" });
                                }}
                              >Reprovar</Button>
                            </>
                          )}
                          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => setHistoricoApp({ id: app.id, nome: app.rh_candidatos?.nome || "Candidato" })}>
                            <HistoryIcon size={12} className="mr-1" /> Histórico
                          </Button>
                        </div>
                      </div>
                    ))}

                    {!etapaApps.length && <p className="text-xs text-muted-foreground text-center py-2">Vazio</p>}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Reprovados */}
          {vagaAplicacoes.some((a) => a.etapa === "reprovado") && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Reprovados ({vagaAplicacoes.filter((a) => a.etapa === "reprovado").length})</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {vagaAplicacoes.filter((a) => a.etapa === "reprovado").map((app) => (
                  <Badge key={app.id} variant="secondary">{app.rh_candidatos?.nome}</Badge>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Nova Vaga Dialog */}
      <Dialog open={vagaDialogOpen} onOpenChange={setVagaDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Vaga</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateVaga} className="space-y-4">
            <div><Label>Título *</Label><Input value={vagaForm.titulo} onChange={(e) => setVagaForm({ ...vagaForm, titulo: e.target.value })} required /></div>
            <div><Label>Descrição</Label><Textarea value={vagaForm.descricao} onChange={(e) => setVagaForm({ ...vagaForm, descricao: e.target.value })} /></div>
            <div><Label>Requisitos</Label><Textarea value={vagaForm.requisitos} onChange={(e) => setVagaForm({ ...vagaForm, requisitos: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Tipo Contrato</Label><Select value={vagaForm.tipo_contrato} onValueChange={(v) => setVagaForm({ ...vagaForm, tipo_contrato: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="clt">CLT</SelectItem><SelectItem value="pj">PJ</SelectItem><SelectItem value="estagio">Estágio</SelectItem></SelectContent></Select></div>
              <div><Label>Faixa Salarial</Label><Input value={vagaForm.faixa_salarial} onChange={(e) => setVagaForm({ ...vagaForm, faixa_salarial: e.target.value })} placeholder="Ex: R$ 3.000 - R$ 5.000" /></div>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setVagaDialogOpen(false)}>Cancelar</Button><Button type="submit" disabled={createVaga.isPending}>Criar Vaga</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Vincular Candidato Dialog */}
      <Dialog open={vincularDialogOpen} onOpenChange={setVincularDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Vincular Candidato à Vaga</DialogTitle></DialogHeader>
          {!candidatosDisponiveis.length ? <p className="text-sm text-muted-foreground text-center py-4">Nenhum candidato disponível. Cadastre no Banco de Talentos.</p> :
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {candidatosDisponiveis.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-3 border rounded-lg">
                <div><p className="font-medium text-sm">{c.nome}</p><p className="text-xs text-muted-foreground">{c.email || "Sem e-mail"}</p></div>
                <Button size="sm" onClick={() => handleVincular(c.id)}>Vincular</Button>
              </div>
            ))}
          </div>}
        </DialogContent>
      </Dialog>
      {/* Histórico do processo seletivo */}
      <Dialog open={!!historicoApp} onOpenChange={(o) => !o && setHistoricoApp(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Histórico — {historicoApp?.nome}</DialogTitle></DialogHeader>
          <HistoricoAplicacao aplicacaoId={historicoApp?.id} />
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}

function HistoricoAplicacao({ aplicacaoId }: { aplicacaoId?: string }) {
  const { data: eventos, isLoading } = useAplicacaoEventos(aplicacaoId);
  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (!eventos?.length) return <p className="text-sm text-muted-foreground">Nenhuma movimentação registrada ainda.</p>;
  return (
    <div className="space-y-3 max-h-72 overflow-y-auto">
      {(eventos as any[]).map((ev) => (
        <div key={ev.id} className="border-l-2 border-primary/40 pl-3 text-sm">
          <p className="font-medium">
            {ev.etapa_anterior ? `${ETAPA_LABELS[ev.etapa_anterior] ?? ev.etapa_anterior} → ` : ""}
            {ETAPA_LABELS[ev.etapa_nova] ?? ev.etapa_nova}
          </p>
          <p className="text-xs text-muted-foreground">{new Date(ev.created_at).toLocaleString("pt-BR")}</p>
          {ev.observacao && <p className="text-xs mt-1">{ev.observacao}</p>}
        </div>
      ))}
    </div>
  );
}
