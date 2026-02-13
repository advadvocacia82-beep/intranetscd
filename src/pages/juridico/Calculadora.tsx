import { useState } from "react";
import { Calculator } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format, differenceInDays, differenceInMonths, differenceInYears, addMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";

function DateField({ label, value, onChange }: { label: string; value?: Date; onChange: (d: Date | undefined) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !value && "text-muted-foreground")}>
            <CalendarIcon className="mr-2 h-4 w-4" />
            {value ? format(value, "dd/MM/yyyy") : "Selecione..."}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={value} onSelect={onChange} locale={ptBR} className="p-3 pointer-events-auto" />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function NumField({ label, value, onChange, prefix }: { label: string; value: string; onChange: (v: string) => void; prefix?: string }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="relative">
        {prefix && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">{prefix}</span>}
        <Input type="number" step="0.01" value={value} onChange={(e) => onChange(e.target.value)} className={prefix ? "pl-10" : ""} />
      </div>
    </div>
  );
}

function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-2 border-b last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-medium">{value}</span>
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// =================== Trabalhista ===================
function CalculadoraTrabalhista() {
  const [salario, setSalario] = useState("");
  const [admissao, setAdmissao] = useState<Date>();
  const [demissao, setDemissao] = useState<Date>();
  const [feriasVencidas, setFeriasVencidas] = useState("0");
  const [result, setResult] = useState<Record<string, number> | null>(null);

  const calcular = () => {
    const sal = parseFloat(salario) || 0;
    if (!admissao || !demissao || sal <= 0) return;

    const mesesTrab = differenceInMonths(demissao, admissao);
    const mesesProp = mesesTrab % 12;
    const anosTrab = differenceInYears(demissao, admissao);

    const salDia = sal / 30;
    const diasTrab = differenceInDays(demissao, admissao);

    // Saldo de salário (dias do último mês)
    const diaUltimoMes = demissao.getDate();
    const saldoSalario = salDia * diaUltimoMes;

    // 13º proporcional
    const decimoTerceiro = (sal / 12) * mesesProp;

    // Férias proporcionais + 1/3
    const feriasProp = (sal / 12) * mesesProp;
    const tercoFerias = feriasProp / 3;

    // Férias vencidas + 1/3
    const fv = parseInt(feriasVencidas) || 0;
    const feriasVenc = fv * sal;
    const tercoFeriasVenc = feriasVenc / 3;

    // Aviso prévio (30 dias + 3 dias por ano)
    const diasAviso = Math.min(30 + anosTrab * 3, 90);
    const avisoPrevio = salDia * diasAviso;

    // FGTS + multa 40%
    const fgtsTotal = sal * 0.08 * mesesTrab;
    const multaFGTS = fgtsTotal * 0.4;

    const total = saldoSalario + decimoTerceiro + feriasProp + tercoFerias + feriasVenc + tercoFeriasVenc + avisoPrevio + fgtsTotal + multaFGTS;

    setResult({
      saldoSalario, decimoTerceiro, feriasProp, tercoFerias, feriasVenc, tercoFeriasVenc,
      diasAviso, avisoPrevio, fgtsTotal, multaFGTS, total, mesesTrab,
    });
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-4">
        <NumField label="Salário Base" value={salario} onChange={setSalario} prefix="R$" />
        <DateField label="Data de Admissão" value={admissao} onChange={setAdmissao} />
        <DateField label="Data de Demissão" value={demissao} onChange={setDemissao} />
        <NumField label="Férias Vencidas (períodos)" value={feriasVencidas} onChange={setFeriasVencidas} />
        <Button onClick={calcular} className="w-full">Calcular</Button>
      </div>
      {result && (
        <Card>
          <CardHeader><CardTitle className="text-base">Resultado — {result.mesesTrab} meses trabalhados</CardTitle></CardHeader>
          <CardContent>
            <ResultRow label="Saldo de Salário" value={fmt(result.saldoSalario)} />
            <ResultRow label="13º Proporcional" value={fmt(result.decimoTerceiro)} />
            <ResultRow label="Férias Proporcionais" value={fmt(result.feriasProp)} />
            <ResultRow label="1/3 Férias Proporcionais" value={fmt(result.tercoFerias)} />
            <ResultRow label="Férias Vencidas" value={fmt(result.feriasVenc)} />
            <ResultRow label="1/3 Férias Vencidas" value={fmt(result.tercoFeriasVenc)} />
            <ResultRow label={`Aviso Prévio (${result.diasAviso}d)`} value={fmt(result.avisoPrevio)} />
            <ResultRow label="FGTS Depositado" value={fmt(result.fgtsTotal)} />
            <ResultRow label="Multa FGTS (40%)" value={fmt(result.multaFGTS)} />
            <div className="flex justify-between pt-3 mt-2 border-t-2">
              <span className="font-bold">Total Estimado</span>
              <span className="font-bold text-primary">{fmt(result.total)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// =================== Correção Monetária ===================
function CalculadoraCorrecao() {
  const [valor, setValor] = useState("");
  const [dataInicial, setDataInicial] = useState<Date>();
  const [dataFinal, setDataFinal] = useState<Date>();
  const [indice, setIndice] = useState("ipca");
  const [juros, setJuros] = useState("1");
  const [result, setResult] = useState<Record<string, number> | null>(null);

  // Taxas aproximadas mensais
  const taxasCorrecao: Record<string, number> = { ipca: 0.0045, inpc: 0.0042, selic: 0.0087 };
  const taxasJuros: Record<string, number> = { "1": 0.01, "0.5": 0.005, selic: 0.0087 };

  const calcular = () => {
    const v = parseFloat(valor) || 0;
    if (!dataInicial || !dataFinal || v <= 0) return;
    const meses = Math.max(differenceInMonths(dataFinal, dataInicial), 1);
    const taxaC = taxasCorrecao[indice] || 0.0045;
    const taxaJ = taxasJuros[juros] || 0.01;
    const correcao = v * Math.pow(1 + taxaC, meses) - v;
    const jurosVal = (v + correcao) * taxaJ * meses;
    const total = v + correcao + jurosVal;
    setResult({ valorOriginal: v, correcao, jurosVal, total, meses });
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-4">
        <NumField label="Valor Original" value={valor} onChange={setValor} prefix="R$" />
        <DateField label="Data Inicial" value={dataInicial} onChange={setDataInicial} />
        <DateField label="Data Final" value={dataFinal} onChange={setDataFinal} />
        <div className="space-y-1.5">
          <Label>Índice de Correção</Label>
          <Select value={indice} onValueChange={setIndice}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ipca">IPCA-E</SelectItem>
              <SelectItem value="inpc">INPC</SelectItem>
              <SelectItem value="selic">Selic</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Juros</Label>
          <Select value={juros} onValueChange={setJuros}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="1">1% ao mês</SelectItem>
              <SelectItem value="0.5">0,5% ao mês</SelectItem>
              <SelectItem value="selic">Selic</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={calcular} className="w-full">Calcular</Button>
      </div>
      {result && (
        <Card>
          <CardHeader><CardTitle className="text-base">Resultado — {result.meses} meses</CardTitle></CardHeader>
          <CardContent>
            <ResultRow label="Valor Original" value={fmt(result.valorOriginal)} />
            <ResultRow label="Correção Monetária" value={fmt(result.correcao)} />
            <ResultRow label="Juros" value={fmt(result.jurosVal)} />
            <div className="flex justify-between pt-3 mt-2 border-t-2">
              <span className="font-bold">Valor Atualizado</span>
              <span className="font-bold text-primary">{fmt(result.total)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// =================== Honorários ===================
function CalculadoraHonorarios() {
  const [valorCausa, setValorCausa] = useState("");
  const [percSucumbencia, setPercSucumbencia] = useState("10");
  const [percContratual, setPercContratual] = useState("20");
  const [result, setResult] = useState<Record<string, number> | null>(null);

  const calcular = () => {
    const v = parseFloat(valorCausa) || 0;
    if (v <= 0) return;
    const sucumbencia = v * ((parseFloat(percSucumbencia) || 0) / 100);
    const contratual = v * ((parseFloat(percContratual) || 0) / 100);
    setResult({ valorCausa: v, sucumbencia, contratual, total: sucumbencia + contratual });
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-4">
        <NumField label="Valor da Causa / Condenação" value={valorCausa} onChange={setValorCausa} prefix="R$" />
        <NumField label="Honorários Sucumbenciais (%)" value={percSucumbencia} onChange={setPercSucumbencia} />
        <NumField label="Honorários Contratuais (%)" value={percContratual} onChange={setPercContratual} />
        <Button onClick={calcular} className="w-full">Calcular</Button>
      </div>
      {result && (
        <Card>
          <CardHeader><CardTitle className="text-base">Resultado</CardTitle></CardHeader>
          <CardContent>
            <ResultRow label="Valor Base" value={fmt(result.valorCausa)} />
            <ResultRow label="Honorários Sucumbenciais" value={fmt(result.sucumbencia)} />
            <ResultRow label="Honorários Contratuais" value={fmt(result.contratual)} />
            <div className="flex justify-between pt-3 mt-2 border-t-2">
              <span className="font-bold">Total Honorários</span>
              <span className="font-bold text-primary">{fmt(result.total)}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// =================== Custas ===================
function CalculadoraCustas() {
  const [estado, setEstado] = useState("SP");
  const [tipoAcao, setTipoAcao] = useState("civel");
  const [valorCausa, setValorCausa] = useState("");
  const [result, setResult] = useState<Record<string, number> | null>(null);

  // Tabela simplificada de custas (valores aproximados)
  const tabelaCustas: Record<string, Record<string, { percentual: number; minimo: number; maximo: number }>> = {
    SP: { civel: { percentual: 0.01, minimo: 106.2, maximo: 98220 }, trabalhista: { percentual: 0, minimo: 0, maximo: 0 }, criminal: { percentual: 0, minimo: 0, maximo: 0 } },
    RJ: { civel: { percentual: 0.01, minimo: 83.45, maximo: 72340 }, trabalhista: { percentual: 0, minimo: 0, maximo: 0 }, criminal: { percentual: 0, minimo: 0, maximo: 0 } },
    MG: { civel: { percentual: 0.01, minimo: 60, maximo: 55000 }, trabalhista: { percentual: 0, minimo: 0, maximo: 0 }, criminal: { percentual: 0, minimo: 0, maximo: 0 } },
    BA: { civel: { percentual: 0.01, minimo: 50, maximo: 45000 }, trabalhista: { percentual: 0, minimo: 0, maximo: 0 }, criminal: { percentual: 0, minimo: 0, maximo: 0 } },
  };

  const estados = ["AC","AL","AM","AP","BA","CE","DF","ES","GO","MA","MG","MS","MT","PA","PB","PE","PI","PR","RJ","RN","RO","RR","RS","SC","SE","SP","TO"];

  const calcular = () => {
    const v = parseFloat(valorCausa) || 0;
    if (v <= 0) return;
    const tabela = tabelaCustas[estado] || tabelaCustas["SP"];
    const regra = tabela[tipoAcao] || tabela["civel"];

    if (regra.percentual === 0) {
      setResult({ custasIniciais: 0, taxaMandato: 0, total: 0 });
      return;
    }

    let custasIniciais = v * regra.percentual;
    custasIniciais = Math.max(custasIniciais, regra.minimo);
    custasIniciais = Math.min(custasIniciais, regra.maximo);

    const taxaMandato = custasIniciais * 0.1;
    const total = custasIniciais + taxaMandato;

    setResult({ custasIniciais, taxaMandato, total });
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label>Estado</Label>
          <Select value={estado} onValueChange={setEstado}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{estados.map(uf => <SelectItem key={uf} value={uf}>{uf}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Tipo de Ação</Label>
          <Select value={tipoAcao} onValueChange={setTipoAcao}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="civel">Cível</SelectItem>
              <SelectItem value="trabalhista">Trabalhista</SelectItem>
              <SelectItem value="criminal">Criminal</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <NumField label="Valor da Causa" value={valorCausa} onChange={setValorCausa} prefix="R$" />
        <Button onClick={calcular} className="w-full">Calcular</Button>
        <p className="text-xs text-muted-foreground">* Valores aproximados. Consulte a tabela oficial do tribunal para valores exatos.</p>
      </div>
      {result && (
        <Card>
          <CardHeader><CardTitle className="text-base">Resultado — {estado}</CardTitle></CardHeader>
          <CardContent>
            {result.total === 0 ? (
              <p className="text-sm text-muted-foreground py-4">Ações {tipoAcao === "trabalhista" ? "trabalhistas" : "criminais"} geralmente não possuem custas iniciais.</p>
            ) : (
              <>
                <ResultRow label="Custas Iniciais" value={fmt(result.custasIniciais)} />
                <ResultRow label="Taxa de Mandato" value={fmt(result.taxaMandato)} />
                <div className="flex justify-between pt-3 mt-2 border-t-2">
                  <span className="font-bold">Total Estimado</span>
                  <span className="font-bold text-primary">{fmt(result.total)}</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// =================== Main ===================
export default function JuridicoCalculadora() {
  return (
    <div className="space-y-6 max-w-[1000px]">
      <div>
        <h1 className="text-2xl font-display font-bold text-foreground flex items-center gap-3">
          <Calculator className="w-7 h-7 text-primary" />
          Calculadora Jurídica
        </h1>
        <p className="text-sm text-muted-foreground mt-1">Cálculos trabalhistas, correção monetária, honorários e custas</p>
      </div>

      <Tabs defaultValue="trabalhista" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="trabalhista">Trabalhista</TabsTrigger>
          <TabsTrigger value="correcao">Correção/Juros</TabsTrigger>
          <TabsTrigger value="honorarios">Honorários</TabsTrigger>
          <TabsTrigger value="custas">Custas</TabsTrigger>
        </TabsList>
        <TabsContent value="trabalhista" className="mt-6"><CalculadoraTrabalhista /></TabsContent>
        <TabsContent value="correcao" className="mt-6"><CalculadoraCorrecao /></TabsContent>
        <TabsContent value="honorarios" className="mt-6"><CalculadoraHonorarios /></TabsContent>
        <TabsContent value="custas" className="mt-6"><CalculadoraCustas /></TabsContent>
      </Tabs>
    </div>
  );
}
