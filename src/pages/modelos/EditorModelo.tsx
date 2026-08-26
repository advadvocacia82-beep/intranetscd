import { useNavigate, useParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Placeholder do PASSO 4. Mantém os links da biblioteca funcionando. */
export default function EditorModelo() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl space-y-4 py-16 text-center">
      <div className="mx-auto w-fit rounded-2xl bg-muted p-4">
        <Pencil className="text-muted-foreground" size={28} />
      </div>
      <h1 className="font-display text-xl font-semibold">Editor de modelo</h1>
      <p className="text-sm text-muted-foreground">
        O editor de texto com pílulas de variável entra no PASSO 4.
        {id && id !== "novo" ? ` Modelo selecionado: ${id}.` : " Nenhum modelo aberto."}
      </p>
      <Button variant="outline" onClick={() => navigate("/modelos")}>
        Voltar para a biblioteca
      </Button>
    </div>
  );
}
