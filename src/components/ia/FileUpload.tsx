import { useState, useCallback } from "react";
import { Upload, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FileUploadProps {
  onFileContent: (content: string, fileName: string) => void;
  accept?: string;
  label?: string;
  description?: string;
}

export default function FileUpload({
  onFileContent,
  accept = ".txt,.md,.doc,.docx,.pdf",
  label = "Upload de Documento",
  description = "Arraste um arquivo ou clique para selecionar (TXT, MD, DOC)",
}: FileUploadProps) {
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);

  const readFile = useCallback(
    async (f: File) => {
      setIsReading(true);
      setFile(f);
      try {
        const text = await f.text();
        onFileContent(text, f.name);
      } catch {
        onFileContent(
          `[Não foi possível ler o arquivo ${f.name}. Envie o conteúdo como texto.]`,
          f.name
        );
      } finally {
        setIsReading(false);
      }
    },
    [onFileContent]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile) readFile(droppedFile);
    },
    [readFile]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0];
      if (selectedFile) readFile(selectedFile);
    },
    [readFile]
  );

  const removeFile = () => {
    setFile(null);
  };

  return (
    <div className="space-y-2">
      <label className="text-sm font-medium text-foreground">{label}</label>
      {file ? (
        <div className="flex items-center gap-3 p-3 rounded-lg border bg-muted/50">
          <FileText className="w-5 h-5 text-primary shrink-0" />
          <span className="text-sm truncate flex-1">{file.name}</span>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={removeFile}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary/50 hover:bg-muted/30"
          )}
          onClick={() => document.getElementById("file-upload-input")?.click()}
        >
          <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">{description}</p>
          {isReading && <p className="text-xs text-primary mt-2">Lendo arquivo...</p>}
          <input
            id="file-upload-input"
            type="file"
            accept={accept}
            onChange={handleChange}
            className="hidden"
          />
        </div>
      )}
    </div>
  );
}
