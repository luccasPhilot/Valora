import { describe, expect, it } from 'vitest';

import {
  formatAxisCurrency,
  formatCompactCurrency,
  formatCount,
  formatCurrency,
  formatCurrencyTrimmed,
  formatDate,
  formatDayHeader,
  formatDayMonth,
  formatDayMonthAtTime,
  formatIsoDayMonth,
  formatMoment,
  formatMonth,
  formatMonthLongName,
  formatMonthName,
  formatMonthYear,
  formatPercent,
  formatRate,
  formatSignedCurrency,
  formatSignedPercent,
  formatSpreadsheetAmount,
} from './format';

describe('formatCurrency', () => {
  it('should_format_reais_when_cents_are_given', () => {
    // Arrange
    const cents = 123456;
    // Act
    const text = formatCurrency(cents);
    // Assert
    expect(text).toBe('R$ 1.234,56');
  });

  it('should_format_zero_when_cents_are_zero', () => {
    // Arrange
    const cents = 0;
    // Act
    const text = formatCurrency(cents);
    // Assert
    expect(text).toBe('R$ 0,00');
  });

  it('should_throw_when_cents_are_not_an_integer', () => {
    // Arrange
    const cents = 89.9;
    // Act
    const call = () => formatCurrency(cents);
    // Assert
    expect(call).toThrow(RangeError);
  });

  it('should_use_typographic_minus_when_value_is_negative', () => {
    // Arrange
    const cents = -8990;
    // Act
    const text = formatCurrency(cents);
    // Assert
    expect(text).toBe('−R$ 89,90');
  });
});

describe('formatSignedCurrency', () => {
  it('should_prefix_plus_when_value_is_income', () => {
    // Arrange
    const cents = 5000;
    // Act
    const text = formatSignedCurrency(cents);
    // Assert
    expect(text).toBe('+ R$ 50,00');
  });

  it('should_prefix_typographic_minus_when_value_is_expense', () => {
    // Arrange
    const cents = -8990;
    // Act
    const text = formatSignedCurrency(cents);
    // Assert
    expect(text).toBe('− R$ 89,90');
  });

  it('should_not_prefix_sign_when_value_is_zero', () => {
    // Arrange
    const cents = 0;
    // Act
    const text = formatSignedCurrency(cents);
    // Assert
    expect(text).toBe('R$ 0,00');
  });

  it('should_throw_when_cents_are_not_an_integer', () => {
    // Arrange
    const cents = 0.5;
    // Act
    const call = () => formatSignedCurrency(cents);
    // Assert
    expect(call).toThrow(RangeError);
  });
});

describe('formatCompactCurrency', () => {
  it('should_abbreviate_thousands_when_value_is_in_the_thousands', () => {
    // Arrange
    const cents = 120000;
    // Act
    const text = formatCompactCurrency(cents);
    // Assert
    expect(text).toBe('R$ 1,2 mil');
  });

  it('should_abbreviate_millions_when_value_is_in_the_millions', () => {
    // Arrange
    const cents = 340000000;
    // Act
    const text = formatCompactCurrency(cents);
    // Assert
    expect(text).toBe('R$ 3,4 mi');
  });
});

describe('formatPercent', () => {
  it('should_use_decimal_comma_when_ratio_has_a_fraction', () => {
    // Arrange
    const ratio = 0.125;
    // Act
    const text = formatPercent(ratio);
    // Assert
    expect(text).toBe('12,5%');
  });
});

describe('formatRate', () => {
  it.each([
    [0.0745, '7,45%'],
    [0.05, '5%'],
    [0.1482, '14,82%'],
    [1.08, '108%'],
  ])('should_keep_up_to_two_decimals_when_the_ratio_is_%d', (ratio, expected) => {
    // Arrange & Act
    const text = formatRate(ratio);
    // Assert
    expect(text).toBe(expected);
  });
});

describe('formatDate', () => {
  it('should_format_day_month_year_when_iso_date_is_given', () => {
    // Arrange
    const isoDate = '2026-11-03';
    // Act
    const text = formatDate(isoDate);
    // Assert
    expect(text).toBe('03/11/2026');
  });

  it('should_throw_when_date_is_not_iso_formatted', () => {
    // Arrange
    const invalidDate = '03/11/2026';
    // Act
    const call = () => formatDate(invalidDate);
    // Assert
    expect(call).toThrow(RangeError);
  });
});

