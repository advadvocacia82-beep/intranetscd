import { useState } from "react";
import { BookOpen, Search, ArrowLeft, Star, Filter, TrendingUp, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import { toast } from "@/hooks/use-toast";

const JURISPRUDENCIA_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/jurisprudencia-search`;

const tribunais = [
  { value: "todos", label: "Todos os Tribunais" },
  { value: "stf", label: "STF" },
  { value: "stj", label: "STJ" },
  { value: "tst", label: "TST" },
  { value: "trf1", label: "TRF-1" },
  { value: "trf2", label: "TRF-2" },
  { value: "trf3", label: "TRF-3" },
  { value: "trf4", label: "TRF-4" },
  { value: "trf5", label: "TRF-5" },
  { value: "tjsp", label: "TJSP" },
  { value: "tjrj", label: "TJRJ" },
  { value: "tjmg", label: "TJMG" },
];

const tiposProcesso = [
  { value: "todos", label: "Todos os tipos" },
  { value: "recurso-especial", label: "Recurso Especial" },
  { value: "recurso-extraordinario", label: "Recurso Extraordinário" },
  { value: "apelacao", label: "Apelação" },
  { value: "agravo", label: "Agravo" },
  { value: "habeas-corpus", label: "Habeas Corpus" },
  { value: "mandado-seguranca", label: "Mandado de Segurança" },
  { value: "acao-civil-publica", label: "Ação Civil Pública" },
];

interface FavItem {
  id: string;
  query: string;
  tribunal: string;
  savedAt: Date;
}

export default function PesquisaJurisprudencialAvancada() {
  const [query, setQuery] = useState("");
  const [tribunal, setTribunal] = useState("todos");
  const [tipoProcesso, setTipoProcesso] = useState("todos");
  const [relator, setRelator] = useState("");
  const [periodoInicio, setPeriodoInicio] = useState("");
  const [periodoFim, setPeriodoFim] = useState("");
  const [assunto, setAssunto] = useState("");
  const [excluirTermos, setExcluirTermos] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [favoritos, setFavoritos] = useState<FavItem[]>([]);
  const [resultSource, setResultSource] = useState<string>("");

  const handleSearch = async () => {
    if (!query.trim()) {
      toast({ title: "Erro", description: "Digite um termo para pesquisa.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    setResultSource("");
    try {
      const resp = await fetch(JURISPRUDENCIA_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          query,
          tribunal: tribunais.find((t) => t.value === tribunal)?.label || "Todos",
          tipoProcesso: tiposProcesso.find((t) => t.value === tipoProcesso)?.label || "Todos",
          relator,
          periodoInicio,
          periodoFim,
          assunto,
          excluirTermos,
        }),
      });

      if (resp.status === 429) {
        throw new Error("Limite de requisições excedido. Tente novamente em alguns minutos.");
      }
      if (resp.status === 402) {
        throw new Error("Créditos insuficientes. Adicione créditos ao workspace.");
      }
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || "Erro ao buscar jurisprudência.");
      }

      const data = await resp.json();
      if (data.empty || !data.result) {
        setResult("");
        toast({ title: "Nenhum resultado", description: "Nenhuma jurisprudência encontrada para os termos informados." });
      } else {
        setResult(data.result);
        setResultSource(data.source === "api" ? "API de Jurisprudência" : "Inteligência Artificial");
      }
    } catch (err) {
      toast({
        title: "Erro na pesquisa",
        description: err instanceof Error ? err.message : "Erro ao buscar jurisprudência.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const addFavorito = () => {
    if (!query.trim()) return;
    const fav: FavItem = {
      id: crypto.randomUUID(),
      query,
      tribunal: tribunais.find((t) => t.value === tribunal)?.label || "Todos",
      savedAt: new Date(),
    };
    setFavoritos((prev) => [fav, ...prev]);
    toast({ title: "Adicionado aos favoritos" });
  };

  const removeFavorito = (id: string) => {
    setFavoritos((prev) => prev.filter((f) => f.id !== id));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link to="/ia/agentes">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
            <BookOpen className="w-7 h-7 text-primary" />
            Pesquisa Jurisprudencial Inteligente
          </h1>
          <p className="text-muted-foreground mt-1">
            Busca avançada com filtros inteligentes, análise de tendências e sumarização
          </p>
        </div>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <Input
                placeholder="Buscar jurisprudência... ex: direito autista inclusão escolar"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              />
            </div>
            <Select value={tribunal} onValueChange={setTribunal}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tribunais.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleSearch} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Search className="w-4 h-4 mr-1" />}
              Pesquisar
            </Button>
            <Button variant="outline" size="icon" onClick={addFavorito} title="Salvar pesquisa">
              <Star className="w-4 h-4" />
            </Button>
          </div>

          {/* Advanced Filters */}
          <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="text-xs">
                <Filter className="w-3 h-3 mr-1" /> Filtros Avançados
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 bg-muted/30 rounded-lg">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Tipo de Processo</label>
                  <Select value={tipoProcesso} onValueChange={setTipoProcesso}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {tiposProcesso.map((t) => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Relator</label>
                  <Input className="mt-1" placeholder="Nome do relator" value={relator} onChange={(e) => setRelator(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Assunto/Tags</label>
                  <Input className="mt-1" placeholder="Ex: dano moral, consumidor" value={assunto} onChange={(e) => setAssunto(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Período Inicial</label>
                  <Input className="mt-1" type="date" value={periodoInicio} onChange={(e) => setPeriodoInicio(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Período Final</label>
                  <Input className="mt-1" type="date" value={periodoFim} onChange={(e) => setPeriodoFim(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Excluir Termos</label>
                  <Input className="mt-1" placeholder="Termos a excluir" value={excluirTermos} onChange={(e) => setExcluirTermos(e.target.value)} />
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        {/* Results */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              Resultados e Análise de Tendências
              {resultSource && (
                <Badge variant="outline" className="ml-2 text-[10px]">
                  Fonte: {resultSource}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
                <span className="text-sm text-muted-foreground">Buscando jurisprudência...</span>
              </div>
            ) : result ? (
              <MarkdownRenderer content={result} />
            ) : (
              <p className="text-muted-foreground text-sm text-center py-12">
                Digite um termo de pesquisa e clique em "Pesquisar" para buscar jurisprudência com análise de tendências.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Favorites Sidebar */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Star className="w-4 h-4 text-yellow-500" /> Favoritos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {favoritos.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">Nenhum favorito salvo.</p>
            ) : (
              favoritos.map((fav) => (
                <div key={fav.id} className="p-2 rounded border bg-muted/20 hover:bg-muted/40 transition-colors">
                  <button
                    onClick={() => { setQuery(fav.query); }}
                    className="text-xs text-foreground hover:text-primary text-left w-full"
                  >
                    {fav.query}
                  </button>
                  <div className="flex items-center justify-between mt-1">
                    <Badge variant="outline" className="text-[10px]">{fav.tribunal}</Badge>
                    <button onClick={() => removeFavorito(fav.id)} className="text-[10px] text-muted-foreground hover:text-destructive">
                      remover
                    </button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
