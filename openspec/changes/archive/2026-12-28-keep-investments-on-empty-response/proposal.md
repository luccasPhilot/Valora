## Why

Em dezembro de 2026, o Inter mudou a integração dele, a conexão caiu no Meu Pluggy e os investimentos do banco sumiram do Valora, embora continuem existindo. O backup de produção de 28/12/2026 mostra a causa: em 25/12, o Pluggy marcou as 8 posições com saldo como resgatadas (`TOTAL_WITHDRAWAL`, saldo zero), todas no mesmo instante. O Valora aceitou e grava fotos `0` desde 26/12.

O mesmo aconteceria com uma lista vazia numa coleta completa, que hoje também quer dizer "tudo resgatado".

A correção precisa chegar antes de 31/12, porque a foto desse dia é a base dos bens e direitos no IR.

## What Changes

- **Um banco não vai mais a zero de uma vez.** Se o banco tinha posições com saldo e a resposta não traz nenhum investimento com saldo (tudo resgatado ou lista vazia), o Valora mantém o último valor e não grava foto `0`.
- **Aviso em Investimentos.** "O Inter não enviou seus investimentos. Mostrando os valores de 19/12/2026." O aviso some sozinho quando o banco volta a mandar investimentos com saldo.
- **Botão "Resgatei tudo".** Se o resgate foi real, você confirma e as posições daquele banco vão a zero, com a foto do dia.
- **Reparo do que já foi zerado.** Uma migration devolve o último saldo às posições zeradas de uma vez e apaga as fotos `0` falsas. O `deploy.sh` já faz um backup antes de aplicá-la.

O que **não** muda:
- Se só uma parte das posições some ou é resgatada, e o banco ainda traz alguma com saldo, elas continuam indo a zero na hora. Isso também evita somar em dobro quando o banco volta com ids novos.

Itens cobertos (já marcados como feitos, nenhum item novo): `docs/07-roadmap.md`, Fase 3, **Investimentos** e **Evolução do patrimônio**. A change completa a correção S4 de `docs/08-revisao-e-proximas-fases.md`, que tratou só a coleta parcial.

### Contraria documentos (a decisão é do usuário)

`docs/03-arquitetura.md` (passo 6 da sincronização e tabela "Decisões"), `docs/04-modelo-de-dados.md` ("Posição que sumiu = posição zerada") e `docs/02-open-finance.md` ("Coleta parcial de investimentos") mandam zerar com a lista vazia e gravar sempre o que vem com `TOTAL_WITHDRAWAL`. Se a change for aprovada, os três mudam junto com ela.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `open-finance-sync`: uma resposta sem nenhum investimento com saldo deixa de zerar o banco e passa a marcá-lo.
- `investments-view`: aviso de valores mantidos e confirmação do resgate total.
- `database-schema`: coluna nova em `connections` e o reparo das posições zeradas.

## Impact

- **Banco:** uma migration com a coluna `connections.investments_held_from` e o reparo dos dados.
- **Backend:** `modules/sync/` (regra dos valores mantidos), `modules/investments/` (bancos com valores mantidos e a confirmação) e `modules/connections/` (a marca).
- **API:** `GET /api/v1/investments` ganha `heldConnections`; rota nova `POST /api/v1/connections/:id/investments-redemption`. Nada é removido.
- **Frontend:** `features/investments/` e `frontend/src/lib/api/investments.ts`.
- **Docs:** `01-produto.md` a `04-modelo-de-dados.md`, `06-design-system.md` e `08-revisao-e-proximas-fases.md`.
- **Change `add-investment-returns`:** muda o mesmo requisito da sincronização. Esta deve entrar primeiro, e a outra é ajustada numa das tarefas.
- **Dependências:** nenhuma nova.

## Fora do escopo

- **Reconectar o banco.** Isso continua sendo feito no Meu Pluggy.
- **Juntar posições antigas com as de ids novos.** Se o Inter voltar com outros ids, o total fica certo, mas o histórico de cada título recomeça.
- **Preencher as fotos dos dias sem dados.** O patrimônio usa a foto anterior por até 7 dias. Depois disso, a curva cai até o banco voltar; o total de hoje continua certo.
- **Aviso no sino ou por push.** O aviso fica só na tela Investimentos. Em 31/12, o alerta de foto pendente que já existe conta as posições mantidas.
- Nenhum item de "Fora do escopo" de `docs/01-produto.md` é tocado.
