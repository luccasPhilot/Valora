# brand-identity Specification

## Purpose
Identidade de marca de bancos e estabelecimentos: o catálogo de marcas no backend, o reconhecimento do banco pelo nome da instituição e do estabelecimento pela descrição e pelo `merchant` do Pluggy, os logos guardados no próprio app, o avatar, o selo do banco na transação e onde a cor da marca pode aparecer.
## Requirements
### Requirement: Catálogo de marcas
O backend MUST ter um catálogo fixo de marcas, no código. Cada marca MUST ter:
- um `id` único, em minúsculas e kebab-case (`santander`, `mercado-pago`);
- o nome curto exibido ("Santander");
- o tipo: `bank` (instituição) ou `merchant` (estabelecimento);
- os padrões que a reconhecem.

O catálogo MUST NOT depender de banco de dados nem de chamada externa.

#### Scenario: Ids únicos
- **WHEN** os testes do catálogo rodam
- **THEN** nenhum `id` aparece duas vezes

### Requirement: Reconhecimento do banco
O sistema MUST reconhecer o banco pelo nome da instituição, sem diferenciar maiúsculas e acentos, só entre as marcas do tipo `bank`. O reconhecimento MUST usar o termo que identifica o banco como palavra inteira, ignorando razão social, "S.A.", "Instituição de Pagamento" e "Pessoa Física". O nome curto de cada banco MUST ser o nome que o Pluggy dá ao conector dele (o mesmo do Pluggy Passport). Um nome que não casa com nenhuma marca MUST ficar sem marca.

#### Scenario: Santander
- **WHEN** o nome é "Banco Santander Pessoa Física"
- **THEN** a marca é `santander`, com o nome curto "Santander"

#### Scenario: PicPay
- **WHEN** o nome é "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A"
- **THEN** a marca é `picpay`, com o nome curto "PicPay"

#### Scenario: Banco Sofisa
- **WHEN** o nome é "Banco Sofisa S.A."
- **THEN** a marca é `sofisa`, com o nome curto "Banco Sofisa"

#### Scenario: Inter
- **WHEN** o nome é "BANCO INTER"
- **THEN** a marca é `inter`, com o nome curto "Inter"

#### Scenario: Nome curto já gravado
- **WHEN** o nome é "Santander"
- **THEN** a marca é `santander`

#### Scenario: Banco fora do catálogo
- **WHEN** o nome é "Cooperativa Exemplo"
- **THEN** não há marca

### Requirement: Reconhecimento do estabelecimento
O sistema MUST reconhecer o estabelecimento pela descrição normalizada da transação e, quando o `raw` do Pluggy trouxer, pelo `merchant.name` e o `merchant.businessName`, só entre as marcas do tipo `merchant`. O padrão MUST começar no início de uma palavra (pode continuar colado a outra, como em `COPELDIS`) e MUST NOT casar no meio de uma palavra. Prefixos de intermediário de pagamento (`MP *`, `EBN *`) MUST NOT ser marca. Se a descrição casar com mais de uma marca, a transação MUST ficar sem marca: na dúvida, sem logo. Transferências (categoria `kind = 'transfer'`) MUST ficar sem marca de estabelecimento.

#### Scenario: Assinatura com prefixo do adquirente
- **WHEN** a descrição é `EBN *SPOTIFY`
- **THEN** a marca é `spotify`

#### Scenario: iFood com código
- **WHEN** a descrição é `IFD*70.102.094 CAUE ALE`
- **THEN** a marca é `ifood`

#### Scenario: Marca colada a outra palavra
- **WHEN** a descrição é `PIX ENVIADO - COPELDIS`
- **THEN** a marca é `copel`

#### Scenario: Marca só no estabelecimento do Pluggy
- **WHEN** a descrição não cita marca e o `merchant.businessName` do `raw` é `SPOTIFY BRASIL SERVICOS DE MUSICA LTDA.`
- **THEN** a marca é `spotify`

