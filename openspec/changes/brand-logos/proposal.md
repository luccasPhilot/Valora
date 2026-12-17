## Why

Hoje todo banco aparece com o mesmo ícone genérico e com o nome longo que vem da conta no Open Finance ("Banco Santander Pessoa Física"). Toda transação aparece só com o ícone da categoria, mesmo as de marcas que você reconhece na hora (Spotify, iFood, Apple). Apps como o Pierre e o Pluggy Passport mostram o logo do banco e do estabelecimento, e isso deixa a lista mais fácil de ler de relance e o app com cara de produto acabado.

## What Changes

- **Catálogo de marcas no backend.** Uma lista fixa, no código, de bancos e estabelecimentos conhecidos. Cada marca tem um id (`santander`, `spotify`), o nome curto e os padrões que a reconhecem.
- **Nome curto do banco.** A sincronização passa a gravar em `institution_name` o nome curto do catálogo quando o nome da conta é reconhecido. O nome curto é o mesmo que o Pluggy dá ao banco (o do Pluggy Passport). Para os bancos conectados hoje:

  | Nome que chega do Open Finance | Nome curto |
  |---|---|
  | Banco Santander Pessoa Física | Santander |
  | PICPAY INSTITUIÇÃO DE PAGAMENTO S.A | PicPay |
  | Banco Sofisa S.A. | Banco Sofisa |
  | BANCO INTER | Inter |

  Nome não reconhecido continua como hoje. O nome original continua no `raw` da conta.
- **Marca na API:**
  - a conexão de cada conta em `GET /api/v1/accounts` ganha `brandId`;
  - cada transação em `GET /api/v1/transactions` (lista e detalhe) ganha `merchantBrandId` (estabelecimento reconhecido pela descrição) e `account.brandId` (o banco da conta).
  - As duas marcas são calculadas na leitura, sem coluna nova. Melhorar o catálogo vale para o histórico inteiro, sem migração.
- **Logos guardados no próprio app.** Os arquivos ficam no `frontend` e o app nunca busca logo em site de terceiro. Origem:
  - bancos: o ícone e a cor (`primaryColor`) da lista pública de conectores do Pluggy, baixados uma vez;
  - estabelecimentos: os ícones do Simple Icons (licença CC0), em branco sobre um círculo na cor da marca. Marca sem ícone lá usa o logo do site oficial, baixado uma vez.
  - A origem de cada arquivo fica anotada num README junto dos logos.
- **Interface:**
  - **Contas:** o logo do banco substitui o ícone genérico no card da instituição, e o card ganha uma faixa fina no topo na cor do banco. O cabeçalho do card ganha um resumo do que o banco tem, como no Pluggy Passport: ícone de banco com o número de contas, de cartão com o de cartões, e de investimento com o de investimentos. Tipo com zero não aparece. Para isso, `GET /api/v1/connections` ganha `investmentsCount`.
  - **Transações (lista, caixa "Para revisar" e detalhe):** o logo do estabelecimento ocupa o lugar do ícone da categoria, com um selo pequeno do banco no canto.
  - Sem estabelecimento reconhecido, fica o ícone da categoria, com o mesmo selo. Sem banco reconhecido (inclusive "Dinheiro"), não há selo.
  - A descrição original continua sendo o título da transação.
- **Design System.** Ganha uma seção "Marcas" com as regras:
  - a cor de marca só aparece dentro do avatar do logo e na faixa do card do banco;
  - as cores ficam no catálogo do front, fora de `components/` e `features/`;
  - o avatar tem contorno para logo de fundo branco não sumir no tema claro.
- **Roadmap.** Não havia item para isso. A change cria o item "Logos e nomes curtos de bancos e estabelecimentos" na Fase 3 do [roadmap](../../../docs/07-roadmap.md) e o marca como feito ao arquivar.

### O que contraria documentos atuais (aprovado pelo usuário)

