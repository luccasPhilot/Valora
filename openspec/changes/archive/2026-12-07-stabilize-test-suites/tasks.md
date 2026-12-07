## 1. Backend: projetos em sequência

- [x] 1.1 Em `backend/vitest.config.ts`, definir `sequence.groupOrder` 0 para `api` e 1 para `api:integration`, e `testTimeout: 15_000` no `api`
- [x] 1.2 Rodar `npm test` completo no backend 3 vezes seguidas e anotar aqui tempo e falhas de cada rodada (esperado: 0 falhas; conferir que os testes do `api` terminam antes dos de integração)
  - Medido em 04/12/2026 (Vitest 5.1, 14 núcleos, Docker 29.7), 116 arquivos e 1538 testes em cada rodada:

    | Rodada | Tempo | Falhas | `api` termina antes do integração | Primeiro teste de `test/api/*` (máx.) |
    |---|---|---|---|---|
    | 1 | 10m12 | 0 | sim (folga de 1,2 s) | 6,7 s |
    | 2 | 10m03 | 0 | sim (folga de 2,4 s) | 1,1 s |
    | 3 | 8m49 | 0 | sim (folga de 1,5 s) | 1,0 s |

  - Linha de base, `--project api` sozinho (3 rodadas): 10,2 s, 11,6 s e 11,6 s, 0 falhas, primeiro teste de `test/api/*` entre 0,9 e 1,0 s. O "~400 ms" da proposta era de um teste isolado, não do primeiro teste com os 5 arquivos abrindo o app juntos.
  - O Vitest espera todos os `globalSetup` antes do grupo 0: os unitários só começam depois que o contêiner subiu e as migrations rodaram (55 a 72 s depois do início).
- [x] 1.3 Se o contêiner do `globalSetup` ainda competir com o grupo 0 (primeiro teste de `test/api/*` acima de 2 s), mover a subida do contêiner para depois do grupo 0 e repetir 1.2
  - A condição apareceu uma vez (rodada 1, 6,7 s), mas a causa não é a subida do contêiner: ela termina antes do grupo 0 começar, e a pausa veio 20 s depois, com o contêiner parado, travando os 5 arquivos no mesmo instante (pressão de fora da suíte). Nas rodadas 2 e 3 o tempo ficou igual ao do `api` sozinho. Mover a subida não mudaria isso, então ficou como está; o `testTimeout` de 15 s cobriu a pausa sem falha.

## 2. Frontend: diagnóstico

- [x] 2.1 Rodar `npm test` do front com `--maxWorkers` 4, 7 e 10 (3 rodadas cada) e anotar falhas, número de arquivos reportados e tempo
  - Medido em 04/12/2026, com o padrão (13 workers) junto como linha de base e a ordem alternada a cada volta (padrão, 4, 7, 10):

    | Workers | Tempo (3 rodadas) | Arquivos | Testes falhando | `mutation-invalidation` | Observação |
    |---|---|---|---|---|---|
    | padrão | 2m50, 1m56, 1m54 | 99, 99, 99 | 0 | 13,2 s; 0,5 s; 0,5 s | Rodada 1: o primeiro arquivo só começou aos 60 s |
    | 4 | 2m41, 2m32, 2m39 | 99, 99, 99 | 0 | 0,17 s; 0,17 s; 0,6 s | |
    | 7 | 2m05, 3m22, 2m16 | 99, **97**, 99 | 0 | 0,3 s; 0,5 s; 0,3 s | Rodada 2: saída 1, 2 workers não iniciaram |
    | 10 | 2m25, 2m28, 2m20 | 99, 99, 99 | 0 | 1,3 s; 0,6 s; 0,8 s | |

  - `mutation-invalidation.test.ts` sozinho: 95, 112 e 73 ms.
  - Nenhum valor de `maxWorkers` se mostrou a correção: a falha apareceu com 7, e o quase-estouro (13,2 s de 15 s) com o padrão. As duas vieram de uma pausa no começo da rodada, não da quantidade de workers.
