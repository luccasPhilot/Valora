/**
 * A taxa como está no contrato: `indexerPercent`% do indexador, mais `fixedAnnualPercent`% ao ano
 * quando houver. Num prefixado, só a taxa fixa.
 */
export type ContractedRate =
  | {
      readonly indexer: string;
      readonly indexerPercent: number;
      readonly fixedAnnualPercent: number | null;
    }
  | {
      readonly indexer: null;
      readonly indexerPercent: null;
      readonly fixedAnnualPercent: number;
    };

/** As três colunas de `investments` que guardam a taxa. */
export interface ContractedRateColumns {
  readonly indexer: string | null;
  readonly indexerPercent: number | null;
  readonly fixedAnnualPercent: number | null;
}

/** Nula quando o banco não informou o bastante para escrever a taxa: melhor sem ela do que errada. */
export function toContractedRate(columns: ContractedRateColumns): ContractedRate | null {
  const { indexer, indexerPercent, fixedAnnualPercent } = columns;
  if (indexer !== null && indexerPercent !== null) {
    return { indexer, indexerPercent, fixedAnnualPercent };
  }
  const isFixedOnly = indexer === null && indexerPercent === null;
  if (!isFixedOnly || fixedAnnualPercent === null) return null;
  return { indexer, indexerPercent, fixedAnnualPercent };
}
