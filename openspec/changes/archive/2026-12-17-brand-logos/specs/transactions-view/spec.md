## MODIFIED Requirements

### Requirement: Dados de cada transação
Cada item MUST trazer:
- `id`, `date`, `description`, `amountCents`;
- `status` e `source`;
- a categoria (id, nome, ícone, tipo), ou nulo;
- `categorySource`;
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

### Requirement: Lista agrupada por dia
A tela MUST agrupar as transações por dia, com cabeçalho "Hoje", "Ontem" ou a data por extenso, e o total do dia à direita, sem as transferências. Com o filtro de tipo em transferências, o cabeçalho MUST mostrar a quantidade do dia ("1 transferência", "3 transferências") no lugar do total. Cada item MUST mostrar:
- o logo do estabelecimento, quando reconhecido; senão, o ícone da categoria; em ambos os casos, com o selo do banco da conta quando houver (ver `brand-identity`);
- a descrição, em até duas linhas, cortada com reticências só depois da segunda;
- "categoria · conta" (abaixo de 360 px, só a categoria);
- o valor com sinal;
- a parcela como badge, quando houver.

Receitas MUST aparecer em `positive` com `+`. Despesas MUST aparecer na cor normal, com `−`. Transferências MUST aparecer em `muted-foreground` com ícone de setas. Transação sem categoria MUST mostrar "Sem categoria". Em 320 px, o título da tela e o status da sincronização MUST aparecer inteiros, com o status abaixo do título.

#### Scenario: Despesa
- **WHEN** a lista mostra uma compra de R$ 89,90
- **THEN** o valor aparece como `− R$ 89,90` na cor normal do texto

#### Scenario: Valores ocultos
- **WHEN** o ocultar valores está ligado
- **THEN** todos os valores e totais do dia mostram `R$ ••••`

#### Scenario: Dia só com transferências filtradas
- **WHEN** o filtro de tipo é "Transferências" e o dia 05/11 tem 3 pagamentos de fatura
- **THEN** o cabeçalho de 05/11 mostra "3 transferências", e não "R$ 0,00"

#### Scenario: Celular de 320 px
- **WHEN** a tela é aberta com 320 px de largura
- **THEN** o título "Transações" aparece inteiro, o status da sincronização fica abaixo dele, e uma descrição longa ocupa até duas linhas

#### Scenario: Estabelecimento reconhecido
- **WHEN** a lista mostra `IFD*70.102.094 CAUE ALE` no cartão do Santander
- **THEN** o ícone é o logo do iFood com o selo do Santander, e o título continua `IFD*70.102.094 CAUE ALE`

#### Scenario: Estabelecimento não reconhecido
- **WHEN** a lista mostra `SUPERMERCADOS VISCARDI` em "Mercado", no cartão do Santander
- **THEN** o ícone é o da categoria "Mercado", com o selo do Santander

### Requirement: Detalhe e troca de categoria na tela
Tocar numa transação MUST abrir o detalhe: painel vindo de baixo abaixo de 768 px, painel lateral de 768 a 1023 px, diálogo a partir de 1024 px. O detalhe MUST mostrar todos os dados da transação, com o mesmo ícone e selo da lista no cabeçalho, e permitir trocar a categoria por uma busca de categorias. A busca MUST mostrar só categorias ativas e oferecer a opção "Aplicar sempre para '<descrição>'".

#### Scenario: Trocar categoria pelo detalhe
- **WHEN** você escolhe "Mercado" no detalhe com a opção "Aplicar sempre" marcada
- **THEN** o detalhe fecha, um aviso confirma a troca e a lista mostra a transação em "Mercado"

#### Scenario: Detalhe de uma assinatura
- **WHEN** você abre `EBN *SPOTIFY` do cartão do Santander
- **THEN** o cabeçalho do detalhe mostra o logo do Spotify com o selo do Santander
