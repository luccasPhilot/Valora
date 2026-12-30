## Why

Em 29/12/2026, às 23:39, uma sincronização zerou de novo as 8 posições do Inter, que continuam existindo. O Pluggy mandou 51 posições do banco: 1 CDB novo com saldo e 50 com saldo zero, marcadas como `TOTAL_WITHDRAWAL`. A regra da change `keep-investments-on-empty-response` só mantém os valores quando **nada** vem com saldo. O CDB novo bastou para ela concluir que o banco tinha voltado, zerar as 8 e tirar o aviso.

Não houve resgate: desde 25/12, último dia com saldo, o único crédito no Inter equivale a 0,7% do que sumiu.

Restaurar só os dados não resolve, porque a sincronização seguinte zeraria tudo outra vez.

## What Changes

- **Regra por posição.** Se nenhuma das posições que tinham saldo volta com saldo, elas ficam mantidas, mesmo que o banco mande posições novas. Cada uma só é liberada quando ela própria volta com saldo ou quando o usuário confirma o resgate. Se parte delas volta com saldo, a que sumiu é um resgate comum e vai a zero, como hoje.
- **Posição que volta com outro id.** Uma posição nova com o mesmo tipo, subtipo, nome, data da compra e vencimento de uma mantida é a mesma: a antiga vai a zero, e o total não dobra.
- **"Resgatei tudo" zera só as posições mantidas.** O CDB novo não é tocado.
- **Aviso com a quantidade:** "8 investimentos do Inter não vieram. Mostrando os valores de 25/12/2026."
- **Reparo dos dados** na migration: devolve o saldo das 8 posições, apaga as fotos `0` falsas e mantém o CDB novo.
- A marca sai de `connections.investments_held_from` e vai para `investments.held_from`.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `open-finance-sync`: a decisão de manter ou zerar passa a ser por posição, com o reconhecimento da posição que volta com outro id.
- `investments-view`: `heldConnections` ganha a quantidade, a confirmação zera só as mantidas e o aviso muda de texto.
- `database-schema`: a marca muda de tabela e entra o reparo de 29/12/2026.

## Impact

- **Backend:** migration nova, `schema.ts`, sincronização (`sync.service.ts` e `investments.repository.ts`), módulos `investments` e `connections`.
- **API:** `GET /investments` ganha `positionsCount` em cada item de `heldConnections`. A rota de confirmação não muda de endereço nem de resposta.
- **Frontend:** schema da API, aviso e confirmação em Investimentos.
- **Documentos:** `docs/01`, `02`, `03`, `04`, `06` e `08`.
- **Dependências novas:** nenhuma.

**Roadmap:** corrige "Investimentos por tipo e instituição, evolução do patrimônio", da Fase 3 de `docs/07-roadmap.md`, já concluído.

**Contraria um documento:** a tabela "Decisões" de `docs/03-arquitetura.md` diz que o critério é "nada com saldo na resposta", para um banco que volta com ids novos ter as posições antigas zeradas. Esta change troca essa decisão e trata os ids novos pela comparação dos dados do título. A linha é atualizada na mesma change.

## Fora do escopo

- Queda parcial, em que o banco perde várias posições mas ao menos uma das antigas continua com saldo: as que somem ainda vão a zero.
- Confirmar o resgate de uma posição mantida por vez.
- Marcar na lista quais posições estão mantidas.
- Levar o histórico e o vínculo com metas para a posição que volta com outro id.
- Reconectar o banco: isso é feito no Meu Pluggy.

Nada aqui entra no "Fora do escopo" de `docs/01-produto.md`: o Valora continua só lendo os dados do banco.
