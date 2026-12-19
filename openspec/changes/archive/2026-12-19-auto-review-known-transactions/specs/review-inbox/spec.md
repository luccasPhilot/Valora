## MODIFIED Requirements

### Requirement: Transação revisada
Cada transação MUST guardar quando foi revisada (`reviewed_at`), nulo enquanto estiver para revisar. A sincronização MUST inserir transações sem revisão, salvo as que se encaixam em "Revisão automática", e MUST NOT mudar a revisão de uma transação que já existe. Lançar uma transação à mão, trocar a categoria (de uma ou em massa) e marcá-la como revisada MUST gravar a revisão. Na criação da coluna, todas as transações que já existiam MUST ficar revisadas.

#### Scenario: Chegou do banco
- **WHEN** a sincronização insere uma compra de descrição nova, sem regra
- **THEN** ela fica para revisar

#### Scenario: Atualizada pelo banco
- **WHEN** a sincronização atualiza uma transação já revisada
- **THEN** ela continua revisada

#### Scenario: Lançada à mão
- **WHEN** o usuário lança uma despesa em "Dinheiro"
- **THEN** ela já nasce revisada

#### Scenario: Depois da migration
- **WHEN** a migration roda num banco com 925 transações
- **THEN** as 925 ficam revisadas e a caixa começa vazia

## ADDED Requirements

### Requirement: Revisão automática
Depois de categorizar, a sincronização MUST marcar como revisada (`reviewed_at`) e como `is_auto_reviewed` a transação recém-inserida que tiver categoria decidida por uma regra do usuário, ou cuja descrição normalizada já seja conhecida: ao menos uma transação do Open Finance gravada antes desta execução, com a mesma descrição, já revisada, e todas as anteriores com a mesma categoria dela. A categoria de nome "PIX" MUST NOT ser dispensada pela descrição conhecida. Possível duplicata e transação sem categoria MUST NOT ser revisadas automaticamente. Trocar a categoria MUST voltar `is_auto_reviewed` para falso.

#### Scenario: Decidida por regra
- **WHEN** chega uma compra nova cuja categoria veio de uma regra do usuário
- **THEN** ela fica revisada automaticamente e não entra na caixa

#### Scenario: Descrição conhecida
- **WHEN** chega uma compra "PADARIA SOL" em "Mercado" e todas as anteriores com essa descrição estão em "Mercado" e revisadas
- **THEN** ela fica revisada automaticamente e não entra na caixa

#### Scenario: Descrição que já teve outra categoria
- **WHEN** uma das anteriores de "PADARIA SOL" está em "Comer Fora" e a nova chega em "Mercado"
- **THEN** a nova fica para revisar

#### Scenario: Anteriores ainda não revisadas
- **WHEN** a única anterior de "PADARIA SOL" ainda está para revisar
- **THEN** a nova fica para revisar

#### Scenario: Iguais na mesma sincronização
- **WHEN** duas compras com a mesma descrição nova chegam juntas
- **THEN** as duas ficam para revisar

#### Scenario: Categoria PIX
- **WHEN** chega um Pix de descrição conhecida, sempre na categoria "PIX", sem regra
- **THEN** ele fica para revisar

#### Scenario: Possível duplicata
- **WHEN** a nova teria revisão automática, mas foi marcada como possível duplicata
- **THEN** ela fica para revisar

#### Scenario: Categoria trocada depois
- **WHEN** o usuário troca a categoria de uma transação revisada automaticamente
- **THEN** ela continua revisada e deixa de ser `is_auto_reviewed`
