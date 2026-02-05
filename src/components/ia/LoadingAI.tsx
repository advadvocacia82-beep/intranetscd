import { Brain, Loader2 } from "lucide-react";

interface LoadingAIProps {
  message?: string;
}

export default function LoadingAI({ message = "Processando com IA..." }: LoadingAIProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 space-y-4">
      <div className="relative">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
          <Brain className="w-8 h-8 text-primary" />
        </div>
        <Loader2 className="w-6 h-6 text-primary animate-spin absolute -top-1 -right-1" />
      </div>
      <p className="text-sm text-muted-foreground animate-pulse">{message}</p>
    </div>
  );
}
