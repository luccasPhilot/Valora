import { normalizeDescription } from '../../shared/text.js';

// Categoria criada pelo usuário, sem `seed_key`: só o nome a identifica. O mesmo contato no Pix
// recebe por motivos diferentes, então a descrição conhecida não garante a categoria.
const PIX_CATEGORY_NAME = 'PIX';

/** Transação recém-inserida e já categorizada. */
export interface AutoReviewCandidate {
  readonly id: string;
  readonly descriptionNormalized: string;
  readonly categoryId: string | null;
  readonly categoryName: string | null;
  readonly categorySource: string;
  readonly possibleDuplicateOfId: string | null;
}

/** Transação do Open Finance com a mesma descrição, gravada antes desta sincronização. */
export interface KnownTransaction {
  readonly descriptionNormalized: string;
  readonly categoryId: string | null;
  readonly isReviewed: boolean;
}

/**
 * Dispensa a revisão quando a categoria não traz dúvida: uma regra sua decidiu, ou a descrição já é
 * conhecida e sempre teve esta categoria. `history` é só o da descrição da candidata.
 */
export function canAutoReview(
  candidate: AutoReviewCandidate,
  history: readonly KnownTransaction[],
): boolean {
  if (candidate.categoryId === null || candidate.possibleDuplicateOfId !== null) return false;
  if (candidate.categorySource === 'rule') return true;
  if (normalizeDescription(candidate.categoryName ?? '') === PIX_CATEGORY_NAME) return false;
  return (
    history.some((known) => known.isReviewed) &&
    history.every((known) => known.categoryId === candidate.categoryId)
  );
}
