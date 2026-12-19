import { describe, expect, it } from 'vitest';

import {
  type AutoReviewCandidate,
  canAutoReview,
  type KnownTransaction,
} from '../../../src/modules/transactions/auto-review.js';

const GROCERIES_ID = 'groceries';
const RESTAURANT_ID = 'restaurant';

function candidate(overrides: Partial<AutoReviewCandidate> = {}): AutoReviewCandidate {
  return {
    id: 'tx-1',
    descriptionNormalized: 'PADARIA SOL',
    categoryId: GROCERIES_ID,
    categoryName: 'Mercado',
    categorySource: 'pluggy',
    possibleDuplicateOfId: null,
    ...overrides,
  };
}

function known(overrides: Partial<KnownTransaction> = {}): KnownTransaction {
  return {
    descriptionNormalized: 'PADARIA SOL',
    categoryId: GROCERIES_ID,
    isReviewed: true,
    ...overrides,
  };
}

describe('canAutoReview', () => {
  it('should_review_when_a_user_rule_decided_a_new_description', () => {
    // Arrange
    const decidedByRule = candidate({ categorySource: 'rule' });
    // Act
    const isReviewable = canAutoReview(decidedByRule, []);
    // Assert
    expect(isReviewable).toBe(true);
  });

  it('should_review_when_a_user_rule_decided_the_pix_category', () => {
    // Arrange
    const pixByRule = candidate({ categorySource: 'rule', categoryName: 'PIX' });
    // Act
    const isReviewable = canAutoReview(pixByRule, []);
    // Assert
    expect(isReviewable).toBe(true);
  });

  it('should_review_when_the_description_always_had_the_same_category', () => {
    // Arrange
    const history = [known(), known({ isReviewed: false })];
    // Act
    const isReviewable = canAutoReview(candidate(), history);
    // Assert
    expect(isReviewable).toBe(true);
  });

  it('should_not_review_when_the_description_is_new', () => {
    // Arrange
    const history: KnownTransaction[] = [];
    // Act
    const isReviewable = canAutoReview(candidate(), history);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it('should_not_review_when_the_description_had_another_category_once', () => {
    // Arrange
    const history = [known(), known({ categoryId: RESTAURANT_ID })];
    // Act
    const isReviewable = canAutoReview(candidate(), history);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it('should_not_review_when_an_earlier_one_has_no_category', () => {
    // Arrange
    const history = [known(), known({ categoryId: null })];
    // Act
    const isReviewable = canAutoReview(candidate(), history);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it('should_not_review_when_no_earlier_one_was_reviewed', () => {
    // Arrange
    const history = [known({ isReviewed: false })];
    // Act
    const isReviewable = canAutoReview(candidate(), history);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it.each(['PIX', 'Pix'])('should_not_review_when_the_known_category_is_%s', (categoryName) => {
    // Arrange
    const pix = candidate({ categoryName });
    // Act
    const isReviewable = canAutoReview(pix, [known()]);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it('should_not_review_when_the_transaction_has_no_category', () => {
    // Arrange
    const uncategorized = candidate({
      categoryId: null,
      categoryName: null,
      categorySource: 'none',
    });
    // Act
    const isReviewable = canAutoReview(uncategorized, [known({ categoryId: null })]);
    // Assert
    expect(isReviewable).toBe(false);
  });

  it('should_not_review_when_it_is_a_possible_duplicate', () => {
    // Arrange
    const duplicate = candidate({ categorySource: 'rule', possibleDuplicateOfId: 'manual-1' });
    // Act
    const isReviewable = canAutoReview(duplicate, []);
    // Assert
    expect(isReviewable).toBe(false);
  });
});
