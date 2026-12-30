## MODIFIED Requirements

### Requirement: Marca de investimentos mantidos
A tabela `investments` MUST ter a coluna `held_from` (`date`, nula permitida): o dia do valor mantido quando o banco deixou de enviar aquela posição com saldo. Nula MUST significar que o valor não é mantido. A migration MUST copiar a marca que existir em `connections.investments_held_from` para as posições com saldo daquela conexão e MUST remover essa coluna.

#### Scenario: Posição nova
- **WHEN** uma posição é criada
- **THEN** `held_from` é nula

#### Scenario: Conexão já marcada
- **WHEN** a migration roda e uma conexão está marcada com `2026-12-25`, com 8 posições com saldo e 42 em zero
- **THEN** as 8 ficam com `held_from` `2026-12-25` e as 42 com `held_from` nula

## ADDED Requirements

### Requirement: Reparo das posições zeradas junto com uma posição nova
A migration MUST reparar as conexões ativas em que, num dia a partir de 29/12/2026, todas as posições com saldo na foto anterior, sendo duas ou mais, tiveram foto `0`. Cada uma dessas posições que ainda está em zero MUST receber de volta o saldo da última foto positiva, com `held_from` nesse dia e com valor bruto, IR e IOF nulos; valor aplicado, taxa e datas MUST NOT mudar. As fotos `0` dessas posições posteriores à última positiva MUST ser apagadas. Se a posição já voltou a ter saldo, só as fotos `0` entre duas positivas MUST ser apagadas. Posições manuais, posições novas e qualquer outra foto MUST NOT mudar.

#### Scenario: Banco zerado com uma posição nova
- **WHEN** 8 posições tinham saldo na foto de 25/12 e foto `0` em 29/12, e uma posição nova tem saldo desde 29/12
- **THEN** as 8 voltam ao saldo de 25/12 com `held_from` `2026-12-25`, as fotos `0` delas são apagadas e a posição nova não muda

#### Scenario: Mais dias até o deploy
- **WHEN** as 8 posições têm foto `0` em 29/12, 30/12 e 31/12
- **THEN** as três fotos `0` de cada uma são apagadas

#### Scenario: Resgate de uma entre várias
- **WHEN** uma de cinco posições do banco teve foto `0` em 29/12 e as outras quatro continuam com saldo
- **THEN** nada muda nesse banco

#### Scenario: Banco com uma posição só
- **WHEN** a única posição com saldo do banco teve foto `0` em 30/12
- **THEN** nada muda nesse banco

#### Scenario: Banco que voltou antes do deploy
- **WHEN** as posições têm saldo em 25/12, foto `0` em 29/12 e saldo em 30/12
- **THEN** só as fotos de 29/12 são apagadas, o saldo atual não muda e `held_from` fica nula
