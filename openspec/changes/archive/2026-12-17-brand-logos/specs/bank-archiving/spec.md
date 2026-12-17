## MODIFIED Requirements

### Requirement: Listas de bancos
`GET /api/v1/connections` MUST devolver só os bancos ativos. Com `?archived=true`, MUST devolver só os arquivados. Cada item MUST trazer:
- `id`, `institutionName`, `institutionLogoUrl`, `status`, `statusDetail`, `lastSyncedAt`;
- `isConfigured` (o id está no `PLUGGY_ITEM_IDS`) e `archivedAt` (nulo nos ativos);
- `accounts` (`id`, `name`, `type`, `lastDigits`);
- `investmentsCount`: a quantidade de posições de investimento da conexão com saldo diferente de zero, pela mesma regra que deixa as posições zeradas fora da tela de Investimentos.

A resposta MUST NOT expor o id do item do Pluggy nem o JSON bruto.

#### Scenario: Só os ativos
- **WHEN** existem 3 conexões e uma está arquivada
- **THEN** `GET /connections` traz 2 e `GET /connections?archived=true` traz 1, com `archivedAt` preenchido e as contas dela

#### Scenario: Banco fora do `.env`
- **WHEN** o id de uma conexão não está no `PLUGGY_ITEM_IDS`
- **THEN** o item dela traz `isConfigured: false`

#### Scenario: Banco na lista
- **WHEN** o id da conexão está no `PLUGGY_ITEM_IDS`
- **THEN** o item dela traz `isConfigured: true`

#### Scenario: Investimentos do banco
- **WHEN** o Santander tem 6 posições de investimento e uma delas está zerada
- **THEN** o item do Santander traz `investmentsCount: 5`
