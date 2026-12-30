const WORD_SEPARATOR_PATTERN = /[\s*]+/;
const PUNCTUATION_PATTERN = /[^A-Z0-9]/g;
// Quatro letras descartam os prefixos de intermediário, como DM, DL, EBN e PG.
const MERCHANT_WORD_PATTERN = /^[A-Z]{4}/;

// Intermediários longos e termos de extrato: não dizem quem cobrou. A migration
// 0021_convert_subscription_alert_keys repete esta lista para os alertas gravados antes dela.
const GENERIC_WORDS: ReadonlySet<string> = new Set([
  'ENVIADO',
  'RECEBIDO',
  'PAGAMENTO',
  'COMPRA',
  'DEBITO',
  'CREDITO',
  'CARTAO',
  'BOLETO',
  'PAYPAL',
  'EBANX',
  'MERCADOPAGO',
  'PAGSEGURO',
]);

/** Palavras da descrição normalizada, sem pontuação: "EBN*STREAMING.COM" → EBN, STREAMINGCOM. */
export function descriptionWords(descriptionNormalized: string): string[] {
  return descriptionNormalized
    .split(WORD_SEPARATOR_PATTERN)
    .map((word) => word.replace(PUNCTUATION_PATTERN, ''))
    .filter((word) => word !== '');
}

/**
 * Quem cobrou, para comparar cobranças de cartões e intermediários diferentes: a primeira palavra
 * que não é prefixo nem termo genérico. Sem nenhuma, a descrição inteira.
 */
export function merchantKey(descriptionNormalized: string): string {
  const merchantWord = descriptionWords(descriptionNormalized).find(
    (word) => MERCHANT_WORD_PATTERN.test(word) && !GENERIC_WORDS.has(word),
  );
  return merchantWord ?? descriptionNormalized;
}
