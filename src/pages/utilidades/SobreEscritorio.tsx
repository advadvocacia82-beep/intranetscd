import ModulePage from "@/components/layout/ModulePage";
import { Building2, Award, Scale, Users, Target, Eye, Heart } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import logo from "@/assets/logo-scd.jpeg";

const areasAtuacao = [
  "Direito Civil", "Direito Trabalhista", "Direito Empresarial",
  "Direito Tributário", "Direito Administrativo", "Direito do Consumidor",
];

export default function SobreEscritorio() {
  return (
    <ModulePage title="Sobre o Escritório" description="Conheça a ScD Advocacia" icon={Building2}>
      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <Card className="overflow-hidden">
          <CardContent className="flex flex-col md:flex-row items-center gap-6 p-8">
            <img src={logo} alt="ScD Advocacia" className="w-28 h-28 rounded-2xl object-cover shadow-lg" />
            <div>
              <h2 className="text-2xl font-bold text-foreground font-display">ScD Advocacia</h2>
              <p className="text-muted-foreground mt-2 leading-relaxed">
                Fundada com o compromisso de oferecer serviços jurídicos de excelência, a ScD Advocacia atua com ética,
                transparência e dedicação aos nossos clientes. Nossa equipe multidisciplinar está preparada para
                enfrentar os mais complexos desafios jurídicos.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Missão, Visão, Valores */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { icon: Target, title: "Missão", text: "Oferecer soluções jurídicas inovadoras e eficazes, promovendo a justiça e protegendo os interesses dos nossos clientes com ética e excelência." },
            { icon: Eye, title: "Visão", text: "Ser referência nacional em advocacia, reconhecida pela qualidade dos serviços, inovação tecnológica e compromisso com resultados." },
            { icon: Heart, title: "Valores", text: "Ética, transparência, compromisso, inovação, trabalho em equipe e respeito ao ser humano em todas as relações." },
          ].map((item) => (
            <Card key={item.title}>
              <CardHeader className="pb-2">
                <item.icon className="h-8 w-8 text-primary mb-2" />
                <CardTitle className="text-lg">{item.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Áreas de Atuação */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-primary" />
              <CardTitle>Áreas de Atuação</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {areasAtuacao.map((area) => (
                <div key={area} className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 text-sm font-medium">
                  <div className="w-2 h-2 rounded-full bg-primary shrink-0" />
                  {area}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Prêmios */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-primary" />
              <CardTitle>Prêmios e Reconhecimentos</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Informações sobre prêmios e reconhecimentos serão adicionadas em breve.
            </p>
          </CardContent>
        </Card>
      </div>
    </ModulePage>
  );
}
