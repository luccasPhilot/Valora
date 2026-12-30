import { Fragment } from 'react';

/** Um termo curto. A perda ("−8,3% em 12 meses") vem marcada e sai em vermelho. */
export type InlineTerm = string | { readonly loss: string };

export function TermText({ term }: { term: InlineTerm }) {
  if (typeof term === 'string') return term;
  return <span className="text-destructive">{term.loss}</span>;
}

/**
 * Termos curtos lado a lado, com "·" entre eles ("CDI + 5% · Vence em mar. 2028"). Cada termo desce
 * inteiro para a linha de baixo quando não cabe, e o ponto do começo da linha fica escondido na
 * margem cortada à esquerda: nunca sobra um separador solto.
 */
export function InlineTerms({ terms }: { terms: readonly InlineTerm[] }) {
  return (
    <span className="block overflow-hidden">
      <span className="-ml-3 flex flex-wrap">
        {terms.map((term, index) => (
          <Fragment key={index}>
            <span className="relative pl-3 before:absolute before:left-1 before:content-['·']">
              <TermText term={term} />
            </span>{' '}
          </Fragment>
        ))}
      </span>
    </span>
  );
}
