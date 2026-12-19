## MODIFIED Requirements

### Requirement: Dados de cada transação
Cada item MUST trazer:
- `id`, `date`, `description`, `amountCents`;
- `status` e `source`;
- a categoria (id, nome, ícone, tipo), ou nulo;
- `categorySource`;
- `isAutoReviewed`: se o app revisou a transação sozinho;
- a conta (id, nome, tipo e `brandId`, o id da marca do banco da conta, ou nulo);
- `merchantBrandId`: o id do estabelecimento reconhecido pela descrição (ver `brand-identity`), ou nulo;
- a parcela (`installmentNumber`, `installmentTotal`), quando houver.

O JSON bruto do Pluggy MUST NOT ser exposto.

#### Scenario: Parcela
- **WHEN** a transação é a parcela 3 de 10
- **THEN** o item traz `installmentNumber: 3` e `installmentTotal: 10`

#### Scenario: Assinatura no cartão
- **WHEN** a transação `EBN *SPOTIFY` é do cartão de uma conexão chamada "Santander"
- **THEN** o item traz `merchantBrandId: "spotify"` e `account.brandId: "santander"`

#### Scenario: Gasto em dinheiro
- **WHEN** a transação é da conta "Dinheiro" e a descrição não casa com nenhuma marca
- **THEN** o item traz `merchantBrandId: null` e `account.brandId: null`

## ADDED Requirements

### Requirement: Marca de revisada automaticamente
A lista MUST mostrar, na transação revisada automaticamente, um ícone com o texto acessível "Revisada automaticamente", e o detalhe MUST trazer a linha "Revisão" com o mesmo texto. As outras transações MUST NOT ter a marca nem a linha.

#### Scenario: Revisada pelo app
- **WHEN** a transação tem `isAutoReviewed` verdadeiro
- **THEN** a lista mostra a marca e o detalhe mostra "Revisada automaticamente"

#### Scenario: Revisada por você
- **WHEN** a transação tem `isAutoReviewed` falso
- **THEN** nem a lista nem o detalhe mostram a marca
