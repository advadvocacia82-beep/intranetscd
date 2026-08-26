import { FolderOpen } from "lucide-react";

export default function DocumentosGerados() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-display font-bold text-foreground">Documentos gerados</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Todo documento emitido a partir de um modelo fica registrado aqui, com cliente, processo e situação.
        </p>
      </header>

      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
        <div className="mb-4 rounded-2xl bg-muted p-4">
          <FolderOpen className="text-muted-foreground" size={28} />
        </div>
        <h2 className="font-display text-lg font-semibold">Nenhum documento gerado ainda</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          A listagem completa, com filtros por cliente, processo, período e situação, entra no PASSO 6.
        </p>
      </div>
    </div>
  );
}
