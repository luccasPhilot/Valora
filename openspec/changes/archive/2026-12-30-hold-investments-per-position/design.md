## Context

A regra atual está em `saveInvestments` (`backend/src/modules/sync/sync.service.ts`): qualquer saldo na resposta limpa a marca da conexão e grava tudo o que veio, inclusive os zeros. A marca é da conexão, então o banco inteiro está mantido ou não está.

O que a produção mostra, só com contagens, em 29/12/2026:

| Fato | Número |
|---|---|
| Posições do Inter com saldo antes da sincronização | 8 |
| Delas, zeradas pela resposta | 8 |
| Posições novas com saldo | 1 (CDB comprado em 22/12) |
| Máximo de posições zeradas no mesmo dia num banco, desde 10/11, fora este caso | 2 de 11 |
| Valor aplicado ainda gravado | 5 das 8 (as outras 3 são fundos, que nunca o tiveram) |

O CDB novo tem o mesmo nome de dois CDBs que sumiram, mas compra e vencimento diferentes.

## Goals / Non-Goals

**Goals:**
- Uma posição nova nunca libera nem zera as que já existiam.
- Um resgate comum continua indo a zero sozinho.
- O total não dobra quando o banco reenvia os mesmos títulos com outros ids.
- Recuperar as 8 posições sem tocar em mais nada.

**Non-Goals:**
- Descobrir pela conta corrente se houve resgate.
- Tratar queda parcial.

## Decisions

### 1. A marca fica na posição

`investments.held_from` (`date`, nula) guarda o dia da última foto daquela posição. A migration copia a marca das conexões para as posições com saldo e remove `connections.investments_held_from`, para não haver duas fontes da mesma informação.

Alternativa: manter a marca na conexão e guardar a lista de ids mantidos. Seria outra tabela para dizer o que uma coluna diz. Sem a marca por posição, o erro voltaria no dia seguinte: o CDB novo já seria uma "posição antiga que voltou".

### 2. A regra

Para cada banco, antes de gravar:

- **Livres:** posições com saldo e sem marca. **Mantidas:** as que têm marca.
- **Sumiu:** veio com saldo zero, em qualquer estado da coleta, ou não veio numa coleta completa. Não vir numa coleta incompleta não diz nada, e a posição fica como está.

| Situação | O que acontece |
|---|---|
| Posição vem com saldo | Grava, com foto, e limpa a marca dela |
| Mantida que sumiu de novo | Fica como está, sem foto, com a mesma data |
| Livre que sumiu, e nenhuma livre voltou com saldo | Passa a mantida |
| Livre que sumiu, e ao menos uma livre voltou com saldo | Vai a zero, com foto `0` |
| Posição que já estava em zero | Grava como hoje, com foto `0` |

Posição nova não conta como "livre que voltou". Essa é a diferença que corrige o caso de 29/12.

A decisão fica numa função pura, que recebe as posições gravadas, a resposta e o estado da coleta e devolve o que gravar, manter e zerar. Os cenários são testados sem banco; o repository só executa.

Alternativa: um limite, como "3 ou mais e mais da metade". Cobriria também a queda parcial, mas é um número escolhido com sete semanas de histórico. Pode entrar depois sem mudar o modelo de dados.

### 3. Posição que volta com outro id

Depois de aplicar a regra, cada posição nova com saldo é comparada com as mantidas por tipo, subtipo, nome, data da compra e vencimento. Datas ausentes dos dois lados contam como iguais, o que atende os fundos. Se a quantidade com a mesma combinação é igual dos dois lados, as mantidas dela vão a zero, com foto `0`. Se é diferente, nada é zerado e o aviso continua, para o usuário decidir.

O saldo não entra na comparação, porque muda todo dia.

`CLAUDE.md` proíbe juntar sozinho uma duplicata entre transação manual e do Open Finance. Aqui é outra situação: as duas posições são do mesmo banco e nada digitado pelo usuário é alterado.

Alternativa: deixar tudo para o botão. O total ficaria em dobro até a confirmação, e o usuário teria de dizer "resgatei" sem ter resgatado.

### 4. API e tela

`heldConnections` continua com um item por banco. `valuesDate` passa a ser a data **mais antiga** entre as posições mantidas, para o aviso não prometer um valor mais novo que o real. `positionsCount` traz a quantidade.

`POST /connections/:id/investments-redemption` zera só as posições com `held_from`. A linha da conexão continua sendo travada primeiro (agora com `SELECT ... FOR UPDATE`, porque não há mais o que gravar nela), para esperar uma sincronização em andamento, e a marca é conferida depois.

O aviso mantém lugar, cores e botão. Só os textos mudam:

- Um: "1 investimento do Inter não veio. Mostrando o valor de 25/12/2026."
- Vários: "8 investimentos do Inter não vieram. Mostrando os valores de 25/12/2026."
- Confirmação: "Os 8 investimentos que não vieram vão a zero no Valora. Os outros do Inter continuam. Nada é feito no banco, e o histórico continua na evolução do patrimônio."

### 5. Reparo na migration

Vale para cada conexão ativa que, num dia a partir de 29/12/2026, teve foto `0` em **todas** as posições que tinham saldo na foto anterior, sendo **duas ou mais**. Para cada uma dessas posições:

1. se ela ainda está em zero, `balance_cents` volta ao da última foto com saldo e `held_from` recebe o dia dela;
2. `gross_cents`, `income_tax_cents` e `iof_cents` ficam nulos, porque os gravados são do resgate falso; valor aplicado, taxa e datas continuam;
3. as fotos `0` seguintes à última com saldo são apagadas, inclusive as que uma sincronização gravar até o deploy.

Se o banco voltar antes do deploy, só o passo 3 se aplica, às fotos entre duas com saldo.

Conferido em produção, só com leitura: o critério encontra 8 de 8 no Inter e nenhuma das 19 posições dos outros bancos. O mínimo de duas evita desfazer o resgate real de um banco com uma posição só.

O dump `valora-predeploy-2026-12-29_233538.dump`, de antes da falha, serve para comparar os saldos.

## Risks / Trade-offs

- [Resgate real de tudo, seguido de uma aplicação nova, deixa valores antigos na tela] → O aviso diz a quantidade e a data, e o botão resolve.
- [Banco com um único título, resgatado e reaplicado, mostra os dois até a confirmação] → Mesmo caminho. É melhor pedir uma confirmação do que apagar em silêncio.
- [Queda parcial ainda zera] → Aceito e registrado em `docs/08`. A alternativa da decisão 2 resolve, se acontecer.
- [Posição reenviada com nome ou data diferente aparece em dobro] → O aviso continua, e "Resgatei tudo" tira só as antigas.
- [Um título novo resgatado enquanto outros estão mantidos também fica mantido, e a confirmação zera todos] → Raro. O usuário pode esperar o banco voltar antes de confirmar.
- [A curva do patrimônio cai depois de 7 dias sem foto] → Regra que já existe. A foto de 25/12 ainda cobre 31/12.

## Migration Plan

1. Restaurar o dump de 29/12 às 23:41 numa base separada, aplicar a migration e comparar com o dump de antes da falha: 8 saldos iguais, CDB novo intacto e outros bancos sem mudança.
2. Simular nessa base uma sincronização com a mesma resposta e conferir que as 8 continuam.
3. Rodar `deploy.sh`, que faz o backup antes, e depois uma sincronização manual em produção, com nova conferência.

**Voltar versão:** a versão anterior lê a coluna removida, então é preciso restaurar também o backup `predeploy`, como já diz `docs/05-deploy.md`.

## Open Questions

Nenhuma.