describe('formatMonthName', () => {
  it('should_abbreviate_the_month_when_a_year_month_is_given', () => {
    // Arrange
    const month = '2026-06';
    // Act
    const text = formatMonthName(month);
    // Assert
    expect(text).toBe('jun.');
  });
});

describe('formatMonthLongName', () => {
  it('should_return_the_full_lowercase_month_name_without_the_year', () => {
    // Arrange
    const month = '2026-10';
    // Act
    const text = formatMonthLongName(month);
    // Assert
    expect(text).toBe('outubro');
  });
});

describe('formatMonthYear', () => {
  it('should_abbreviate_the_month_and_add_the_year_when_a_year_month_is_given', () => {
    // Arrange
    const month = '2026-11';
    // Act
    const text = formatMonthYear(month);
    // Assert
    expect(text).toBe('nov. 2026');
  });
});

describe('formatMonth', () => {
  it('should_write_month_name_and_year_when_iso_date_is_given', () => {
    // Arrange
    const isoDate = '2026-11-03';
    // Act
    const text = formatMonth(isoDate);
    // Assert
    expect(text).toBe('novembro de 2026');
  });
});

describe('formatDayHeader', () => {
  it('should_return_weekday_and_date_when_day_is_older_than_yesterday', () => {
    // Arrange
    const now = new Date('2026-11-10T15:00:00Z');
    // Act
    const text = formatDayHeader('2026-11-03', now);
    // Assert
    expect(text).toBe('ter., 3 de nov.');
  });

  it('should_return_today_when_day_is_the_current_sao_paulo_day', () => {
    // Arrange
    const now = new Date('2026-11-10T15:00:00Z');
    // Act
    const text = formatDayHeader('2026-11-10', now);
    // Assert
    expect(text).toBe('Hoje');
  });

  it('should_return_yesterday_when_day_is_the_previous_sao_paulo_day', () => {
    // Arrange
    const now = new Date('2026-11-10T15:00:00Z');
    // Act
    const text = formatDayHeader('2026-11-09', now);
    // Assert
    expect(text).toBe('Ontem');
  });

  it('should_return_today_when_device_is_in_utc_after_midnight_but_sao_paulo_is_not', () => {
    // Arrange: 01:00 UTC de 4 de novembro ainda é 3 de novembro em São Paulo.
    const now = new Date('2026-11-04T01:00:00Z');
    // Act
    const text = formatDayHeader('2026-11-03', now);
    // Assert
    expect(text).toBe('Hoje');
  });

  it('should_return_yesterday_across_month_boundary_when_today_is_first_day', () => {
    // Arrange
    const now = new Date('2026-12-01T15:00:00Z');
    // Act
    const text = formatDayHeader('2026-11-30', now);
    // Assert
    expect(text).toBe('Ontem');
  });
});

describe('formatDayMonth', () => {
  it('should_show_day_and_month_in_sao_paulo_time_when_instant_is_given', () => {
    // Arrange
    const instant = new Date('2026-11-01T02:30:00Z'); // 31/10 23:30 em São Paulo
    // Act
    const text = formatDayMonth(instant);
    // Assert
    expect(text).toBe('31/10');
  });
});

describe('formatIsoDayMonth', () => {
  it('should_show_day_and_month_when_a_calendar_date_is_given', () => {
    // Arrange
    const isoDate = '2026-11-10';
    // Act
    const text = formatIsoDayMonth(isoDate);
    // Assert
    expect(text).toBe('10/11');
  });

  it('should_throw_when_the_date_is_not_in_iso_format', () => {
    // Arrange
    const invalid = '10/11/2026';
    // Act
    const format = () => formatIsoDayMonth(invalid);
    // Assert
    expect(format).toThrow(RangeError);
  });
});

describe('formatMoment', () => {
  const now = new Date('2026-11-05T15:00:00Z'); // 05/11 12:00 em São Paulo

  it('should_say_today_with_the_time_when_the_instant_is_today', () => {
    // Arrange
    const instant = new Date('2026-11-05T10:02:00Z'); // 07:02 em São Paulo
    // Act
    const text = formatMoment(instant, now);
    // Assert
    expect(text).toBe('hoje, 07:02');
  });

  it('should_say_yesterday_with_the_time_when_the_instant_is_the_day_before', () => {
    // Arrange
    const instant = new Date('2026-11-04T10:01:00Z');
    // Act
    const text = formatMoment(instant, now);
    // Assert
    expect(text).toBe('ontem, 07:01');
  });

  it('should_show_day_month_and_time_when_the_instant_is_older', () => {
    // Arrange
    const instant = new Date('2026-11-01T10:01:00Z');
    // Act
    const text = formatMoment(instant, now);
    // Assert
    expect(text).toBe('01/11, 07:01');
  });

  it('should_use_midnight_as_zero_hours_when_it_happens_after_midnight', () => {
    // Arrange
    const instant = new Date('2026-11-05T03:05:00Z'); // 00:05 em São Paulo
    // Act
    const text = formatMoment(instant, now);
    // Assert
    expect(text).toBe('hoje, 00:05');
  });
});