#### Scenario: Intermediário de pagamento
- **WHEN** a descrição é `MP *LOJAEXEMPLO`
- **THEN** não há marca de estabelecimento

#### Scenario: Sigla parecida com banco
- **WHEN** a descrição é `BB BOULEVARD`
- **THEN** não há marca de estabelecimento

#### Scenario: Duas marcas na mesma descrição
- **WHEN** a descrição casa com os padrões de duas marcas
- **THEN** não há marca de estabelecimento

#### Scenario: Pagamento de fatura
- **WHEN** a transação está numa categoria de transferência
- **THEN** não há marca de estabelecimento, mesmo que a descrição cite uma marca

### Requirement: Logos guardados no app
Todo logo MUST ser um arquivo do `frontend`, servido pelo próprio app. A interface MUST NOT carregar imagem de marca de outro endereço. Cada arquivo MUST ter a origem anotada num README junto dos logos: Simple Icons, Wikimedia Commons, site oficial da marca ou monograma próprio. O front MUST ter, para cada marca que tem logo, o nome, o arquivo do logo e, nos bancos, a cor da marca. Uma marca que a API mandar e o front não conhecer (inclusive uma marca do catálogo ainda sem logo) MUST cair no ícone padrão.

#### Scenario: Sem requisição externa
- **WHEN** a tela de Transações carrega com transações de Spotify e iFood
- **THEN** nenhuma imagem é pedida a um endereço fora do app

#### Scenario: Marca desconhecida pelo front
- **WHEN** a API manda `merchantBrandId: "nova-marca"` e o front não tem essa marca
- **THEN** o item mostra o ícone da categoria, sem erro

### Requirement: Avatar de marca
O avatar de marca MUST ser um círculo do mesmo tamanho do círculo de ícone que ele substitui, com o logo preenchendo o círculo e um contorno `border`, para um logo de fundo branco não sumir no tema claro. O avatar MUST ser decorativo (`aria-hidden`), porque o nome do banco ou a descrição já estão em texto ao lado. Com "Ocultar valores" ligado, os logos MUST continuar visíveis.

#### Scenario: Logo de fundo branco no tema claro
- **WHEN** o logo da Copel, de fundo branco, aparece sobre o `card` no tema claro
- **THEN** o contorno separa o círculo do fundo

### Requirement: Selo do banco
O ícone de cada transação MUST ter, no canto inferior direito, um selo com o logo do banco da conta, com cerca de 40% do tamanho do ícone e um anel na cor do fundo do item. A conta sem marca de banco (inclusive "Dinheiro") MUST NOT ter selo. No modo "Selecionar" do celular, em que a caixa de seleção toma o lugar do ícone, o selo MUST sair junto com o ícone.

#### Scenario: Compra no cartão Santander
- **WHEN** a lista mostra `EBN *SPOTIFY` no cartão do Santander
- **THEN** o ícone é o logo do Spotify com o selo do Santander no canto

#### Scenario: Gasto em dinheiro
- **WHEN** a lista mostra um gasto lançado na conta "Dinheiro"
- **THEN** o ícone é o da categoria, sem selo

### Requirement: Cor da marca
A cor de marca MUST aparecer só em dois lugares: dentro do avatar de marca e na faixa do card do banco na tela de Contas. As cores MUST ficar no catálogo de marcas do front (`frontend/src/lib/brands/`), nunca em `components/` ou `features/`. A faixa MUST ser decorativa: o nome do banco continua em texto, na cor normal. Texto MUST NOT aparecer na cor da marca.

#### Scenario: Card do Inter
- **WHEN** a tela de Contas mostra o banco Inter
- **THEN** o card tem uma faixa laranja no topo, e o nome "Inter" aparece na cor normal do texto

#### Scenario: Banco sem marca
- **WHEN** um banco fora do catálogo aparece em Contas
- **THEN** o card não tem faixa e o ícone é o genérico de banco

