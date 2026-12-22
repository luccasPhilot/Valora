import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../api-client';
import {
  changeCategoryOfMany,
  changeTransactionCategory,
  listReviewInbox,
  reviewAllTransactions,
  saveTransactionAnnotations,
} from './transactions';

const TRANSACTION = {
  id: '00000000-0000-4000-8000-000000000001',
  date: '2026-11-04',
  description: 'UBER *TRIP',
  amountCents: -2350,
  status: 'posted',
  source: 'open_finance',
  category: null,
  categorySource: 'none',
  isAutoReviewed: false,
  account: {
    id: '55555555-5555-4555-8555-555555555555',
    name: 'Conta',
    type: 'checking',
    brandId: null,
  },
  merchantBrandId: null,
  installmentNumber: null,
  installmentTotal: null,
  installmentPurchaseId: null,
  possibleDuplicateOfId: null,
  note: null,
  tags: [],
};

const SUGGESTION = {
  pattern: 'UBER *TRIP',
  categoryId: '22222222-2222-4222-8222-222222222222',
  categoryName: 'Transporte',
  categoryIcon: 'car',
  correctionCount: 2,
};

const LOADED_AT = '2026-11-04T12:00:00.000Z';

function stubResponse(body: unknown) {
  const fetchMock = vi.fn((_input: RequestInfo | URL, _init: RequestInit = {}) =>
    Promise.resolve(Response.json(body)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function requestOf(fetchMock: ReturnType<typeof stubResponse>) {
  const [input, init] = fetchMock.mock.calls[0] ?? ['', {}];
  return { url: new URL(String(input), 'http://localhost'), body: init?.body };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('API da caixa Para revisar', () => {
  it('should_ask_for_the_unreviewed_transactions_when_listing_the_inbox', async () => {
    // Arrange
    const fetchMock = stubResponse({
      items: [TRANSACTION],
      pagination: { page: 1, limit: 50, total: 1 },
      loadedAt: LOADED_AT,
    });
    // Act
    await listReviewInbox(1);
    // Assert
    expect(requestOf(fetchMock).url.searchParams.get('reviewed')).toBe('false');
  });

  it('should_reject_a_page_without_loaded_at', async () => {
    // Arrange
    stubResponse({ items: [], pagination: { page: 1, limit: 50, total: 0 } });
    // Act
    const listing = listReviewInbox(1);
    // Assert
    await expect(listing).rejects.toBeInstanceOf(ApiError);
  });

  it('should_send_until_when_marking_everything_as_reviewed', async () => {
    // Arrange
    const fetchMock = stubResponse({ reviewedCount: 3 });
    // Act
    await reviewAllTransactions(LOADED_AT);
    // Assert
    expect(JSON.parse(String(requestOf(fetchMock).body))).toEqual({ until: LOADED_AT });
  });
});

describe('API da troca de categoria', () => {
  it('should_return_the_rule_suggestion_after_changing_one_category', async () => {
    // Arrange
    stubResponse({ ...TRANSACTION, ruleSuggestion: SUGGESTION });
    // Act
    const update = await changeTransactionCategory(TRANSACTION.id, {
      categoryId: SUGGESTION.categoryId,
      applyAlways: false,
    });
    // Assert
    expect(update.ruleSuggestion).toEqual(SUGGESTION);
  });

  it('should_return_the_updated_count_after_changing_in_bulk', async () => {
    // Arrange
    stubResponse({ updatedCount: 5, ruleSuggestion: null });
    // Act
    const result = await changeCategoryOfMany([TRANSACTION.id], SUGGESTION.categoryId);
    // Assert
    expect(result).toEqual({ updatedCount: 5, ruleSuggestion: null });
  });
});

describe('API de nota e etiquetas', () => {
  it('should_patch_only_the_annotations_when_saving_the_note_and_tags', async () => {
    // Arrange
    const tagId = '66666666-6666-4666-8666-666666666666';
    const fetchMock = stubResponse({ ...TRANSACTION, note: 'Reembolsar', ruleSuggestion: null });
    // Act
    const saved = await saveTransactionAnnotations(TRANSACTION.id, {
      note: 'Reembolsar',
      tagIds: [tagId],
    });
    // Assert
    expect(JSON.parse(String(requestOf(fetchMock).body))).toEqual({
      note: 'Reembolsar',
      tagIds: [tagId],
    });
    expect(saved.note).toBe('Reembolsar');
  });

  it('should_reject_a_transaction_without_tags', async () => {
    // Arrange
    const { tags: _tags, ...withoutTags } = TRANSACTION;
    stubResponse({
      items: [withoutTags],
      pagination: { page: 1, limit: 50, total: 1 },
      loadedAt: LOADED_AT,
    });
    // Act
    const listing = listReviewInbox(1);
    // Assert
    await expect(listing).rejects.toBeInstanceOf(ApiError);
  });
});
