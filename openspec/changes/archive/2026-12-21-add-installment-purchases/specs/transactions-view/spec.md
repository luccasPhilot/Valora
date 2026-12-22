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
- a parcela (`installmentNumber`, `installmentTotal`), quando houver;
- `installmentPurchaseId`: o id da compra parcelada a que a transação pertence (ver `installment-purchases`), ou nulo quando ela não faz parte de uma compra.

O JSON bruto do Pluggy MUST NOT ser exposto.

#### Scenario: Parcela
- **WHEN** a transação é a parcela 3 de 10 de uma compra cuja menor parcela recebida é a transação `abc`
- **THEN** o item traz `installmentNumber: 3`, `installmentTotal: 10` e `installmentPurchaseId: "abc"`

#### Scenario: Estorno de compra parcelada
- **WHEN** a transação tem parcela 1 de 3 e valor positivo
- **THEN** o item traz `installmentNumber: 1`, `installmentTotal: 3` e `installmentPurchaseId: null`

#### Scenario: Assinatura no cartão
- **WHEN** a transação `EBN *SPOTIFY` é do cartão de uma conexão chamada "Santander"
- **THEN** o item traz `merchantBrandId: "spotify"` e `account.brandId: "santander"`

#### Scenario: Gasto em dinheiro
- **WHEN** a transação é da conta "Dinheiro" e a descrição não casa com nenhuma marca
- **THEN** o item traz `merchantBrandId: null` e `account.brandId: null`
