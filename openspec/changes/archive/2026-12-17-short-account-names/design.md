## Context

A `brand-logos` reconhece o banco pelo nome da primeira conta `BANK` do item e grava o nome curto em `connections.institution_name` (`shortInstitutionName`, em `sync.service.ts`). O nome de cada conta vem do `PluggyClient` (`toSyncedAccount`: `marketingName ?? name`, sem espaços nas pontas) e é gravado por `accounts.upsertMany`, que atualiza o `name` a cada sincronização.

No Meu Pluggy, a conta corrente tem como nome a razão social do banco. É o mesmo texto que vira o nome da instituição, então o catálogo de marcas já reconhece todos os casos reais.

## Goals / Non-Goals

**Goals:**
- Conta corrente e poupança com o nome curto do banco, gravado na sincronização, como já acontece com a instituição.
- Nenhuma mudança na API, no front ou no esquema do banco.

**Non-Goals:**
- Renomear cartões.
- Guardar o nome original numa coluna própria (ele continua no `raw`).
- Calcular o nome curto na leitura.

## Decisions

### 1. Aplicar o nome curto no `sync.service`, antes de gravar as contas

`saveAccounts` passa a gravar as contas com o nome curto. Uma função pura ao lado de `shortInstitutionName` decide o nome:
- conta `checking` ou `savings` cujo nome é reconhecido por `matchInstitutionBrand` → o nome da marca;
- qualquer outra (cartão, nome não reconhecido) → o nome como veio.

As duas funções usam a mesma regra (`matchInstitutionBrand(name)?.name ?? name`), e a de conta só acrescenta a condição do tipo.

**Por que no `sync.service` e não no `PluggyClient`:** o `PluggyClient` só traduz o formato do Pluggy (centavos, sinal, tipo). O nome curto é uma regra do Valora, como o nome curto da instituição, que já fica no `sync.service`. Assim as duas regras de nome ficam juntas, e o `PluggyClient` não passa a depender do catálogo de marcas.

**O nome da instituição não muda de origem:** o `PluggyClient` continua tirando o `institutionName` do nome da conta que veio do Pluggy, não do nome já encurtado. Para os bancos do catálogo, o resultado é o mesmo.

### 2. Gravar, e não calcular na leitura

O nome da conta aparece em muitos lugares: Contas, Transações, filtros, metas vinculadas, faturas, avisos, CSV e o `.zip` de exportação. Gravar o nome curto faz todos mudarem juntos, sem tocar em cada consulta. É a mesma escolha feita para `institution_name` na `brand-logos` (decisão 2 dela).

### 3. Só contas correntes e poupanças

Cartão tem nome de produto ("ELITE CASHBACK VISA SIGNATURE", "Santander Free Visa"). Encurtar um cartão que cita o banco apagaria o produto, e a linha do cartão já mostra o banco no card de Contas. Por isso a condição é o tipo da conta (`checking` ou `savings`, vindos do `BANK` do Pluggy), não só o nome.

## Risks / Trade-offs

- **Poupança e corrente do mesmo banco com o mesmo nome** ("Santander" e "Santander") → a linha da conta já mostra o tipo e o final do número ("Conta corrente · final 7905", "Poupança · final 1234").
- **Uma conta com nome próprio que cita o banco perde o resto do nome.** Já acontece com a conta do PicPay: "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A (Conta Pré-paga)" vira "PicPay", e o "Conta Pré-paga" sai do nome. É aceitável, porque o tipo da conta continua na tela. Se um dia um nome assim fizer falta, a regra passa a exigir que o nome da conta seja o próprio nome do banco.
- **O nome longo some da interface** → continua no `raw` da conta, como o da instituição.
- **Rollback:** voltar a versão; a próxima sincronização grava os nomes longos de novo.

## Migration Plan

- Sem migração de banco.
- Depois do deploy, os nomes mudam na primeira sincronização ("Sincronizar agora" ou a das 07:00).
