import { normalizeDescription } from '../../shared/text.js';
import { type Brand, BRAND_CATALOG, type BrandKind } from './brand-catalog.js';

/** O que a transação diz sobre quem recebeu: a descrição e o estabelecimento do Pluggy, se vier. */
export interface MerchantEvidence {
  readonly description: string;
  readonly merchantNames: readonly (string | null)[];
}

// Na dúvida, sem logo: um logo errado confunde mais do que nenhum.
function matchSingleBrand(kind: BrandKind, texts: readonly string[]): Brand | null {
  const normalizedTexts = texts.map(normalizeDescription);
  const matches = BRAND_CATALOG.filter(
    (brand) =>
      brand.kind === kind &&
      brand.patterns.some((pattern) => normalizedTexts.some((text) => pattern.test(text))),
  );
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

export function matchInstitutionBrand(institutionName: string): Brand | null {
  return matchSingleBrand('bank', [institutionName]);
}

export function matchMerchantBrand(evidence: MerchantEvidence): Brand | null {
  const merchantNames = evidence.merchantNames.filter((name): name is string => name !== null);
  return matchSingleBrand('merchant', [evidence.description, ...merchantNames]);
}
