## Why

A change `brand-logos` passou a gravar o nome curto do banco na conexão ("Santander"), mas o nome das contas continua o que o Open Finance manda. No Meu Pluggy, a conta corrente vem com a razão social do banco ("Banco Santander Pessoa Física", "BANCO INTER"). Por isso o nome longo continua aparecendo em quase todo lugar: na linha da conta em Contas, no "categoria · conta" e na coluna da conta em Transações, nos filtros por conta, nas metas vinculadas e no CSV. O Pluggy Passport mostra a conta corrente com o nome curto do banco, e é isso que faltou.

## What Changes

- A sincronização passa a gravar o **nome curto do banco** no nome das **contas correntes e poupanças** quando o nome da conta é reconhecido como banco pelo catálogo de marcas:
  - "Banco Santander Pessoa Física" → Santander;
  - "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A" → PicPay;
  - "Banco Sofisa S.A." → Banco Sofisa;
  - "BANCO INTER" → Inter.
- **Cartões ficam como estão**, com o nome do produto ("ELITE CASHBACK VISA SIGNATURE"). Um cartão chamado "Santander Free" não vira "Santander".
- Conta com nome não reconhecido fica como hoje: o nome do Open Finance, sem espaços nas pontas.
- O nome original continua guardado no `raw` da conta.
- Uma conta já gravada com o nome longo passa ao curto na próxima sincronização bem-sucedida. Não há migração de banco.
- A conta manual "Dinheiro" não muda: a sincronização não toca nela.
- Nada muda na API nem no front: eles já mostram o `name` da conta.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `open-finance-sync`: novo requisito "Nome curto da conta do banco", ao lado do "Nome curto da instituição", que já existe.

## Roadmap

Completa o item "Logos e nomes curtos de bancos e estabelecimentos" da Fase 3 de [docs/07-roadmap.md](../../../docs/07-roadmap.md), já marcado pela `brand-logos`. Esta change cria um item próprio logo abaixo dele.

## O que contraria os documentos

- **Design da `brand-logos`** (arquivado em `openspec/changes/archive/2026-12-17-brand-logos/design.md`, seção "Risks / Trade-offs"): diz que "o nome da conta ('Conta Corrente', 'Cartão Visa') não muda, só o da instituição". Esta change muda isso nas contas correntes e poupanças. O arquivo arquivado fica como está, porque é histórico; a regra nova vai para a spec e para o modelo de dados.
- **[docs/04-modelo-de-dados.md](../../../docs/04-modelo-de-dados.md)**, tabela de diferenças do Meu Pluggy: hoje só documenta o nome do banco e o nome do cartão. Ganha a linha do nome da conta corrente e poupança.

Você já aprovou a ideia na conversa; a proposta registra as duas mudanças.

## Fora do escopo

- Renomear contas pela interface. O nome continua vindo só do Open Finance.
- Mudar o nome dos cartões.
- Mostrar o nome original (razão social) em algum lugar da tela.
- Nada aqui toca os itens de "Fora do escopo" de [docs/01-produto.md](../../../docs/01-produto.md): é só leitura, sem IA e para um usuário.

## Impact

- **Backend:** `backend/src/modules/sync/sync.service.ts` (o nome curto aplicado às contas antes de gravar) e `backend/test/integration/sync.test.ts`.
- **Frontend:** nenhum código. As telas passam a mostrar o nome curto sozinhas, depois da sincronização.
- **Banco de dados:** sem coluna nova e sem migração.
- **Docs:** [docs/04-modelo-de-dados.md](../../../docs/04-modelo-de-dados.md) e o item novo em [docs/07-roadmap.md](../../../docs/07-roadmap.md).