describe('formatCurrencyTrimmed', () => {
  it.each([
    { cents: 41000, expected: 'R$ 410' },
    { cents: 100000, expected: 'R$ 1.000' },
    { cents: 0, expected: 'R$ 0' },
    { cents: 41050, expected: 'R$ 410,50' },
    { cents: 79999, expected: 'R$ 799,99' },
  ])('should_return_$expected_when_cents_are_$cents', ({ cents, expected }) => {
    // Arrange
    // Act
    const text = formatCurrencyTrimmed(cents);
    // Assert
    expect(text).toBe(expected);
  });

  it('should_throw_when_cents_are_not_an_integer', () => {
    // Arrange
    const cents = 10.5;
    // Act
    const call = () => formatCurrencyTrimmed(cents);
    // Assert
    expect(call).toThrow(RangeError);
  });
});

describe('formatDayMonthAtTime', () => {
  it('should_return_day_month_and_time_in_sao_paulo', () => {
    // Arrange
    const instant = new Date('2026-11-05T11:12:00Z');
    // Act
    const text = formatDayMonthAtTime(instant);
    // Assert
    expect(text).toBe('05/11 às 08:12');
  });
});

describe('formatSignedPercent', () => {
  it('should_put_a_plus_sign_when_ratio_is_positive', () => {
    // Arrange
    const ratio = 0.3;
    // Act
    const text = formatSignedPercent(ratio);
    // Assert
    expect(text).toBe('+ 30%');
  });

  it('should_put_a_typographic_minus_when_ratio_is_negative', () => {
    // Arrange
    const ratio = -0.125;
    // Act
    const text = formatSignedPercent(ratio);
    // Assert
    expect(text).toBe('− 12,5%');
  });

  it('should_have_no_sign_when_ratio_is_zero', () => {
    // Arrange
    const ratio = 0;
    // Act
    const text = formatSignedPercent(ratio);
    // Assert
    expect(text).toBe('0%');
  });
});

describe('formatAxisCurrency', () => {
  it('should_use_only_non_breaking_spaces_when_formatting_an_axis_label', () => {
    // Arrange
    const cents = 340000;
    // Act
    const text = formatAxisCurrency(cents);
    // Assert
    expect(text).toBe(['R$', '3,4', 'mil'].join(String.fromCharCode(0xa0)));
  });

  it('should_keep_the_compact_text_when_comparing_ignoring_the_space_kind', () => {
    // Arrange
    const cents = 120000;
    // Act
    const text = formatAxisCurrency(cents);
    // Assert
    expect(text.replaceAll(String.fromCharCode(0xa0), ' ')).toBe(formatCompactCurrency(cents));
  });
});

describe('formatSpreadsheetAmount', () => {
  it('should_use_comma_and_plain_hyphen_when_the_amount_is_negative', () => {
    // Arrange
    const cents = -8990;
    // Act
    const text = formatSpreadsheetAmount(cents);
    // Assert
    expect(text).toBe('-89,90');
  });

  it('should_skip_the_thousands_separator_when_the_amount_is_large', () => {
    // Arrange
    const cents = 123456789;
    // Act
    const text = formatSpreadsheetAmount(cents);
    // Assert
    expect(text).toBe('1234567,89');
  });

  it('should_keep_two_decimals_when_the_amount_is_zero', () => {
    // Arrange
    const cents = 0;
    // Act
    const text = formatSpreadsheetAmount(cents);
    // Assert
    expect(text).toBe('0,00');
  });

  it('should_reject_the_amount_when_cents_are_not_an_integer', () => {
    // Arrange
    const cents = 10.5;
    // Act
    const format = () => formatSpreadsheetAmount(cents);
    // Assert
    expect(format).toThrow(RangeError);
  });
});

describe('formatCount', () => {
  it('should_use_the_thousands_separator_when_the_count_is_large', () => {
    // Arrange
    const count = 12000;
    // Act
    const text = formatCount(count);
    // Assert
    expect(text).toBe('12.000');
  });
});
