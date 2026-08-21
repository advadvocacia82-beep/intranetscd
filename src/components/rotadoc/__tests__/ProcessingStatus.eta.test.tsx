import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ProcessingStatus } from '../ProcessingStatus';
import { textoConcluidoEm, textoTempoRestante } from '@/lib/eta';

const noop = () => {};

describe('ETA do RotaDoc', () => {
  it('formata restante em segundos e minutos', () => {
    expect(textoTempoRestante(4000, 0.25)).toBe('~12s restantes');
    expect(textoTempoRestante(20000, 0.2)).toBe('~1min 20s restantes');
  });

  it('mostra "Processando…" abaixo de 5%', () => {
    expect(textoTempoRestante(1000, 0.02)).toBe('Processando…');
  });

  it('formata conclusão', () => {
    expect(textoConcluidoEm(12400)).toBe('Concluído em 12s');
  });

  it('renderiza a estimativa durante o processamento de um lote', () => {
    render(
      <ProcessingStatus
        isProcessing
        processedDocuments={[]}
        processingProgress={{ current: 1, total: 4, startTime: Date.now() - 4000, estimatedTimeRemaining: 0 }}
        onDownload={noop}
        onDownloadAll={noop}
        onReset={noop}
      />,
    );
    expect(screen.getByText('Lote 1 de 4')).toBeTruthy();
    expect(screen.getByText(/restantes/)).toBeTruthy();
  });

  it('mostra o tempo total ao concluir', () => {
    render(
      <ProcessingStatus
        isProcessing={false}
        processedDocuments={[{ name: 'a.pdf', url: 'data:,', pageCount: 2 }]}
        processingProgress={{ current: 4, total: 4, startTime: 0, estimatedTimeRemaining: 0 }}
        elapsedMs={12400}
        onDownload={noop}
        onDownloadAll={noop}
        onReset={noop}
      />,
    );
    expect(screen.getByText('Concluído em 12s')).toBeTruthy();
  });
});
