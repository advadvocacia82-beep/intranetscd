import { dataBrDeIso } from "@/lib/prazos-processuais";
import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import ModulePage from "@/components/layout/ModulePage";
import { useDecisoesFavoraveis } from "@/hooks/useDecisoesFavoraveis";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Search, Eye, Pencil, Trash2, Gavel } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const AREAS = ["Cível", "Trabalhista", "Tributário", "Penal", "Administrativo", "Previdenciário", "Ambiental", "Consumidor"];
const TIPOS_ACAO = ["Indenizatória", "Revisional", "Execução", "Mandado de Segurança", "Habeas Corpus", "Ação Civil Pública", "Recurso Especial", "Recurso Extraordinário"];
const TRIBUNAIS = ["TJSP", "TJRJ", "TJMG", "TJRS", "TRF1", "TRF2", "TRF3", "TRF4", "TRF5", "TST", "STJ", "STF"];

const currentYear = new Date().getFullYear();
const ANOS = Array.from({ length: 6 }, (_, i) => String(currentYear - i));

export default function DecisoesFavoraveis() {
  const { decisoes, isLoading, deleteDecisao } = useDecisoesFavoraveis();
  const [search, setSearch] = useState("");
  const [filterArea, setFilterArea] = useState("all");
  const [filterTipoAcao, setFilterTipoAcao] = useState("all");
  const [filterTribunal, setFilterTribunal] = useState("all");
  const [filterAno, setFilterAno] = useState("all");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const perPage = 10;

  const filtered = useMemo(() => {
    return decisoes.filter((d: any) => {
      const matchSearch = !search || d.titulo.toLowerCase().includes(search.toLowerCase()) || d.numero_processo.toLowerCase().includes(search.toLowerCase());
      const matchArea = filterArea === "all" || d.area_direito === filterArea;
      const matchTipo = filterTipoAcao === "all" || d.tipo_acao === filterTipoAcao;
      const matchTribunal = filterTribunal === "all" || d.tribunal === filterTribunal;
      const matchAno = filterAno === "all" || d.data_decisao?.startsWith(filterAno);
      return matchSearch && matchArea && matchTipo && matchTribunal && matchAno;
    });
  }, [decisoes, search, filterArea, filterTipoAcao, filterTribunal, filterAno]);

  const totalPages = Math.ceil(filtered.length / perPage);
  const paginated = filtered.slice(page * perPage, (page + 1) * perPage);

  const handleDelete = () => {
    if (deleteId) {
      deleteDecisao.mutate(deleteId);
      setDeleteId(null);
    }
  };

  return (
    <ModulePage title="Banco de Decisões Favoráveis" description="Repositório de decisões judiciais favoráveis" icon={Gavel}>
      <div className="space-y-4">
        {/* Actions Bar */}
        <div className="flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por título ou nº do processo..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} className="pl-9" />
          </div>
          <Link to="/juridico/decisoes-favoraveis/nova">
            <Button><Plus className="mr-2 h-4 w-4" /> Adicionar Nova Decisão</Button>
          </Link>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <Select value={filterArea} onValueChange={(v) => { setFilterArea(v); setPage(0); }}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Área do Direito" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as Áreas</SelectItem>
              {AREAS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterTipoAcao} onValueChange={(v) => { setFilterTipoAcao(v); setPage(0); }}>
            <SelectTrigger className="w-[180px]"><SelectValue placeholder="Tipo de Ação" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Tipos</SelectItem>
              {TIPOS_ACAO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterTribunal} onValueChange={(v) => { setFilterTribunal(v); setPage(0); }}>
            <SelectTrigger className="w-[150px]"><SelectValue placeholder="Tribunal" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Tribunais</SelectItem>
              {TRIBUNAIS.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterAno} onValueChange={(v) => { setFilterAno(v); setPage(0); }}>
            <SelectTrigger className="w-[130px]"><SelectValue placeholder="Ano" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Anos</SelectItem>
              {ANOS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nº Processo</TableHead>
                <TableHead>Título/Assunto</TableHead>
                <TableHead>Área</TableHead>
                <TableHead>Tribunal</TableHead>
                <TableHead>Data da Decisão</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>
              ) : paginated.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhuma decisão encontrada</TableCell></TableRow>
              ) : (
                paginated.map((d: any) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-mono text-xs">{d.numero_processo}</TableCell>
                    <TableCell className="max-w-[250px] truncate">{d.titulo}</TableCell>
                    <TableCell><Badge variant="secondary">{d.area_direito}</Badge></TableCell>
                    <TableCell>{d.tribunal}</TableCell>
                    <TableCell>{d.data_decisao ? dataBrDeIso(d.data_decisao) : "-"}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Link to={`/juridico/decisoes-favoraveis/${d.id}`}>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                        </Link>
                        <Link to={`/juridico/decisoes-favoraveis/${d.id}/editar`}>
                          <Button variant="ghost" size="icon"><Pencil className="h-4 w-4" /></Button>
                        </Link>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteId(d.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{filtered.length} resultado(s)</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</Button>
              <span className="flex items-center text-sm px-2">Página {page + 1} de {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>Próxima</Button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Dialog */}
      <Dialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Confirmar exclusão</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Tem certeza de que deseja excluir esta decisão? Esta ação não pode ser desfeita.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={handleDelete}>Excluir</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ModulePage>
  );
}
