import { useMemo, useState } from "react";
import ModulePage from "@/components/layout/ModulePage";
import { BookOpen, Search, Phone, Mail, MessageCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useColaboradores, useDepartamentos } from "@/hooks/useRH";

const STATUS_STYLE: Record<string, { dot: string; label: string }> = {
  ativo: { dot: "bg-emerald-500", label: "Disponível" },
  ferias: { dot: "bg-blue-500", label: "Em férias" },
  afastado: { dot: "bg-amber-500", label: "Afastado" },
  inativo: { dot: "bg-muted-foreground", label: "Inativo" },
};

export default function Diretorio() {
  const { data: colaboradores } = useColaboradores();
  const { data: departamentos } = useDepartamentos();
  const [search, setSearch] = useState("");
  const [setorFiltro, setSetorFiltro] = useState("todos");

  const setores = useMemo(() => {
    const s = new Set((colaboradores ?? []).map((c) => c.setor).filter(Boolean) as string[]);
    return Array.from(s).sort();
  }, [colaboradores]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return (colaboradores ?? [])
      .filter((c) => c.status !== "inativo")
      .filter((c) => setorFiltro === "todos" || c.setor === setorFiltro)
      .filter((c) =>
        !q ||
        c.nome.toLowerCase().includes(q) ||
        (c.cargo || "").toLowerCase().includes(q) ||
        (c.setor || "").toLowerCase().includes(q) ||
        (c.email_corporativo || "").toLowerCase().includes(q) ||
        (c.telefone || "").includes(q)
      )
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [colaboradores, search, setorFiltro]);

  const initials = (nome: string) => nome.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();
  const getDeptName = (id: string | null) => departamentos?.find((d) => d.id === id)?.nome || "";
  const waLink = (tel: string) => `https://wa.me/55${tel.replace(/\D/g, "").replace(/^55/, "")}`;

  return (
    <ModulePage title="Diretório Interno" description="Busque e fale com qualquer pessoa do escritório" icon={BookOpen}>
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
          <Input placeholder="Buscar por nome, cargo, setor, e-mail ou telefone..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={setorFiltro} onValueChange={setSetorFiltro}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os setores</SelectItem>
            {setores.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((c) => {
          const st = STATUS_STYLE[c.status] ?? STATUS_STYLE.ativo;
          return (
            <Card key={c.id} className="hover:shadow-md transition-shadow">
              <CardContent className="pt-6">
                <div className="flex items-start gap-4">
                  <div className="relative">
                    <Avatar className="h-12 w-12">
                      <AvatarFallback className="bg-primary text-primary-foreground">{initials(c.nome)}</AvatarFallback>
                    </Avatar>
                    <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-card ${st.dot}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{c.nome}</p>
                    <p className="text-sm text-muted-foreground truncate">{c.cargo || "—"}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {c.setor && <Badge variant="secondary" className="text-xs">{c.setor}</Badge>}
                      {c.departamento_id && <Badge variant="outline" className="text-xs">{getDeptName(c.departamento_id)}</Badge>}
                      <Badge variant="outline" className="text-xs">{st.label}</Badge>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {c.email_corporativo && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={`mailto:${c.email_corporativo}`}><Mail size={14} className="mr-1" /> E-mail</a>
                    </Button>
                  )}
                  {c.telefone && (
                    <>
                      <Button size="sm" variant="outline" asChild>
                        <a href={`tel:${c.telefone}`}><Phone size={14} className="mr-1" /> Ligar</a>
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <a href={waLink(c.telefone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} className="mr-1" /> WhatsApp</a>
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
        {!filtered.length && <p className="text-muted-foreground col-span-full text-center py-12">Nenhum colaborador encontrado.</p>}
      </div>
    </ModulePage>
  );
}
