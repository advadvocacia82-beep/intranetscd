import { useState } from "react";
import { BookOpen, Search, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import MarkdownRenderer from "@/components/ia/MarkdownRenderer";
import LoadingAI from "@/components/ia/LoadingAI";
import { callAI } from "@/lib/ai-client";
import { toast } from "@/hooks/use-toast";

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

export default function PesquisaJurisprudencial() {
  const [query, setQuery] = useState("");
  const [tribunal, setTribunal] = useState("todos");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) {
      toast({ title: "Erro", description: "Digite um termo para pesquisa.", variant: "destructive" });
      return;
    }
    setLoading(true);
    setResult("");
    try {
      const tribunalLabel = tribunais.find((t) => t.value === tribunal)?.label || "Todos";
      const content = `Pesquise jurisprudência sobre: "${query}"\nTribunal: ${tribunalLabel}\n\nApresente os resultados mais relevantes.`;
      const res = await callAI({ type: "research-jurisprudence", content });
      setResult(res);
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
            Pesquisa Jurisprudencial
          </h1>
          <p className="text-muted-foreground mt-1">
            Busque jurisprudência com filtros por tribunal e relevância
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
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
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={handleSearch} disabled={loading}>
              <Search className="w-4 h-4 mr-1" /> Pesquisar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resultados</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <LoadingAI message="Buscando jurisprudência..." />
          ) : result ? (
            <MarkdownRenderer content={result} />
          ) : (
            <p className="text-muted-foreground text-sm text-center py-12">
              Digite um termo de pesquisa e clique em "Pesquisar" para buscar jurisprudência.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