- [docs/06-design-system.md](../../../docs/06-design-system.md):
  - "Calma, com cor só onde importa" e "nunca hex direto em componente": a change abre uma exceção controlada para a cor de marca, no nível 2 escolhido pelo usuário (logo + faixa, sem cartão inteiro colorido);
  - o "Item de transação" deixa de ser sempre a "bolinha com ícone da categoria".
- [docs/04-modelo-de-dados.md](../../../docs/04-modelo-de-dados.md): a regra de `institution_name` muda de "nome da primeira conta `BANK`" para "nome curto do catálogo quando reconhecido; senão, o nome da primeira conta `BANK`".

## Capabilities

### New Capabilities
- `brand-identity`: catálogo de marcas (bancos e estabelecimentos), regras de reconhecimento, logos locais com a origem anotada, avatar com selo do banco e faixa na cor da marca.

### Modified Capabilities
- `open-finance-sync`: `institution_name` passa a ser o nome curto do catálogo quando o banco é reconhecido.
- `accounts-view`: a conexão em `GET /api/v1/accounts` traz `brandId`, e a tela de Contas mostra o logo, a faixa e o resumo de contas, cartões e investimentos de cada banco.
- `bank-archiving`: cada banco em `GET /api/v1/connections` traz `investmentsCount`.
- `transactions-view`: cada transação traz `merchantBrandId` e `account.brandId`, e o item mostra o logo do estabelecimento (ou o ícone da categoria) com o selo do banco.

## Impact

- **Backend:**
  - módulo novo `brands` com o catálogo e as funções de reconhecimento (puras, com testes unitários);
  - sincronização: o nome da instituição passa pelo catálogo;
  - accounts e transactions: os DTOs ganham os ids de marca;
  - connections: o item ganha `investmentsCount`, contado no repositório numa consulta só para todas as conexões.
  - Sem migração e sem coluna nova. `institution_logo_url` continua como está: sempre nulo pelo Meu Pluggy.
- **Frontend:**
  - schemas de `lib/api/accounts.ts`, `lib/api/transactions.ts` e da lista de conexões;
  - `lib/brands/`, com o mapa de id para nome, cor e arquivo, e os SVGs;
  - componente de avatar de marca, `InstitutionCard`, `TransactionItem` e detalhe da transação;
  - teste de contraste e de catálogo.
- **Contrato da API:** campos novos, sem remover nada. Não é breaking change. Os dois lados mudam na mesma change.
- **Dependências:** nenhuma nova. Os SVGs do Simple Icons são copiados para o repositório, não instalados.
- **Arquivos de terceiros:** baixar os ícones do Pluggy e dos sites oficiais é um passo da implementação e pede a sua confirmação antes, com a lista de arquivos.
- **Docs:** 03 (contrato da API e tabela de decisões), 04 (regra de `institution_name`), 06 (seção "Marcas", item de transação, contraste) e 07 (item do roadmap).

## Fora do escopo

- **Cartão do banco inteiro na cor da marca**, como no Pluggy Passport (nível 3). Fica só logo + faixa.
- **Trocar a descrição** da transação pelo nome do estabelecimento. O título continua sendo a descrição do banco.
- **Logo em Investimentos, Faturas, Metas, Planejamento e no widget do iPhone.** Esta change cobre Contas e Transações. As outras telas podem usar o mesmo avatar depois.
- **Marca escolhida por você** (corrigir ou atribuir um logo a uma transação). O reconhecimento é só pelo catálogo.
- **Logos de posições manuais de investimento** (INCO, Binance).
- **Relatório por estabelecimento**, que continua nas ideias do [doc 08](../../../docs/08-revisao-e-proximas-fases.md).
- Conferido contra o "Fora do escopo" de [docs/01-produto.md](../../../docs/01-produto.md): nada desta change esbarra em IA conversacional, carteira com saldo, multiusuário ou movimentação de dinheiro. "Uso comercial" lá significa vender o app. "Comercial" aqui é só o acabamento visual, e o app continua de uso pessoal.
