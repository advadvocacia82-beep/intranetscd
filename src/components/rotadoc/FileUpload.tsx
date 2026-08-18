import { useCallback, useState } from 'react';
import { Upload } from 'lucide-react';

interface FileUploadProps {
  onFilesSelected: (files: File[]) => void;
  files: File[];
}

export const FileUpload = ({ onFilesSelected, files }: FileUploadProps) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setIsDragging(true);
    else if (e.type === 'dragleave') setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    onFilesSelected([...files, ...dropped]);
  }, [files, onFilesSelected]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) onFilesSelected([...files, ...Array.from(e.target.files)]);
  };

  return (
    <div
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      className={`relative border-2 border-dashed rounded-xl p-12 text-center transition-all ${
        isDragging ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-border hover:border-primary/50 hover:bg-muted/30'
      }`}
    >
      <input
        type="file"
        multiple
        accept="image/*,application/pdf,.heic,.heif,.doc,.docx"
        onChange={handleInput}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
      <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
      <p className="text-lg font-medium text-foreground mb-2">Arraste seus arquivos aqui</p>
      <p className="text-sm text-muted-foreground">ou clique para selecionar (JPG, PNG, WEBP, HEIC, PDF, DOCX) — até 100 MB por arquivo</p>
    </div>
  );
};
