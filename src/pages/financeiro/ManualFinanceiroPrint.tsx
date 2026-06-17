import ManualFinanceiroPage from "./ManualFinanceiroPage";

/**
 * Versão print-friendly do Manual: força todas as seções abertas e
 * dispara window.print() ao carregar. Reaproveita o mesmo conteúdo.
 */
export default function ManualFinanceiroPrint() {
  if (typeof window !== "undefined") {
    setTimeout(() => window.print(), 600);
  }
  return (
    <div className="bg-white text-black">
      <style>{`@media print { .print\\:hidden { display:none !important; } [data-state="closed"] > div { display:block !important; } }`}</style>
      <ManualFinanceiroPage />
    </div>
  );
}
