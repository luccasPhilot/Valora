# accounts-view Specification

## Purpose
Consulta de contas, cartões e totais (saldo total, faturas em aberto, limite disponível), ocultar conta dos totais, tela de Contas, status da sincronização no topo de todas as telas com disparo manual, e faixa de aviso quando uma conexão com o banco para de sincronizar.
## Requirements
### Requirement: Consulta de contas
`GET /api/v1/accounts` MUST devolver todas as contas dos bancos ativos (não arquivados), inclusive "Dinheiro". Cada conta MUST trazer:
- `id`, `name`, `type`, `lastDigits`, `balanceCents`, `isHidden`;
- `creditLimitCents` e `availableLimitCents` nos cartões;
- `currentBillCents` nos cartões, inclusive nos ocultos: o que falta pagar da fatura atual, a mesma de `credit-card-bills`, ou nulo quando o cartão não tiver fatura atual. Fora dos cartões, MUST ser nulo. No cartão, `balanceCents` é o limite usado, com as parcelas que ainda vão cair;
- a conexão (`institutionName`, `brandId`, `status`, `statusDetail`, `lastSyncedAt`), ou nulo em "Dinheiro". `brandId` MUST ser o id da marca do banco reconhecida pelo `institutionName` (ver `brand-identity`), ou nulo.

O JSON bruto do Pluggy MUST NOT ser exposto.

#### Scenario: Conta "Dinheiro"
- **WHEN** a consulta é feita
- **THEN** "Dinheiro" vem com `type: "cash"`, `balanceCents: null` e conexão nula

#### Scenario: Cartão com compra parcelada
- **WHEN** o limite usado do GOLD é `39204` e a fatura atual dele é de `13068`
- **THEN** o GOLD vem com `balanceCents: 39204` e `currentBillCents: 13068`

#### Scenario: Fatura parcialmente paga
- **WHEN** a fatura atual é de `50000`, com `20000` pagos
- **THEN** `currentBillCents` é `30000`

#### Scenario: Banco arquivado
- **WHEN** o banco "Conta Corrente" está arquivado
- **THEN** as contas dele não vêm na resposta

#### Scenario: Banco reconhecido
- **WHEN** a conexão se chama "Santander"
- **THEN** a conexão da conta vem com `brandId: "santander"`

#### Scenario: Banco fora do catálogo
- **WHEN** a conexão se chama "Cooperativa Exemplo"
- **THEN** a conexão da conta vem com `brandId: null`

### Requirement: Saldo total
A resposta MUST trazer os totais calculados pela API, sempre sobre as contas de bancos ativos:
- `totalBalanceCents`: soma dos saldos das contas `checking` e `savings` com `isHidden` falso;
- `openCreditCardBillsCents`: soma de `currentBillCents` dos cartões não ocultos;
- `availableCreditCents`: soma dos limites disponíveis dos cartões não ocultos.

Cartões e "Dinheiro" MUST NOT entrar no saldo total.

#### Scenario: Contas e cartão
- **WHEN** a conta corrente tem R$ 3.000,00, a poupança R$ 1.850,32 e o cartão uma fatura de R$ 900,00
- **THEN** `totalBalanceCents` é `485032` e `openCreditCardBillsCents` é `90000`

#### Scenario: Parcelas que ainda vão cair
- **WHEN** o GOLD tem `39204` de limite usado e `13068` na fatura atual, e o ELITE tem `9091` na fatura atual
- **THEN** `openCreditCardBillsCents` é `22159`

#### Scenario: Conta oculta
- **WHEN** a poupança está oculta dos totais
- **THEN** `totalBalanceCents` não inclui a poupança

#### Scenario: Cheque especial
- **WHEN** a conta corrente está com saldo de −R$ 200,00 e a poupança com R$ 1.000,00
- **THEN** `totalBalanceCents` é `80000`

#### Scenario: Banco arquivado
- **WHEN** um banco com conta corrente de R$ 3.000,00 está arquivado e outro banco tem R$ 1.000,00
- **THEN** `totalBalanceCents` é `100000`

### Requirement: Ocultar conta dos totais
`PATCH /api/v1/accounts/:id` com `isHidden` MUST mudar se a conta entra nos totais. A conta oculta MUST continuar na lista. Para a conta "Dinheiro", MUST responder 400 com `code: "VALIDATION_ERROR"`.

#### Scenario: Ocultar poupança
- **WHEN** você oculta a poupança dos totais
- **THEN** a poupança continua na tela de Contas, com a marcação "Fora dos totais", e o saldo total diminui

### Requirement: Tela de Contas
A tela de Contas MUST mostrar:
- um resumo com o saldo total e as faturas em aberto;
- as contas e os cartões agrupados por instituição;
- em cada instituição, o logo do banco (ou o ícone genérico, sem marca), o status da conexão (`Badge`) e a última sincronização;
- no card de um banco com marca, uma faixa fina no topo na cor do banco (ver `brand-identity`);
- no cabeçalho de cada instituição, um resumo do que ela tem: contas (correntes e poupanças), cartões e investimentos, cada um com o seu ícone e a quantidade. Um tipo com quantidade zero MUST NOT aparecer. Cada número MUST ter o nome do tipo para leitores de tela ("2 cartões"), não só o ícone, e um tooltip com o mesmo texto que abre com o mouse, com o foco do teclado e com o toque.

