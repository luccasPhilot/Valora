## Context

`reviewed_at` nulo significa "para revisar". A sincronização insere nulo, detecta duplicatas e depois categoriza o banco inteiro, na mesma transação do banco de dados. Só depois da categorização se sabe a origem da categoria.

## Goals / Non-Goals

**Goals:** tirar da caixa o que não traz dúvida e deixar claro o que o app revisou sozinho.

**Non-Goals:** rever o que já está na caixa; descrição parecida; preferências.

## Decisions

**1. Decisão em função pura, depois da categorização.** `canAutoReview` (`auto-review.ts`) recebe a transação e o histórico da descrição. `AutoReviewer` junta a leitura e a gravação, como o `DuplicateDetector`. Só examina os ids inseridos na execução, então nunca muda a revisão de quem já existia.

**2. O histórico são as transações do Open Finance gravadas antes desta execução.** Duas compras iguais que chegam juntas pela primeira vez não validam uma à outra. Basta uma anterior com outra categoria, ou sem categoria, para ir à caixa. Ao menos uma anterior precisa estar revisada: categoria que você ainda não conferiu não serve de prova.

**3. PIX pelo nome da categoria.** "PIX" é uma categoria criada pelo usuário, sem `seed_key`. A comparação usa o nome normalizado. Uma regra sua que leve a "PIX" dispensa a revisão, porque é decisão explícita.

**4. Coluna booleana `is_auto_reviewed`.** `reviewed_at` continua sendo a única definição da caixa, do contador e do push; a coluna só diz quem revisou. Trocar a categoria, uma ou em massa, volta para `false`.

**5. Não é decisão do usuário.** Uma pendente só com revisão automática some na hora, como uma não revisada. Se contasse como decisão, uma compra cancelada ficaria até 5 dias no extrato. A postada que chega é avaliada por conta própria.

## Risks / Trade-offs

- [Compra de outro tipo no mesmo lugar, com a mesma descrição] → passa sem revisão; a marca na lista permite conferir.
- [Categoria "PIX" renomeada] → as descrições conhecidas dela deixam de ser exceção.
- [Regra errada] → o erro não aparece mais na caixa. Corrigir a regra recategoriza o histórico, como hoje.
- [O banco muda a descrição de uma transação já revisada automaticamente] → continua revisada, como qualquer outra já revisada.

## Migration Plan

Migration aditiva, com `false` nas existentes. Voltar a versão do app ignora a coluna.
