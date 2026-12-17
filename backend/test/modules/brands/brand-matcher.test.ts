import { describe, expect, it } from 'vitest';

import { BRAND_CATALOG } from '../../../src/modules/brands/brand-catalog.js';
import {
  matchInstitutionBrand,
  matchMerchantBrand,
} from '../../../src/modules/brands/brand-matcher.js';

function merchantIdOf(description: string, merchantNames: (string | null)[] = []): string | null {
  return matchMerchantBrand({ description, merchantNames })?.id ?? null;
}

describe('BRAND_CATALOG', () => {
  it('should_have_unique_ids_when_catalog_is_loaded', () => {
    // Arrange
    const ids = BRAND_CATALOG.map((brand) => brand.id);
    // Act
    const uniqueIds = new Set(ids);
    // Assert
    expect(uniqueIds.size).toBe(ids.length);
  });

  it.each(BRAND_CATALOG.filter((brand) => brand.kind === 'bank'))(
    'should_match_its_own_short_name_when_bank_is_$id',
    (bank) => {
      // Act
      const matched = matchInstitutionBrand(bank.name);
      // Assert
      expect(matched?.id).toBe(bank.id);
    },
  );
});

describe('matchInstitutionBrand', () => {
  it.each([
    ['Banco Santander Pessoa Física', 'santander', 'Santander'],
    ['PICPAY INSTITUIÇÃO DE PAGAMENTO S.A', 'picpay', 'PicPay'],
    ['Banco Sofisa S.A.', 'sofisa', 'Banco Sofisa'],
    ['BANCO INTER', 'inter', 'Inter'],
  ])('should_return_pluggy_short_name_when_open_finance_name_is_%s', (name, id, shortName) => {
    // Act
    const matched = matchInstitutionBrand(name);
    // Assert
    expect({ id: matched?.id, name: matched?.name }).toEqual({ id, name: shortName });
  });

  it('should_return_null_when_bank_is_not_in_catalog', () => {
    // Act
    const matched = matchInstitutionBrand('Cooperativa Exemplo');
    // Assert
    expect(matched).toBeNull();
  });

  it('should_return_null_when_bank_term_is_part_of_another_word', () => {
    // Act
    const matched = matchInstitutionBrand('Intercel Telecom');
    // Assert
    expect(matched).toBeNull();
  });

  it('should_ignore_merchants_when_matching_banks', () => {
    // Act
    const matched = matchInstitutionBrand('Spotify');
    // Assert
    expect(matched).toBeNull();
  });
});

describe('matchMerchantBrand', () => {
  it.each([
    ['EBN *SPOTIFY', 'spotify'],
    ['DM *SPOTIFY STOCKHOLM', 'spotify'],
    ['IFD*70.102.094 CAUE ALE', 'ifood'],
    ['IFD WINGS BURGER LTDA', 'ifood'],
    ['APPLE.COM/BILL', 'apple'],
    ['APPLECOMBILL SAO PAULO BRA', 'apple'],
    ['UBER *UBER *TRIP HELP.U', 'uber'],
    ['ANTHROPIC CLAUDE SUB SAN FRANCISCO CA', 'claude'],
    ['WELLHUB GYMPASS BR', 'wellhub'],
    ['AMAZONMKTPLC*LOJAEXEMPLO', 'amazon'],
    ['AMAZON BR SAO PAULO BRA', 'amazon'],
    ['EBN *TIKTOK SHOP', 'tiktok'],
    ['SHEIN *BRU', 'shein'],
    ['SHOPEE LOJAEXEMPLO', 'shopee'],
    ["DOMINO'S LONDRINA", 'dominos'],
    ['DOMINO S LONDRINA', 'dominos'],
    ['PIX ENVIADO - COPELDIS', 'copel'],
    ['PAGAMENTO DE BOLETO OUTROS BANCOS COPEL-DIS', 'copel'],
    ['LOJAS AMERICANAS', 'americanas'],
    ['LOJAS RENNER FL', 'renner'],
    ['PANVEL FARMACIAS', 'panvel'],
    ['RAIA123 LONDRINA BRA', 'droga-raia'],
    ['CACAU SHOW', 'cacau-show'],
    ['NETFLIX.COM', 'netflix'],
  ])('should_recognize_brand_when_description_is_%s', (description, id) => {
    // Act
    const matchedId = merchantIdOf(description);
    // Assert
    expect(matchedId).toBe(id);
  });

  it.each([
    ['BB BOULEVARD'],
    ['MP *LOJAEXEMPLO'],
    ['SUPERMERCADOS EXEMPLO'],
    ['PIX ENVIADO FULANO RAIA'],
    ['LOJA AMAZONAS'],
    ['PIX ENVIADO CLAUDETE'],
  ])('should_return_null_when_description_only_looks_like_a_brand_%s', (description) => {
    // Act
    const matchedId = merchantIdOf(description);
    // Assert
    expect(matchedId).toBeNull();
  });

  it('should_recognize_brand_when_only_pluggy_merchant_names_it', () => {
    // Act
    const matchedId = merchantIdOf('PAGAMENTO RECORRENTE', [
      null,
      'SPOTIFY BRASIL SERVICOS DE MUSICA LTDA.',
    ]);
    // Assert
    expect(matchedId).toBe('spotify');
  });

  it('should_keep_description_brand_when_merchant_is_a_payment_intermediary', () => {
    // Act
    const matchedId = merchantIdOf('EBN *SPOTIFY', [null, 'EBANX LTDA']);
    // Assert
    expect(matchedId).toBe('spotify');
  });

  it('should_return_null_when_description_matches_two_brands', () => {
    // Act
    const matchedId = merchantIdOf('NETFLIX VIA SPOTIFY');
    // Assert
    expect(matchedId).toBeNull();
  });

  it('should_ignore_banks_when_matching_merchants', () => {
    // Act
    const matchedId = merchantIdOf('APLICACAO CDB BANCO INTER S A');
    // Assert
    expect(matchedId).toBeNull();
  });
});
