## ADDED Requirements

### Requirement: Marca de investimentos mantidos
A tabela `connections` MUST ter a coluna `investments_held_from` (`date`, nula permitida): o dia dos valores mantidos quando o banco deixou de enviar investimentos com saldo. Nula MUST significar que não há valores mantidos.

#### Scenario: Conexão nova
- **WHEN** uma conexão é criada
- **THEN** `investments_held_from` é nula

### Requirement: Reparo das posições zeradas de uma vez
A migration MUST reparar as conexões ativas em que nenhuma posição tem saldo e cujo dia mais recente com foto positiva é 30/11/2026 ou depois. Só as posições com foto positiva nesse dia MUST receber de volta aquele saldo; as fotos `0` posteriores delas MUST ser apagadas e `investments_held_from` MUST receber esse dia. Além disso, a migration MUST apagar as fotos `0` a partir de 01/12/2026 que ficam entre duas fotos positivas da mesma posição do Open Finance. Posições manuais e qualquer outra foto MUST NOT mudar.

#### Scenario: Banco ainda zerado
- **WHEN** três posições tinham saldo na foto de 19/12 e foto `0` em 20/12 e 21/12, e nenhuma outra posição do banco tem saldo
- **THEN** as três voltam ao saldo de 19/12, as fotos `0` são apagadas e a conexão fica com `investments_held_from` `2026-12-19`

#### Scenario: Banco que já voltou
- **WHEN** uma posição tem foto positiva em 19/12, foto `0` em 20/12 e foto positiva em 21/12
- **THEN** só a foto de 20/12 é apagada, o saldo atual não muda e a conexão não é marcada

#### Scenario: Banco zerado antes de dezembro
- **WHEN** todas as posições de um banco foram a zero em novembro
- **THEN** os saldos e as fotos não mudam e a conexão não é marcada

#### Scenario: Título que zerou antes dos outros
- **WHEN** a última foto positiva de uma posição é de 05/12 e a das outras do banco é de 19/12
- **THEN** só as de 19/12 são restauradas

#### Scenario: Banco com outras posições com saldo
- **WHEN** só uma das posições do banco está zerada e as outras têm saldo
- **THEN** a posição zerada não é restaurada

#### Scenario: Posição manual encerrada
- **WHEN** uma posição manual foi encerrada em dezembro com valor `0`
- **THEN** ela e as fotos dela não mudam
