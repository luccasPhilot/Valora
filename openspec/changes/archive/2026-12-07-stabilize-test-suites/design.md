## Context

- `backend/vitest.config.ts` tem dois projetos: `api` (unitário, `include: src/** e test/**`, sem `testTimeout`, então 5 s) e `api:integration` (Testcontainers, `testTimeout` 30 s, `hookTimeout` 120 s, `fileParallelism: false`).
- Num `vitest run`, os projetos rodam ao mesmo tempo. O `api` usa todos os workers; o `api:integration` importa o app em cada um dos 55 arquivos enquanto o Docker roda o PostgreSQL. Em 26/11/2026 a soma estourou 5 s no primeiro teste de 5 arquivos de `test/api/*` (que sozinhos levam ~400 ms; medido de novo em 04/12/2026: 0,9 a 1,0 s com o projeto `api` rodando sozinho).
- `frontend/vitest.config.ts`: jsdom, `testTimeout` 15 s, `unstubGlobals: true`, sem limite de workers (o padrão do Vitest usa quase todos os núcleos; a máquina tem 14). Tempo ocupado em jsdom: 35–47%.
- Medições de 26/11/2026 (máquina ociosa): backend completo 9m40 com 5 falhas; `api` sozinho 8,7 s; `api:integration` sozinho 7m05; front 3m07 (verde) e 3m50 (1 falha, `mutation-invalidation.test.ts` em 15 s, sendo que ele só lê arquivos de forma síncrona).

## Goals / Non-Goals

**Goals:**
- `npm test` completo de cada parte passa 3 vezes seguidas, sem falha por tempo.
- Um único comando e um único relatório por parte (nada de `test:unit && test:integration` no `npm test`).
- Causa de cada falha explicada com medição, não só um timeout maior.

**Non-Goals:**
- Acelerar o `api:integration` (outra change; ver "Fora do escopo" da proposta).
- Aumentar o `testTimeout` do front.
- Mudar qualquer teste, `src/`, API, banco ou dependência.

## Decisions

### 1. Projetos do backend em sequência com `sequence.groupOrder`

- `api` com `sequence: { groupOrder: 0 }` e `api:integration` com `groupOrder: 1`. O Vitest termina o grupo 0 antes de começar o 1.
- **Por quê:** a falha vem da disputa entre os dois projetos. Em sequência, o `api` roda como no isolado (8,7 s) e o de integração como no isolado (7 min, 0 falhas).
- **Alternativa descartada:** `"test": "npm run test:unit && npm run test:integration"`. Funciona, mas gera dois relatórios, dois startups e a cobertura/filtro por arquivo deixa de se comportar como um `vitest run` só. A sequência dentro do Vitest mantém o `vitest run <arquivo>` que o time já usa.
- **Verificar na implementação:** o `globalSetup` de integração roda antes de todos os testes, então o contêiner sobe antes do grupo 0. Isso é inofensivo (o contêiner fica ocioso), mas se o arranque dele ainda competir com o grupo 0, a mitigação é ver na prática e, se preciso, mover o `globalSetup` para o grupo 1 (ver Risco 1).

### 2. `testTimeout` explícito no projeto `api` (backend)

- `testTimeout: 15_000` no `api`, alinhado ao do front. É rede de proteção para o caso de a máquina estar sob pressão de fora (antivírus, outro programa), não a correção. O primeiro teste de `test/api/*`, que leva até 1 s com o projeto `api` sozinho, continua com margem de 15 vezes.
- **Alternativa descartada:** subir o app uma vez por arquivo (`beforeAll`). Os arquivos de `test/api/*` criam um app por teste de propósito (isolamento do `logLines`); mudar isso mexe em 5 arquivos de teste sem atacar a causa.

### 3. Frontend: limitar workers e medir antes de decidir

- Passo de **diagnóstico** primeiro: rodar o front completo com `--reporter=verbose` e `--maxWorkers` de 4, 7 e 10, 3 vezes cada, anotando falhas e tempo. Só se algum valor eliminar as falhas sem aumentar muito o tempo ele vai para o `vitest.config.ts` (`maxWorkers` fixo, escolhido pela medição).
- Investigar a contagem de arquivos (99 vs 93) na rodada com falha: ver se o relatório perdeu arquivos por um worker que morreu (memória ou timeout de carregamento) e, se sim, registrar a causa.
- **Antivírus do Windows:** medir a varredura de I/O (a leitura síncrona de ~centenas de arquivos de `src/` em `mutation-invalidation.test.ts` é um bom termômetro). Se a exclusão do repositório e do `node_modules` do Defender zerar as falhas, a recomendação entra nos dois READMEs. Não mexo na configuração do Windows do usuário: só documento.
- **Alternativa descartada:** `testTimeout` maior no front. Esconderia o worker travado e quebra o critério de pronto de `harden-frontend-data`.

### 4. Prova de que está estável

- 3 rodadas completas seguidas em cada parte, com o tempo anotado em `tasks.md`. Uma falha em qualquer rodada reabre o diagnóstico; não vale "passou na segunda".

## Risks / Trade-offs

- [O contêiner do Testcontainers subindo no `globalSetup` ainda compete com o grupo 0] → medir na primeira rodada; se competir, mover o `globalSetup` para só o projeto de integração iniciar depois do grupo 0 (`provide` do `databaseUrl` já é por projeto).
- [Rodar em sequência soma os tempos: 8,7 s a mais no backend] → desprezível frente aos 7 min do integração.
- [`maxWorkers` baixo deixa o front mais lento] → escolher o valor pela medição, aceitando algum minuto a mais em troca de estabilidade.
- [A causa do front pode ser o antivírus, fora do código] → documentar o sintoma e a exclusão recomendada; se não houver como reproduzir a falha em 3 rodadas, registrar isso na tarefa de fechamento em vez de afirmar uma correção que não medi.
