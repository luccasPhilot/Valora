export type BrandKind = 'bank' | 'merchant';

export interface Brand {
  /** Contrato com o front: é por ele que o front escolhe o logo. */
  readonly id: string;
  /** No banco, o nome que o Pluggy dá ao conector (o mesmo do Pluggy Passport). */
  readonly name: string;
  readonly kind: BrandKind;
  /** Casam com o texto já normalizado (maiúsculas, sem acento, espaços reduzidos). */
  readonly patterns: readonly RegExp[];
}

/**
 * Bancos: o termo que identifica o banco como palavra inteira, para "INTERCEL" não virar Inter.
 * O padrão também casa com o nome curto, que é o que fica gravado depois da sincronização.
 */
const BANKS: readonly Brand[] = [
  { id: 'santander', name: 'Santander', kind: 'bank', patterns: [/\bSANTANDER\b/] },
  { id: 'picpay', name: 'PicPay', kind: 'bank', patterns: [/\bPICPAY\b/] },
  { id: 'sofisa', name: 'Banco Sofisa', kind: 'bank', patterns: [/\bSOFISA\b/] },
  { id: 'inter', name: 'Inter', kind: 'bank', patterns: [/\bINTER\b/] },
  { id: 'nubank', name: 'Nubank', kind: 'bank', patterns: [/\bNUBANK\b/, /\bNU PAGAMENTOS\b/] },
  { id: 'itau', name: 'Itaú', kind: 'bank', patterns: [/\bITAU\b/] },
  { id: 'bradesco', name: 'Bradesco', kind: 'bank', patterns: [/\bBRADESCO\b/] },
  {
    id: 'banco-do-brasil',
    name: 'Banco do Brasil',
    kind: 'bank',
    patterns: [/\bBANCO DO BRASIL\b/],
  },
  { id: 'caixa', name: 'Caixa', kind: 'bank', patterns: [/\bCAIXA ECONOMICA\b/, /^CAIXA$/] },
  { id: 'c6', name: 'C6 Bank', kind: 'bank', patterns: [/\bC6\b/] },
  { id: 'mercado-pago', name: 'Mercado Pago', kind: 'bank', patterns: [/\bMERCADO ?PAGO\b/] },
];

/**
 * Estabelecimentos: o padrão começa numa palavra e pode continuar colado a outra ("COPELDIS"),
 * mas nunca casa no meio de uma palavra. Prefixos de intermediário (`MP *`, `EBN *`) não são marca.
 */
const MERCHANTS: readonly Brand[] = [
  { id: 'spotify', name: 'Spotify', kind: 'merchant', patterns: [/\bSPOTIFY/] },
  { id: 'apple', name: 'Apple', kind: 'merchant', patterns: [/\bAPPLE(\b|COM)/] },
  { id: 'claude', name: 'Claude', kind: 'merchant', patterns: [/\bANTHROPIC/] },
  { id: 'wellhub', name: 'Wellhub', kind: 'merchant', patterns: [/\bWELLHUB/, /\bGYMPASS/] },
  { id: 'uber', name: 'Uber', kind: 'merchant', patterns: [/\bUBER\b/] },
  {
    id: 'amazon',
    name: 'Amazon',
    kind: 'merchant',
    patterns: [/\bAMAZON\b/, /\bAMAZONMKTPLC/, /\bAMZN\b/],
  },
  { id: 'tiktok', name: 'TikTok', kind: 'merchant', patterns: [/\bTIKTOK/, /\bBYTEDANCE\b/] },
  { id: 'shein', name: 'Shein', kind: 'merchant', patterns: [/\bSHEIN\b/] },
  { id: 'shopee', name: 'Shopee', kind: 'merchant', patterns: [/\bSHOPEE/] },
  { id: 'ifood', name: 'iFood', kind: 'merchant', patterns: [/\bIFOOD/, /\bIFD\b/] },
  { id: 'dominos', name: "Domino's", kind: 'merchant', patterns: [/\bDOMINO'?\s?S\b/] },
  { id: 'copel', name: 'Copel', kind: 'merchant', patterns: [/\bCOPEL/] },
  { id: 'americanas', name: 'Americanas', kind: 'merchant', patterns: [/\bAMERICANAS\b/] },
  { id: 'renner', name: 'Renner', kind: 'merchant', patterns: [/\bRENNER\b/] },
  { id: 'panvel', name: 'Panvel', kind: 'merchant', patterns: [/\bPANVEL\b/] },
  {
    id: 'droga-raia',
    name: 'Droga Raia',
    kind: 'merchant',
    patterns: [/\bDROGA ?RAIA\b/, /\bRAIA DROGASIL\b/, /\bRAIA\d+\b/],
  },
  { id: 'cacau-show', name: 'Cacau Show', kind: 'merchant', patterns: [/\bCACAU SHOW\b/] },
  { id: 'netflix', name: 'Netflix', kind: 'merchant', patterns: [/\bNETFLIX/] },
];

export const BRAND_CATALOG: readonly Brand[] = [...BANKS, ...MERCHANTS];
