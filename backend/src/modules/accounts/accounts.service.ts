import { NotFoundError, ValidationError } from '../../shared/errors.js';
import type { CreditCardBillsService } from '../credit-card-bills/credit-card-bills.service.js';
import { type AccountTotals, calculateAccountTotals, sumOpenBills } from './account-totals.js';
import type { AccountRecord, AccountsRepository } from './accounts.repository.js';

const CASH_ACCOUNT_NAME = 'Dinheiro';

export interface AccountsOverview {
  readonly accounts: readonly AccountRecord[];
  readonly totals: AccountTotals;
}

export interface AccountWithBill extends AccountRecord {
  /** O que falta pagar da fatura atual, como na tela Faturas; nulo fora dos cartões. */
  readonly currentBillCents: number | null;
}

export interface AccountsWithBills {
  readonly accounts: readonly AccountWithBill[];
  readonly totals: AccountTotals & { readonly openCreditCardBillsCents: number };
}

export class AccountsService {
  constructor(
    private readonly repository: AccountsRepository,
    private readonly bills: Pick<CreditCardBillsService, 'currentBillCentsByCard'>,
  ) {}

  /** Os saldos, sem calcular as faturas: é o que o Início, o patrimônio e a projeção usam. */
  async overview(): Promise<AccountsOverview> {
    const accounts = await this.repository.findAll();
    return { accounts, totals: calculateAccountTotals(accounts) };
  }

  // Sem paginação: são poucas contas (no máximo 5 bancos, decisão em docs/03-arquitetura.md).
  async listWithBills(): Promise<AccountsWithBills> {
    const [overview, billCentsByCard] = await Promise.all([
      this.overview(),
      this.bills.currentBillCentsByCard(),
    ]);
    const accounts = overview.accounts.map((account) => ({
      ...account,
      currentBillCents: billCentsByCard.get(account.id) ?? null,
    }));
    return {
      accounts,
      totals: { ...overview.totals, openCreditCardBillsCents: sumOpenBills(accounts) },
    };
  }

  async setHidden(accountId: string, isHidden: boolean): Promise<AccountWithBill> {
    const account = await this.repository.findById(accountId);
    if (!account) throw new NotFoundError(`Conta ${accountId} não encontrada`);
    if (account.type === 'cash') {
      throw new ValidationError(
        `A conta "${account.name}" não tem saldo e já fica fora dos totais; não dá para ocultá-la`,
        { details: [{ field: 'isHidden', message: 'Não se aplica à conta "Dinheiro"' }] },
      );
    }
    await this.repository.updateHidden(accountId, isHidden);
    const billCentsByCard = await this.bills.currentBillCentsByCard();
    return { ...account, isHidden, currentBillCents: billCentsByCard.get(accountId) ?? null };
  }

  /** Roda a cada subida da API, depois das migrations. Devolve `true` só se criou a conta agora. */
  ensureCashAccount(): Promise<boolean> {
    return this.repository.insertCashAccountIfMissing(CASH_ACCOUNT_NAME);
  }
}
