import BibliotecaModelos from "@/components/modelos/BibliotecaModelos";
import { Button } from "@/components/ui/button";
import { ExternalLink, FolderOpen } from "lucide-react";

export default function MeusModelos() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex justify-end">
        <Button variant="outline" asChild>
          <a
            href="https://drive.google.com/drive/folders/1uFMTHqONzcTrEwlQN8ReA-hVj4ga00wU"
            target="_blank"
            rel="noopener noreferrer"
          >
            <FolderOpen className="mr-2 size-4" />
            Pasta de modelos no Drive
            <ExternalLink className="ml-2 size-4" />
          </a>
        </Button>
      </div>
      <BibliotecaModelos
        titulo="Meus modelos"
        subtitulo="Comece com um documento em branco ou crie modelos personalizados para o escritório."
        mostrarAcoesCriar
      />
    </div>
  );
}
