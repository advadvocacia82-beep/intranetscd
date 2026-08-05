import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { Star, Search, UserPlus, MapPin, Briefcase, Mail, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCandidatos, useCreateCandidato, useUpdateCandidato } from "@/hooks/useRH";

const EMPTY = {
  nome: "", email: "", telefone: "", linkedin: "", habilidades: "", observacoes: "",
  cidade: "", estado: "", profissao: "", experiencia_anos: "", area_interesse: "",
};

export default function BancoTalentos() {
  const { data: candidatos, isLoading } = useCandidatos(true);
  const createCandidato = useCreateCandidato();
  const updateCandidato = useUpdateCandidato();
  const [search, setSearch] = useState("");
  const [areaFiltro, setAreaFiltro] = useState("todas");
  const [expFiltro, setExpFiltro] = useState("todas");
  const [soFavoritos, setSoFavoritos] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const areas = useMemo(() => {
    const s = new Set((candidatos ?? []).map((c) => c.area_interesse).filter(Boolean) as string[]);
    return Array.from(s).sort();
  }, [candidatos]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (candidatos ?? [])
      .filter((c) => !soFavoritos || c.favorito)
      .filter((c) => areaFiltro === "todas" || c.area_interesse === areaFiltro)
      .filter((c) => {
        if (expFiltro === "todas") return true;
        const anos = c.experiencia_anos ?? 0;
        if (expFiltro === "0-2") return anos <= 2;
        if (expFiltro === "3-5") return anos >= 3 && anos <= 5;
        return anos >= 6;
      })
      .filter((c) =>
        !q ||
        c.nome.toLowerCase().includes(q) ||
        (c.profissao || "").toLowerCase().includes(q) ||
        (c.cidade || "").toLowerCase().includes(q) ||
        (c.habilidades || []).some((h) => h.toLowerCase().includes(q))
      )
      .sort((a, b) => Number(b.favorito) - Number(a.favorito) || a.nome.localeCompare(b.nome));
  }, [candidatos, search, areaFiltro, expFiltro, soFavoritos]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createCandidato.mutate({
      nome: form.nome,
      email: form.email || null,
      telefone: form.telefone || null,
      linkedin: form.linkedin || null,
      cidade: form.cidade || null,
      estado: form.estado || null,
      profissao: form.profissao || null,
      area_interesse: form.area_interesse || null,
      experiencia_anos: form.experiencia_anos ? Number(form.experiencia_anos) : null,
      habilidades: form.habilidades ? form.habilidades.split(",").map((h) => h.trim()).filter(Boolean) : [],
      observacoes: form.observacoes || null,
      banco_talentos: true,
    } as any, {
      onSuccess: () => { setDialogOpen(false); setForm(EMPTY); },
    });
  };

  const total = candidatos?.length ?? 0;

  return (
    <ModulePage title="Banco de Talentos" description="Candidatos guardados para futuras oportunidades" icon={Star}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Total no banco</p><p className="text-2xl font-bold text-primary tabular-nums">{total}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Favoritos</p><p className="text-2xl font-bold tabular-nums">{candidatos?.filter((c) => c.favorito).length ?? 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Com currículo/LinkedIn</p><p className="text-2xl font-bold tabular-nums">{candidatos?.filter((c) => c.linkedin || c.curriculo_url).length ?? 0}</p></CardContent></Card>
        <Card><CardContent className="pt-6"><p className="text-sm text-muted-foreground">Áreas de interesse</p><p className="text-2xl font-bold tabular-nums">{areas.length}</p></CardContent></Card>
      </div>

      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar por nome, profissão, cidade ou habilidade..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={areaFiltro} onValueChange={setAreaFiltro}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Todas as áreas</SelectItem>
            {areas.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={expFiltro} onValueChange={setExpFiltro}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todas">Toda experiência</SelectItem>
            <SelectItem value="0-2">Até 2 anos</SelectItem>
            <SelectItem value="3-5">3 a 5 anos</SelectItem>
            <SelectItem value="6+">6 anos ou mais</SelectItem>
          </SelectContent>
        </Select>
        <Button variant={soFavoritos ? "default" : "outline"} onClick={() => setSoFavoritos((v) => !v)}>
          <Star size={16} className="mr-1" /> Favoritos
        </Button>
        <Button onClick={() => setDialogOpen(true)}><UserPlus size={16} className="mr-1" /> Novo Candidato</Button>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Nome</TableHead>
                <TableHead>Profissão / Área</TableHead>
                <TableHead>Local</TableHead>
                <TableHead>Exp.</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead>Habilidades</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : !filtered.length ? (
                <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">Nenhum candidato encontrado.</TableCell></TableRow>
              ) : filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Button
                      size="icon" variant="ghost" aria-label="Favoritar"
                      onClick={() => updateCandidato.mutate({ id: c.id, favorito: !c.favorito } as any)}
                    >
                      <Star size={16} className={c.favorito ? "fill-amber-400 text-amber-500" : "text-muted-foreground"} />
                    </Button>
                  </TableCell>
                  <TableCell className="font-medium">{c.nome}</TableCell>
                  <TableCell className="text-sm">
                    {c.profissao || "—"}
                    {c.area_interesse && <div className="text-xs text-muted-foreground">{c.area_interesse}</div>}
                  </TableCell>
                  <TableCell className="text-sm">
                    {c.cidade ? <span className="flex items-center gap-1"><MapPin size={12} /> {c.cidade}{c.estado ? `/${c.estado}` : ""}</span> : "—"}
                  </TableCell>
                  <TableCell className="text-sm tabular-nums">{c.experiencia_anos != null ? `${c.experiencia_anos} a` : "—"}</TableCell>
                  <TableCell className="text-sm">
                    <div className="flex gap-2">
                      {c.email && <a href={`mailto:${c.email}`} className="text-primary" aria-label="E-mail"><Mail size={14} /></a>}
                      {c.telefone && <a href={`tel:${c.telefone}`} className="text-primary" aria-label="Telefone"><Phone size={14} /></a>}
                      {c.linkedin && <a href={c.linkedin} target="_blank" rel="noopener noreferrer" className="text-primary" aria-label="LinkedIn"><Briefcase size={14} /></a>}
                      {!c.email && !c.telefone && !c.linkedin && "—"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap max-w-48">
                      {c.habilidades?.slice(0, 4).map((h, i) => <Badge key={i} variant="secondary" className="text-xs">{h}</Badge>)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" onClick={() => updateCandidato.mutate({ id: c.id, banco_talentos: false } as any)}>Remover</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Novo Candidato</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2"><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required /></div>
              <div><Label>E-mail</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div><Label>Telefone</Label><Input value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} /></div>
              <div><Label>Profissão</Label><Input value={form.profissao} onChange={(e) => setForm({ ...form, profissao: e.target.value })} /></div>
              <div><Label>Área de interesse</Label><Input value={form.area_interesse} onChange={(e) => setForm({ ...form, area_interesse: e.target.value })} placeholder="Jurídico, Financeiro..." /></div>
              <div><Label>Cidade</Label><Input value={form.cidade} onChange={(e) => setForm({ ...form, cidade: e.target.value })} /></div>
              <div><Label>Estado</Label><Input value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value })} maxLength={2} /></div>
              <div><Label>Anos de experiência</Label><Input type="number" min={0} value={form.experiencia_anos} onChange={(e) => setForm({ ...form, experiencia_anos: e.target.value })} /></div>
              <div><Label>LinkedIn</Label><Input value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." /></div>
              <div className="sm:col-span-2"><Label>Habilidades (separadas por vírgula)</Label><Input value={form.habilidades} onChange={(e) => setForm({ ...form, habilidades: e.target.value })} /></div>
              <div className="sm:col-span-2"><Label>Observações</Label><Textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} /></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={createCandidato.isPending}>Cadastrar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