- [x] 2.2 Explicar por que uma rodada reportou 93 arquivos em vez de 99 (worker que morreu, memória, outro motivo) e anotar a causa
  - Reproduzido (97 de 99, rodada 2 com 7 workers): `[vitest-pool]: Failed to start forks worker ... Timeout waiting for worker to respond`. O Vitest espera 60 s (`START_TIMEOUT`) pelo processo `node` filho; se ele não responde, os arquivos desse worker não rodam e **somem da contagem**. Os testes que rodaram passam, a saída é 1 e o relatório mostra "Errors 2 errors". Não é memória nem worker que morreu depois de começar.
  - É o mesmo fenômeno da falha de 26/11: uma pausa de dezenas de segundos no começo da rodada derruba a partida de alguns workers (os 6 arquivos a menos) e deixa lento o primeiro arquivo que roda, que costuma ser o `mutation-invalidation` (na rodada 1 com o padrão ele começou aos 60 s e levou 13,2 s, só lendo arquivos).
- [x] 2.3 Conferir se o antivírus do Windows varre o repositório e o `node_modules` (medir o tempo de `mutation-invalidation.test.ts` com e sem a exclusão) e anotar o resultado
  - Medido sem permissão de administrador: proteção em tempo real ligada; além do Defender, a máquina roda o Microsoft Defender for Endpoint (`MsSense`, `SenseIR`, `SenseTracer`, `SenseNDR`), que monitora criação de processo e I/O. Iniciar `node -e 0` leva 116 a 186 ms. As exclusões só aparecem para administrador.
  - Não medido: a comparação com e sem a exclusão precisa de administrador (e, numa máquina gerenciada pela empresa, a política pode bloquear). O usuário decidiu (04/12/2026) fechar sem essa medição; se for feita depois, o número entra no P4 de `docs/08`.

## 3. Frontend: correção

- [x] 3.1 Com base em 2.1 a 2.3, fixar `maxWorkers` em `frontend/vitest.config.ts` (sem aumentar `testTimeout`) e, se a exclusão do antivírus se confirmou, documentá-la em `frontend/README.md` e `backend/README.md`
  - Decisão do usuário (04/12/2026, opção 1): **não fixar `maxWorkers`**, porque nenhum valor provou eliminar a falha (ela veio de uma pausa da máquina, não do paralelismo) e menos workers deixa a suíte mais lenta. `frontend/vitest.config.ts` fica como estava.
  - O sintoma, a causa provável e a exclusão (como recomendação, sem prova medida) foram para a seção "Testes que travam no Windows" de `frontend/README.md`, com um link em `backend/README.md`.
- [x] 3.2 Rodar `npm test` completo no front 3 vezes seguidas e anotar tempo, falhas e número de arquivos (esperado: 0 falhas, mesmo número de arquivos nas 3)
  - 04/12/2026, configuração sem mudança (13 workers): 1m41, 2m50 e 2m10; 99 arquivos e 1348 testes nas 3; 0 falhas. `mutation-invalidation` em 2,0 s, 1,2 s e 1,9 s.
  - Na rodada 2 apareceram 10 avisos `Timeout terminating forks worker` (o processo do worker demorou para encerrar depois de terminar os testes). Não falhou nada, mas é o mesmo sintoma de processo travado.
  - As 3 passaram, mas uma das 12 rodadas de 2.1 falhou (97 arquivos). Por isso o front não é dado como resolvido no P4.

## 4. Fechamento

- [x] 4.1 Rodar `typecheck`, `lint` e `format:check` nas duas partes e conferir `git ls-files --eol | grep -E "w/(crlf|mixed)"` sem saída
  - 04/12/2026: tudo verde nas duas partes; nenhum arquivo com CRLF (incluindo os desta change).
- [x] 4.2 Em `docs/08-revisao-e-proximas-fases.md`, marcar o P4 como resolvido com a data e os números de 1.2 e 3.2; se alguma rodada ainda falhou, dizer isso em vez de marcar como resolvido
  - Backend marcado como resolvido, com os números de 1.2. O front não foi marcado: uma rodada de 2.1 falhou, e o P4 diz isso, com a causa provável e o que falta medir. A severidade passou de Média para Baixa, porque o que sobra depende da máquina, não do código.
- [x] 4.3 Se a decisão de `groupOrder` e `maxWorkers` vale como decisão de arquitetura, anotar na tabela "Decisões" de `docs/03-arquitetura.md`
  - Vale (tem alternativa descartada e orienta os próximos testes): linha "Testes do backend em sequência; workers do front sem limite".
