const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
  NOT_CONFIGURED,
  UNKNOWN,
  buildCountUrl,
  countState,
  formatBadge,
  formatInline,
  parseCountResponse,
  resolveDisplayState,
} = require('./valora-review-widget.js');

const HOUR_MS = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 14, 12, 0, 0);

describe('formatBadge', () => {
  it('should_show_check_when_count_is_zero', () => {
    // Arrange
    const state = countState(0);
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '✓');
  });

  it('should_show_number_when_count_is_one', () => {
    // Arrange
    const state = countState(1);
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '1');
  });

  it('should_show_number_when_count_is_ninety_nine', () => {
    // Arrange
    const state = countState(99);
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '99');
  });

  it('should_cap_at_ninety_nine_plus_when_count_is_one_hundred', () => {
    // Arrange
    const state = countState(100);
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '99+');
  });

  it('should_show_dash_when_count_is_unknown', () => {
    // Arrange
    const state = UNKNOWN;
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '–');
  });

  it('should_show_question_mark_when_not_configured', () => {
    // Arrange
    const state = NOT_CONFIGURED;
    // Act
    const badge = formatBadge(state);
    // Assert
    assert.equal(badge, '?');
  });
});

describe('formatInline', () => {
  it('should_say_all_reviewed_when_count_is_zero', () => {
    // Arrange
    const state = countState(0);
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · tudo revisado');
  });

  it('should_show_count_when_count_is_one', () => {
    // Arrange
    const state = countState(1);
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · 1 para revisar');
  });

  it('should_show_count_when_count_is_two', () => {
    // Arrange
    const state = countState(2);
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · 2 para revisar');
  });

  it('should_cap_at_ninety_nine_plus_when_count_is_one_hundred_forty', () => {
    // Arrange
    const state = countState(140);
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · 99+ para revisar');
  });

  it('should_show_dash_when_count_is_unknown', () => {
    // Arrange
    const state = UNKNOWN;
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · –');
  });

  it('should_ask_to_configure_when_not_configured', () => {
    // Arrange
    const state = NOT_CONFIGURED;
    // Act
    const line = formatInline(state);
    // Assert
    assert.equal(line, 'Valora · configurar');
  });
});

describe('resolveDisplayState', () => {
  it('should_use_fetched_count_when_fetch_succeeded', () => {
    // Arrange
    const cached = { count: 9, fetchedAt: NOW - HOUR_MS };
    // Act
    const state = resolveDisplayState({ fetchedCount: 3, cached, now: NOW });
    // Assert
    assert.deepEqual(state, countState(3));
  });

  it('should_use_fetched_zero_when_fetch_returned_zero', () => {
    // Arrange
    const cached = { count: 9, fetchedAt: NOW - HOUR_MS };
    // Act
    const state = resolveDisplayState({ fetchedCount: 0, cached, now: NOW });
    // Assert
    assert.deepEqual(state, countState(0));
  });

  it('should_use_cached_count_when_fetch_failed_and_cache_is_two_hours_old', () => {
    // Arrange
    const cached = { count: 3, fetchedAt: NOW - 2 * HOUR_MS };
    // Act
    const state = resolveDisplayState({ fetchedCount: null, cached, now: NOW });
    // Assert
    assert.deepEqual(state, countState(3));
  });

  it('should_use_cached_count_when_fetch_failed_and_cache_is_exactly_twenty_four_hours_old', () => {
    // Arrange
    const cached = { count: 3, fetchedAt: NOW - 24 * HOUR_MS };
    // Act
    const state = resolveDisplayState({ fetchedCount: null, cached, now: NOW });
    // Assert
    assert.deepEqual(state, countState(3));
  });

  it('should_be_unknown_when_fetch_failed_and_cache_is_twenty_five_hours_old', () => {
    // Arrange
    const cached = { count: 3, fetchedAt: NOW - 25 * HOUR_MS };
    // Act
    const state = resolveDisplayState({ fetchedCount: null, cached, now: NOW });
    // Assert
    assert.deepEqual(state, UNKNOWN);
  });

  it('should_be_unknown_when_fetch_failed_and_there_is_no_cache', () => {
    // Arrange
    const cached = null;
    // Act
    const state = resolveDisplayState({ fetchedCount: null, cached, now: NOW });
    // Assert
    assert.deepEqual(state, UNKNOWN);
  });

  it('should_be_unknown_when_fetch_failed_and_cache_is_malformed', () => {
    // Arrange
    const cached = { count: 'três', fetchedAt: NOW };
    // Act
    const state = resolveDisplayState({ fetchedCount: null, cached, now: NOW });
    // Assert
    assert.deepEqual(state, UNKNOWN);
  });
});

describe('buildCountUrl', () => {
  it('should_append_api_path_when_address_has_no_trailing_slash', () => {
    // Arrange
    const address = 'https://valora.exemplo.ts.net';
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, 'https://valora.exemplo.ts.net/api/v1/transactions/review-count');
  });

  it('should_remove_trailing_slash_when_address_ends_with_slash', () => {
    // Arrange
    const address = 'https://valora.exemplo.ts.net/';
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, 'https://valora.exemplo.ts.net/api/v1/transactions/review-count');
  });

  it('should_accept_http_when_address_uses_http', () => {
    // Arrange
    const address = ' http://100.64.0.1:8080 ';
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, 'http://100.64.0.1:8080/api/v1/transactions/review-count');
  });

  it('should_return_null_when_address_is_empty', () => {
    // Arrange
    const address = '';
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, null);
  });

  it('should_return_null_when_address_is_missing', () => {
    // Arrange
    const address = null;
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, null);
  });

  it('should_return_null_when_address_has_no_scheme', () => {
    // Arrange
    const address = 'valora.exemplo.ts.net';
    // Act
    const url = buildCountUrl(address);
    // Assert
    assert.equal(url, null);
  });
});

describe('parseCountResponse', () => {
  it('should_return_count_when_body_is_valid', () => {
    // Arrange
    const body = { count: 12 };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, 12);
  });

  it('should_return_zero_when_count_is_zero', () => {
    // Arrange
    const body = { count: 0 };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, 0);
  });

  it('should_return_null_when_count_is_missing', () => {
    // Arrange
    const body = { error: { code: 'INTERNAL_ERROR' } };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, null);
  });

  it('should_return_null_when_count_is_negative', () => {
    // Arrange
    const body = { count: -1 };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, null);
  });

  it('should_return_null_when_count_is_decimal', () => {
    // Arrange
    const body = { count: 2.5 };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, null);
  });

  it('should_return_null_when_count_is_text', () => {
    // Arrange
    const body = { count: '12' };
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, null);
  });

  it('should_return_null_when_body_is_null', () => {
    // Arrange
    const body = null;
    // Act
    const count = parseCountResponse(body);
    // Assert
    assert.equal(count, null);
  });
});
