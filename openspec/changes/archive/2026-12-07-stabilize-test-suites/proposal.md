## Why

A suíte de testes falha ao acaso quando roda inteira, e todos os testes passam quando rodam sozinhos. Isso ensina a ignorar falha e atrapalha cada feature nova (P4 de `docs/08-revisao-e-proximas-fases.md`).

Em 26/11/2026, com a máquina ociosa, o problema voltou nas duas partes:

- **Backend:** `npm test` completo (9m40) teve 5 falhas, todas no primeiro teste de cada arquivo de `test/api/*`, por passarem de 5 s. O projeto `api` sozinho passa em 8,7 s (o primeiro teste leva ~400 ms; medido de novo em 04/12/2026, com os 5 arquivos de `test/api/*` subindo o app juntos: 0,9 a 1,0 s), e o `api:integration` sozinho passa em 7 min. O Vitest roda os dois projetos ao mesmo tempo: o unitário usa todos os workers e disputa CPU e disco com o de integração (Testcontainers e import do app em cada um dos 55 arquivos). O projeto `api` não define `testTimeout`, então usa o padrão de 5 s.
- **Frontend:** em 2 rodadas, uma passou (99 arquivos, 3m07) e outra teve 1 falha, `mutation-invalidation.test.ts` estourando 15 s (3m50), com a contagem de arquivos caindo de 99 para 93 sem explicação. Esse teste só lê arquivos de forma síncrona: um estouro de 15 s indica worker travado em I/O ou CPU, não teste lento. A correção anterior (`harden-frontend-data`, F4) tirou as causas dentro dos testes; sobrou pressão de recursos (13 workers com jsdom).

## What Changes

- **Backend:** rodar os projetos em sequência dentro do mesmo `vitest run` (`sequence.groupOrder`: `api` = 0, `api:integration` = 1), mantendo um único `npm test` e um único relatório.
- **Backend:** `testTimeout` explícito no projeto `api`, como rede de proteção. A correção de verdade é a sequência acima.
- **Frontend:** limitar o paralelismo (`maxWorkers`) abaixo do número de núcleos e medir. Antes disso, descobrir por que uma rodada contou 93 arquivos em vez de 99. **Resultado (04/12/2026):** nenhum valor eliminou a falha, que vem de pausas da máquina; `maxWorkers` não foi fixado (ver `tasks.md`, 2.1 a 3.1).
- **Frontend:** conferir se o antivírus do Windows varre o repositório e o `node_modules` (hipótese ainda não medida) e, se sim, documentar a exclusão em `frontend/README.md` e `backend/README.md`.
- **Medir e registrar:** `npm test` completo 3 vezes seguidas em cada parte, sem falha, com o tempo de cada rodada anotado.
- Atualizar o P4 em `docs/08-revisao-e-proximas-fases.md` com a data e os números. **Resultado:** backend resolvido; no front a causa foi achada (antivírus do Windows, provável), mas não se resolve no código, e o P4 diz isso.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `project-tooling`: o requisito "Testes" passa a exigir que a suíte completa de cada parte seja estável, isto é, sem falha por tempo quando as partes rodam inteiras, e que os projetos do backend não disputem recursos.

## Impact

- `backend/vitest.config.ts` e `frontend/vitest.config.ts`.
- `backend/README.md` e `frontend/README.md` (só se a exclusão do antivírus se confirmar).
- `docs/08-revisao-e-proximas-fases.md` (P4).
- Nenhuma mudança em `src/`, na API, no banco, no contrato ou nas dependências.
- Item do roadmap: não há em `docs/07-roadmap.md`. É o P4 de `docs/08`.

## Fora do escopo

- Acelerar o `api:integration` (7 min, por causa do import do app em cada arquivo e da execução em série): fica para outra change, porque as opções (`isolate: false`, um banco por worker) têm risco maior, já que os testes hoje dividem um banco só.
- Aumentar o `testTimeout` do front: o critério de pronto de `harden-frontend-data` segue valendo.
- Nada de `docs/01-produto.md` é afetado (a change não mexe em produto). Nenhum documento de `docs/` nem regra do `CLAUDE.md` é contrariado.
