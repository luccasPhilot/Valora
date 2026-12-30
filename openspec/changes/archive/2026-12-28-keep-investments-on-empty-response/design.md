## Context

`saveInvestments` (`sync.service.ts`) grava o que veio e, com `investmentsCollection === 'complete'`, chama `zeroVanishedWithSnapshots`. Com a lista vazia, todas as posições do banco vão a zero.

Conferido no backup de produção de 28/12/2026, só com contagens:

- O Inter tinha 8 posições com saldo até a foto de 25/12 e nenhuma a partir de 26/12. A conexão está `ok` e não está arquivada.
- As 8 voltam na resposta com `TOTAL_WITHDRAWAL` e saldo zero, com o mesmo `updatedAt`, até o milissegundo (25/12, 21:59:13.149 UTC). Isso indica uma marcação em lote do Pluggy.
- O saldo da conta corrente não subiu e não há transação do Inter desde 24/12. É um indício fraco sozinho, porque a coleta do banco pode estar falhando inteira.
- Em todo o histórico guardado, foi a única vez que um banco passou de "com saldo" a "tudo zero".

O upsert grava esse `0` direto, em qualquer estado da coleta, sem passar por `zeroVanishedWithSnapshots`.

## Goals / Non-Goals

**Goals:**
- Nenhuma resposta sem investimentos com saldo derruba o patrimônio ou grava foto `0`.
- O usuário sabe que o valor é antigo, de que dia ele é, e pode confirmar um resgate real.
- As posições e fotos já afetadas são reparadas.

**Non-Goals:**
- Detectar falha quando só parte das posições some.
- Inventar foto para os dias sem dados.

## Decisions

### 1. O critério é "nenhum investimento com saldo na resposta"

| Investimentos com saldo na resposta | Posições com saldo gravadas | O que acontece |
|---|---|---|
| Nenhum | Sim | Mantém os valores e marca o banco |
| Nenhum | Não | Grava o que veio, como hoje |
| Ao menos um | Qualquer | Grava, zera as que não vieram (coleta completa) e limpa a marca |

"Nenhum" cobre a lista vazia e a lista só com saldos zero. A posição mantida fica intacta, inclusive o `raw`; as que já estavam em zero são gravadas como hoje. A lista vazia numa coleta incompleta continua sem mudar nada, nem a marca.

Alternativas:
- **Só a lista vazia** (a primeira versão desta proposta): não cobre o que aconteceu.
- **Um limite** ("sumiu mais da metade"): se o banco voltar com ids novos, as posições antigas somem todas de uma vez e **precisam** zerar, ou o total dobra.
- **O mesmo `updatedAt` em todas:** é um detalhe interno do Pluggy, que pode mudar.

### 2. Uma coluna na conexão: `investments_held_from`

`date`, nula. É o dia dos valores mantidos: a foto mais recente das posições com saldo do banco. Nula significa que não há nada mantido. Serve de marca e de texto do aviso ao mesmo tempo. Respostas seguidas sem saldo mantêm a primeira data.

Alternativas: um `status` novo na conexão (as contas do banco estão bem, e a faixa de erro apareceria em todas as telas) ou calcular pela idade da foto (não separa este caso de uma falha comum, e não haveria o que confirmar).

A escrita acontece na mesma transação da gravação do banco.

### 3. Sem foto enquanto o valor é mantido

É a regra que já vale para a coleta parcial: a foto registra o que o banco informou naquele dia. Assim, o alerta de 31/12 conta essas posições como pendentes, em vez de um valor antigo virar base do IR em silêncio.

O custo é a tolerância de 7 dias do patrimônio: depois dela, a curva cai até o banco voltar. Repetir o último valor evitaria a queda, mas calaria o alerta de 31/12.

### 4. API

- `GET /investments` ganha `heldConnections: [{ connectionId, institutionName, valuesDate }]`, só com bancos ativos marcados e com posição com saldo. Fica nessa rota porque só a tela Investimentos usa.
- `POST /connections/:id/investments-redemption`, sem corpo, responde 204. Zera as posições com saldo do banco, grava a foto `0` de hoje e limpa a marca, numa transação. Banco inexistente ou arquivado: `NOT_FOUND`. A rota fica no módulo `investments`, dono das posições. Banco sem marca: `CONFLICT`, para que um toque atrasado, depois de o banco voltar, não zere valores bons.

A rota só muda o registro do Valora; nenhum resgate é feito no banco.

### 5. Tela

O aviso fica no topo de Investimentos, um por banco, em texto e com ícone, na faixa `warning-surface`, que o Design System já usa para "Mostrando os dados de…": não é erro nem estouro, então não usa `destructive`. O botão "Resgatei tudo" abre o `ConfirmDialog` que já existe. O aviso não mostra valores, então "Ocultar valores" não o afeta.

### 6. Reparo na migration

O `raw` não separa a posição zerada por engano da resgatada, porque as duas vêm com `TOTAL_WITHDRAWAL`. O que separa é o banco inteiro ter ido a zero no mesmo dia.

**a) Bancos ainda zerados.** Para cada conexão ativa sem nenhuma posição com saldo, vale o dia mais recente com foto positiva, se for de 30/11/2026 em diante (a primeira foto `0` é então de dezembro). As posições com foto positiva nesse dia recebem de volta aquele saldo. As fotos `0` posteriores são apagadas e `investments_held_from` recebe o dia. Posições que zeraram antes não são tocadas.

**b) Bancos que já voltaram.** São apagadas as fotos `0` a partir de 01/12/2026 que ficam entre duas fotos positivas da mesma posição.

Na cópia de produção de 28/12, uma consulta só de leitura com o critério (a) encontra as 8 posições do Inter, com 24 fotos `0` (26 a 28/12), e nenhum outro banco; o (b) não encontra nada.

A data limite protege resgates antigos. Um resgate real de dezembro que caia em (a) volta à tela com o aviso, e "Resgatei tudo" o desfaz.

Alternativa: um script à parte. A migration roda uma vez só, é testável com Testcontainers e já tem o backup `predeploy` na frente.

## Risks / Trade-offs

- [Resgate total real, inclusive num banco com uma posição só, deixa um valor antigo na tela] → O aviso diz a data e o botão resolve.
- [O reparo tocar numa posição errada] → Critério estreito, contagem antes e depois numa cópia de produção e backup `predeploy`.
- [Banco volta com ids novos] → As posições antigas zeram e o total fica certo; o histórico por título recomeça.
- [Curva cai depois de 7 dias] → Aceito e documentado (decisão 3).

## Migration Plan

1. Restaurar um backup recente numa base separada, aplicar a migration e comparar as contagens.
2. Rodar `deploy.sh` no servidor antes de 31/12. Ele faz o backup e o backend aplica a migration ao iniciar.
3. Conferir o aviso e o total em Investimentos.

Para voltar versão, `deploy.sh <commit>` basta: a coluna nula não atrapalha o código anterior. Só que a versão anterior volta a zerar na primeira sincronização. Para desfazer também o reparo, é preciso restaurar o backup `predeploy`.

## Open Questions

Nenhuma.
