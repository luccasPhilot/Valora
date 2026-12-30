import { todayInSaoPaulo } from '../../shared/dates.js';
import { ConflictError, NotFoundError, OpenFinanceReadOnlyError } from '../../shared/errors.js';
import type { MarketIndicesService } from '../market-indices/market-indices.service.js';
import { groupInvestments, type InvestmentOverview } from './investment-groups.js';
import { type InvestmentOverviewWithReturns, withReturns } from './investment-returns.js';
import type {
  HeldConnection,
  InvestmentsRepository,
  ManualInvestmentFields,
  ManualInvestmentRecord,
} from './investments.repository.js';

export interface InvestmentsServiceDeps {
  readonly repository: InvestmentsRepository;
  readonly marketIndices: Pick<MarketIndicesService, 'currentRates'>;
  readonly now: () => Date;
}

export interface InvestmentsView extends InvestmentOverviewWithReturns {
  readonly heldConnections: HeldConnection[];
}

export class InvestmentsService {
  constructor(private readonly deps: InvestmentsServiceDeps) {}

  // Sem paginação: são poucas dezenas de posições no máximo (até 5 conexões, docs/03-arquitetura.md).
  // Sem as taxas: o patrimônio usa isto e não depende dos índices do Banco Central.
  async overview(): Promise<InvestmentOverview> {
    return groupInvestments(await this.deps.repository.findActivePositions());
  }

  /** O que a tela Investimentos mostra: as posições, quanto rendem e os bancos com valores mantidos. */
  async view(): Promise<InvestmentsView> {
    const [overview, heldConnections, rates] = await Promise.all([
      this.overview(),
      this.deps.repository.findHeldConnections(),
      this.deps.marketIndices.currentRates(),
    ]);
    return { ...withReturns(overview, { rates, today: this.today() }), heldConnections };
  }

  /** O usuário diz que resgatou tudo do banco. Só muda o registro do Valora. */
  async confirmRedemption(connectionId: string): Promise<void> {
    if (!(await this.deps.repository.isActiveConnection(connectionId))) {
      throw new NotFoundError(`Conexão ${connectionId} não encontrada`);
    }
    if (!(await this.deps.repository.redeemHeld(connectionId, this.today()))) {
      throw new ConflictError(`A conexão ${connectionId} não tem investimentos mantidos`);
    }
  }

  createManual(fields: ManualInvestmentFields): Promise<ManualInvestmentRecord> {
    return this.deps.repository.createManual(fields, this.today());
  }

  async updateManual(
    id: string,
    changes: Partial<ManualInvestmentFields>,
  ): Promise<ManualInvestmentRecord> {
    await this.assertManual(id);
    const updated = await this.deps.repository.updateManual(id, changes, this.today());
    if (!updated) throw notFound(id);
    return updated;
  }

  async removeManual(id: string): Promise<void> {
    await this.assertManual(id);
    await this.deps.repository.deleteManual(id);
  }

  /** Foto do dia das posições manuais, repetindo o último valor informado (design, decisão 3). */
  snapshotManualPositions(): Promise<number> {
    return this.deps.repository.saveManualSnapshots(this.today());
  }

  private today(): string {
    return todayInSaoPaulo(this.deps.now());
  }

  private async assertManual(id: string): Promise<void> {
    const investment = await this.deps.repository.findById(id);
    if (!investment) throw notFound(id);
    if (investment.source !== 'manual') {
      throw new OpenFinanceReadOnlyError(
        `O investimento ${id} vem do Open Finance e não pode ser alterado`,
      );
    }
  }
}

function notFound(id: string): NotFoundError {
  return new NotFoundError(`Investimento ${id} não existe`);
}