Contas MUST mostrar nome, final do número e saldo. Cartões MUST mostrar a fatura atual (`currentBillCents`), e não o limite usado, e o limite disponível. Saldo negativo MUST aparecer em `destructive`. A conta "Dinheiro" MUST NOT aparecer na tela. Tocar numa conta MUST abrir um painel com a opção "Ocultar dos totais".

#### Scenario: Cheque especial na tela
- **WHEN** uma conta está com saldo negativo
- **THEN** o saldo aparece em `destructive`, com `−`

#### Scenario: Cartão com compra parcelada na tela
- **WHEN** o GOLD tem R$ 392,04 de limite usado e R$ 130,68 na fatura atual
- **THEN** a linha e o painel do GOLD mostram "Fatura atual" com "R$ 130,68"

#### Scenario: Valores ocultos
- **WHEN** o ocultar valores está ligado
- **THEN** saldos, faturas e limites mostram `R$ ••••`

#### Scenario: Card do Santander
- **WHEN** a tela mostra o banco Santander
- **THEN** o cabeçalho do card tem o logo do Santander e o nome "Santander", e o card tem a faixa vermelha no topo

#### Scenario: Resumo do banco
- **WHEN** o Santander tem 1 conta corrente, 2 cartões e 5 investimentos
- **THEN** o cabeçalho mostra o ícone de banco com 1, o de cartão com 2 e o de investimento com 5, e um leitor de tela lê "1 conta, 2 cartões, 5 investimentos"

#### Scenario: Banco sem cartão
- **WHEN** o Banco Sofisa tem 1 conta e 3 investimentos e nenhum cartão
- **THEN** o resumo mostra só a conta e os investimentos

### Requirement: Conexão com problema
Uma instituição ativa com conexão em `error`, `consent_expired` ou `item_not_found`, ou com `isConfigured` falso, MUST mostrar o status e uma explicação do que fazer: reconectar pelo Meu Pluggy nos dois primeiros casos, e "Remover do Valora" nos dois últimos (ver `bank-archiving`). Enquanto houver uma conexão assim, todas as telas MUST mostrar uma faixa no topo com o nome do banco, a data da última sincronização bem-sucedida e um atalho para a tela de Contas (ou o botão "Remover do Valora", nos dois últimos casos).

#### Scenario: Consentimento expirado
- **WHEN** a conexão do Itaú está com `consent_expired` e a última sincronização boa foi em 1º de novembro
- **THEN** todas as telas mostram a faixa "Itaú não sincroniza desde 01/11", e tocar nela abre Contas

#### Scenario: Banco removido do Meu Pluggy
- **WHEN** a conexão está com `item_not_found`
- **THEN** o status mostra "Removido do Meu Pluggy" e a faixa oferece "Remover do Valora"

#### Scenario: Tudo certo
- **WHEN** todas as conexões ativas estão `ok` e dentro do `PLUGGY_ITEM_IDS`
- **THEN** nenhuma faixa aparece

#### Scenario: Banco arquivado com problema
- **WHEN** o banco com erro foi arquivado
- **THEN** nenhuma faixa aparece por causa dele

### Requirement: Status da sincronização no topo
O topo de todas as telas MUST mostrar quando foi a última sincronização ("Atualizado hoje, 07:02", "Atualizado ontem, 07:01" ou a data). Tocar no status MUST disparar `POST /api/v1/sync-runs` e mostrar "Sincronizando…" até a execução terminar. Ao terminar, um aviso MUST informar quantas transações novas chegaram ou que houve erro, e os dados das telas MUST ser recarregados. Se a API responder `SYNC_IN_PROGRESS`, o status MUST passar a "Sincronizando…" e acompanhar a execução em andamento. A área de toque do status MUST ter pelo menos 44 px de altura em qualquer largura.

#### Scenario: Sincronizar agora
- **WHEN** você toca no status e a sincronização traz 12 transações novas
- **THEN** o status mostra "Sincronizando…", depois "Atualizado hoje" com a hora, e um aviso diz "Sincronização concluída: 12 transações novas"

#### Scenario: Já sincronizando
- **WHEN** você toca no status durante a sincronização agendada
- **THEN** o status mostra "Sincronizando…" e acompanha a execução em andamento, sem erro

#### Scenario: Nunca sincronizou
- **WHEN** ainda não houve nenhuma sincronização
- **THEN** o status mostra "Nunca sincronizado" e tocar nele sincroniza

#### Scenario: Área de toque no celular
- **WHEN** a tela é aberta com 320 ou 390 px de largura
- **THEN** a área de toque do status tem pelo menos 44 px de altura

### Requirement: Estados e responsividade
A tela de Contas MUST ter os estados carregando, vazio (nenhum banco configurado, explicando como conectar pelo Meu Pluggy) e erro. A tela, a faixa e o status MUST funcionar sem rolagem horizontal em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro.

#### Scenario: Nenhum banco
- **WHEN** não existe nenhuma conexão
- **THEN** a tela mostra o estado vazio com o passo a passo resumido do Meu Pluggy

