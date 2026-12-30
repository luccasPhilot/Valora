import { describe, expect, it } from 'vitest';

import { merchantKey } from '../../../../src/modules/alerts/detectors/merchant-key.js';

describe('merchantKey', () => {
  it.each([
    ['STREAMING.COM/BILL SAO PAULO BRA', 'STREAMINGCOMBILL'],
    ['STREAMING.COM/BILL', 'STREAMINGCOMBILL'],
    ['STREAMINGCOMBILL SAO PAULO BRA', 'STREAMINGCOMBILL'],
  ])('should_ignore_punctuation_and_city_when_reading_%s', (description, expected) => {
    expect(merchantKey(description)).toBe(expected);
  });

  it.each([
    'DM STREAMING STOCKHOLM BRA',
    'DL STREAMING P47A1 SAO PAULO BRA',
    'EBN*STREAMING',
    'EBN *STREAMING',
    'PAYPAL *STREAMING',
    'STREAMING* PLANO',
  ])('should_ignore_the_payment_intermediary_when_reading_%s', (description) => {
    expect(merchantKey(description)).toBe('STREAMING');
  });

  it('should_use_the_receiver_when_the_charge_is_a_pix', () => {
    expect(merchantKey('PIX ENVIADO - PADARIA DOIS')).toBe('PADARIA');
  });

  it('should_use_the_whole_description_when_no_word_qualifies', () => {
    expect(merchantKey('PIX ENVIADO - 123 ABC')).toBe('PIX ENVIADO - 123 ABC');
  });
});
