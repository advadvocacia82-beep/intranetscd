import { useNavigate, useParams } from "react-router-dom";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Placeholder do PASSO 5. Mantém os links da biblioteca funcionando. */
export default function GerarDocumento() {
  const { templateId } = useParams<{ templateId: string }>();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-16 text-center">
      <div className="mx-auto w-fit rounded-2xl bg-muted p-4">
        <FilePlus2 className="text-muted-foreground" size={28} />
      </div>
      <h1 className="font-display text-xl font-semibold">Gerar documento</h1>
      <p className="text-sm text-muted-foreground">
        O painel de preenchimento automático com cliente, processo e campos manuais entra no PASSO 5.
        {templateId && templateId !== "novo"
          ? ` Modelo selecionado: ${templateId}.`
          : " Documento em branco."}
      </p>
      <Button variant="outline" onClick={() => navigate("/modelos")}>
        Voltar para a biblioteca
      </Button>
    </div>
  );
}
