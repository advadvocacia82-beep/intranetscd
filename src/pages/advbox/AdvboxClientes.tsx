import { useState } from "react";
import { Users, Search, Loader2, Eye, Phone, Mail, MapPin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useAdvboxCustomers, useAdvboxCustomerById } from "@/hooks/useAdvbox";

export default function AdvboxClientes() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const params: Record<string, string> = { offset: String(offset) };
  if (search.trim()) params.name = search.trim();
  Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });

  const { data, isLoading, error } = useAdvboxCustomers(params);
  const { data: detail, isLoading: detailLoading } = useAdvboxCustomerById(selectedId ?? undefined);

  const customers = data?.data || [];
  const totalCount = data?.totalCount || 0;

  const handleSearch = () => setOffset(0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Users className="w-7 h-7 text-primary" />
          Clientes ADVBOX
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Consulte os contatos cadastrados no ADVBOX</p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-[200px]">
              <Input
                placeholder="Buscar por nome..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
            </div>
            <Input
              className="w-40"
              placeholder="E-mail"
              onChange={(e) => setFilters((f) => ({ ...f, email: e.target.value }))}
            />
            <Input
              className="w-40"
              placeholder="CPF/CNPJ"
              onChange={(e) => setFilters((f) => ({ ...f, identification: e.target.value }))}
            />
            <Input
              className="w-36"
              placeholder="Telefone"
              onChange={(e) => setFilters((f) => ({ ...f, phone: e.target.value }))}
            />
            <Button onClick={handleSearch}>
              <Search className="w-4 h-4 mr-2" />Buscar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <div className="text-center py-12 text-destructive text-sm">{(error as Error).message}</div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>E-mail</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Cidade</TableHead>
                    <TableHead>UF</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                        Nenhum cliente encontrado
                      </TableCell>
                    </TableRow>
                  ) : customers.map((c: any) => (
                    <TableRow key={c.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setSelectedId(c.id)}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-xs font-mono">{c.identification || "—"}</TableCell>
                      <TableCell className="text-xs">{c.email || "—"}</TableCell>
                      <TableCell className="text-xs">{c.cellphone || c.phone || "—"}</TableCell>
                      <TableCell className="text-xs">{c.city || "—"}</TableCell>
                      <TableCell><Badge variant="outline" className="text-[10px]">{c.state || "—"}</Badge></TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedId(c.id); }}>
                          <Eye className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Pagination */}
              <div className="flex items-center justify-between px-4 py-3 border-t">
                <span className="text-xs text-muted-foreground">{totalCount} cliente(s) encontrado(s)</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>
                    Anterior
                  </Button>
                  <Button size="sm" variant="outline" disabled={offset + 50 >= totalCount} onClick={() => setOffset(offset + 50)}>
                    Próximo
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Detail Dialog */}
      <Dialog open={!!selectedId} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Detalhes do Cliente</DialogTitle>
          </DialogHeader>
          {detailLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin" /></div>
          ) : detail ? (
            <div className="space-y-4">
              <h3 className="font-semibold text-lg">{detail.name}</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="w-4 h-4" />{detail.email || "—"}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="w-4 h-4" />{detail.cellphone || detail.phone || "—"}
                </div>
                <div className="flex items-center gap-2 text-muted-foreground col-span-2">
                  <MapPin className="w-4 h-4" />
                  {[detail.street, detail.region, detail.city, detail.state].filter(Boolean).join(", ") || "—"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-muted-foreground">CPF/CNPJ:</span> {detail.identification || "—"}</div>
                <div><span className="text-muted-foreground">Nascimento:</span> {detail.birthdate || "—"}</div>
                <div><span className="text-muted-foreground">Gênero:</span> {detail.gender || "—"}</div>
                <div><span className="text-muted-foreground">Estado Civil:</span> {detail.civil_status || "—"}</div>
                <div><span className="text-muted-foreground">Profissão:</span> {detail.occupation || "—"}</div>
                <div><span className="text-muted-foreground">Origem:</span> {detail.origin || "—"}</div>
              </div>
              {detail.notes && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Observações:</span>
                  <p className="mt-1">{detail.notes}</p>
                </div>
              )}
              {detail.lawsuits?.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground">Processos vinculados:</span>
                  <div className="mt-1 space-y-1">
                    {detail.lawsuits.map((l: any) => (
                      <Badge key={l.lawsuit_id} variant="secondary" className="mr-1 text-xs">
                        {l.process_number || `ID ${l.lawsuit_id}`}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
