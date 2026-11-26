import { Fragment, type ReactNode } from "react";

/**
 * Renderiza a formatação do WhatsApp (*negrito*, _itálico_, ~riscado~,
 * ```mono```) em vez de mostrar os asteriscos na tela.
 */
const PADROES: Array<{ re: RegExp; render: (inner: ReactNode, key: string) => ReactNode }> = [
  // Como no WhatsApp: o marcador precisa estar colado ao texto e fora de palavra/URL
  // (assim "arquivo_final_v2.pdf", links com "_" e "2 * 3 * 4" não são formatados por engano).
  { re: /(?<![\w*])\*(?=\S)([^*\n]*[^*\s])\*(?![\w*])/, render: (i, k) => <strong key={k}>{i}</strong> },
  { re: /(?<![\w/_])_(?=\S)([^_\n]*[^_\s])_(?![\w])/, render: (i, k) => <em key={k}>{i}</em> },
  { re: /(?<![\w~])~(?=\S)([^~\n]*[^~\s])~(?![\w~])/, render: (i, k) => <s key={k}>{i}</s> },
  { re: /```([^`]+)```/, render: (i, k) => <code key={k} className="font-mono text-[0.95em]">{i}</code> },
];

function parse(text: string, prefixo = "f"): ReactNode[] {
  if (!text) return [];
  let melhor: { idx: number; match: RegExpMatchArray; alvo: typeof PADROES[number] } | null = null;
  for (const alvo of PADROES) {
    const m = text.match(alvo.re);
    if (m && m.index !== undefined && (melhor === null || m.index < melhor.idx)) {
      melhor = { idx: m.index, match: m, alvo };
    }
  }
  if (!melhor) return [text];
  const { idx, match, alvo } = melhor;
  return [
    ...parse(text.slice(0, idx), `${prefixo}a`),
    alvo.render(parse(match[1], `${prefixo}i`), `${prefixo}-${idx}`),
    ...parse(text.slice(idx + match[0].length), `${prefixo}b`),
  ];
}

export function formatWhatsAppText(text: string | null | undefined): ReactNode[] {
  const linhas = String(text ?? "").split("\n");
  return linhas.map((linha, i) => (
    <Fragment key={`l${i}`}>
      {i > 0 && <br />}
      {parse(linha, `l${i}`)}
    </Fragment>
  ));
}

export function WhatsAppText({
  text,
  className,
}: {
  text: string | null | undefined;
  className?: string;
}) {
  return <span className={className}>{formatWhatsAppText(text)}</span>;
}
