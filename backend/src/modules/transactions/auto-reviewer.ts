import { canAutoReview } from './auto-review.js';
import type { AutoReviewRepository } from './auto-review.repository.js';

/**
 * Roda na sincronização, depois da categorização e só para transações recém-inseridas: tira da
 * caixa "Para revisar" as que não trazem dúvida. Nunca muda a categoria.
 */
export class AutoReviewer {
  constructor(private readonly reviews: AutoReviewRepository) {}

  async reviewInserted(insertedIds: readonly string[]): Promise<void> {
    const candidates = await this.reviews.findCandidates(insertedIds);
    const descriptions = [...new Set(candidates.map((item) => item.descriptionNormalized))];
    const history = await this.reviews.findHistory(descriptions, insertedIds);
    const reviewableIds = candidates
      .filter((candidate) =>
        canAutoReview(
          candidate,
          history.filter(
            (known) => known.descriptionNormalized === candidate.descriptionNormalized,
          ),
        ),
      )
      .map((candidate) => candidate.id);
    await this.reviews.markAutoReviewed(reviewableIds);
  }
}
