# market-indices Specification

## Purpose
Índices públicos do Banco Central (CDI, Selic e IPCA): gravação sem duplicar, atualização na sincronização, que segue mesmo com o Banco Central fora do ar, e as taxas de referência calculadas a partir deles.
## Requirements
### Requirement: Índices do Banco Central
O sistema MUST guardar em `market_indices` as séries públicas do Banco Central (SGS) `CDI` (série 12, % ao dia), `SELIC` (série 11, % ao dia) e `IPCA` (série 433, % ao mês), uma linha por índice e data, com o percentual como o Banco Central publica. Gravar de novo a mesma data MUST atualizar a linha em vez de criar outra. O pedido MUST levar só o código da série, o formato e as datas: nenhum dado do usuário sai do servidor. Toda resposta MUST passar por um schema Zod antes de ser gravada.

#### Scenario: Dia gravado
- **WHEN** o Banco Central responde `[{"data":"24/12/2026","valor":"0.050788"}]` para a série 12
- **THEN** existe a linha `CDI`, `2026-12-24`, `0.050788`

#### Scenario: Duas sincronizações no mesmo dia
- **WHEN** a mesma série é buscada duas vezes
- **THEN** existe uma única linha por índice e data

#### Scenario: Resposta fora do formato
- **WHEN** a resposta de uma série vem em HTML ou com `valor` que não é número
- **THEN** nada dessa série é gravado e o que já estava guardado continua

#### Scenario: O que sai do servidor
- **WHEN** o sistema busca uma série
- **THEN** o endereço chamado tem só o código da série, o formato e as datas inicial e final

### Requirement: Atualização na sincronização
Toda sincronização (agendada ou manual) MUST atualizar os índices depois dos bancos e das fotos das posições manuais e antes dos alertas, pedindo os últimos 18 meses de cada série, **mesmo que algum banco tenha falhado**. Cada pedido MUST ter tempo máximo de 10 segundos. Uma série com falha MUST NOT impedir as outras, e nenhuma falha MUST mudar o resultado dos bancos nem impedir os alertas. O log MUST registrar só o código do índice e o tipo do erro.

#### Scenario: Banco Central fora do ar
- **WHEN** a sincronização roda e o Banco Central não responde em 10 segundos
- **THEN** os bancos terminam com o mesmo resultado, os alertas são avaliados e o log traz só o código do índice e o tipo do erro

#### Scenario: Uma série com falha
- **WHEN** a série do IPCA falha e as do CDI e da Selic respondem
- **THEN** o CDI e a Selic são gravados

#### Scenario: Servidor parado por um mês
- **WHEN** a sincronização volta a rodar depois de 30 dias
- **THEN** todos os dias úteis que faltavam são gravados

#### Scenario: Banco com falha
- **WHEN** um banco falha na sincronização
- **THEN** os índices são atualizados assim mesmo

### Requirement: Taxas de referência
O sistema MUST calcular as taxas de referência a partir dos índices guardados: CDI e Selic ao ano como `(1 + taxa do último dia guardado)^252 − 1`; o CDI de 12 meses como o acumulado dos dias nos 12 meses até o último dia guardado; e o IPCA de 12 meses como o acumulado dos 12 últimos meses publicados. Cada taxa MUST levar a data (ou o mês) a que se refere. Sem dados suficientes, a taxa MUST ser nula, nunca zero.

#### Scenario: CDI ao ano
- **WHEN** o último dia guardado do CDI vale `0.050788`
- **THEN** o CDI ao ano é 13,65%

#### Scenario: IPCA de 12 meses
- **WHEN** os 12 últimos meses do IPCA são `0.52`, `0.33`, `0.40`, `0.45`, `0.38`, `0.41`, `0.29`, `0.35`, `0.42`, `0.36`, `0.44` e `0.38`
- **THEN** o IPCA de 12 meses é 4,83%

#### Scenario: IPCA incompleto
- **WHEN** só há 11 meses de IPCA guardados
- **THEN** o IPCA de 12 meses é nulo

#### Scenario: Nenhum índice guardado
- **WHEN** a tabela está vazia
- **THEN** todas as taxas de referência são nulas

#### Scenario: Índice parado
- **WHEN** o último dia guardado do CDI é 10/12/2026 e hoje é 28/12/2026
- **THEN** a taxa usa o dia 10/12/2026 e a data devolvida é `2026-12-10`
