## Why

Toda transação que a sincronização insere vai para a caixa "Para revisar", mesmo a que uma regra sua já decidiu. Das 82 que chegaram desde que a caixa entrou no ar (25/11), 65 já vinham com a categoria certa e só custaram um "Ok". Simulada nesses dados, a regra desta change dispensaria 40 das 82 sem deixar passar nenhuma das 17 que você corrigiu.

Ajusta a "Caixa de entrada 'Para revisar'" da Fase 4 em [docs/08](../../../docs/08-revisao-e-proximas-fases.md) (já concluída). Não está em `docs/07-roadmap.md`.

## What Changes

- No fim da gravação de cada banco, a sincronização marca como **revisada automaticamente** a transação recém-inserida que:
  - teve a categoria decidida por uma **regra sua**; ou
  - tem uma **descrição já conhecida**: existe transação anterior do Open Finance com a mesma descrição, já revisada, e todas as anteriores têm essa mesma categoria. A categoria **PIX** não entra neste caso.
- Continuam na caixa: descrição nova, descrição que já teve outra categoria, sem categoria, categoria PIX sem regra e possível duplicata.
- A transação revisada automaticamente leva uma marca na lista e a linha "Revisão: Revisada automaticamente" no detalhe. Trocar a categoria dela tira a marca.
- A revisão automática não conta como decisão sua na troca de pendente por postada.

**Contraria documentos:** `docs/01-produto.md` e a spec `review-inbox` dizem que toda transação inserida chega para revisar. São atualizados nesta change, aprovada pelo usuário em 19/12/2026.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `review-inbox`: revisão automática e quando ela vale.
- `open-finance-sync`: revisão das inseridas e troca de pendente por postada.
- `transactions-view`: a marca na lista e no detalhe.

## Impact

- **Banco:** coluna `transactions.is_auto_reviewed boolean not null default false`, com migration.
- **Backend:** módulos `transactions` (regra e repository) e `sync`.
- **API:** `isAutoReviewed` em cada transação.
- **Frontend:** schema, lista e detalhe de Transações.
- **Dependências:** nenhuma nova.

## Fora do escopo

- Esvaziar o que já está na caixa: vale só para o que chegar depois.
- Filtro "revisadas automaticamente", tela para ligar ou desligar e desfazer a revisão.
- Comparação por descrição parecida: só descrição normalizada igual.
- Mudar a escolha da categoria ou as regras. Sem IA.
- Nenhum item da seção "Fora do escopo" de `docs/01-produto.md` é afetado.
