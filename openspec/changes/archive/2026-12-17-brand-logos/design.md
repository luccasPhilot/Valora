## Context

- **Banco.** Pelo Meu Pluggy, o conector de todo item é "MeuPluggy". Por isso `institution_logo_url` fica sempre nulo e `institution_name` é o nome da primeira conta `BANK` ([pluggy-client.ts](../../../backend/src/modules/sync/pluggy-client.ts)), como "Banco Santander Pessoa Física". Esse nome aparece em Contas, nos avisos de conexão, nas faturas, no CSV e na saúde dos dados.
- **Transação.** O item ([transaction-item.tsx](../../../frontend/src/features/transactions/transaction-item.tsx)), a caixa "Para revisar" ([review-item.tsx](../../../frontend/src/features/transactions/review-item.tsx)) e o detalhe ([transaction-detail.tsx](../../../frontend/src/features/transactions/transaction-detail.tsx)) usam `CategoryBadgeIcon`: um círculo de 40 px em `secondary`.
- **Conta.** A transação traz a conta (`id`, `name`, `type`), mas não o banco dela.
- **Referências visuais:** Pierre (logo do estabelecimento com selo do banco) e Pluggy Passport (logo e cor do banco). O usuário escolheu o nível 2 de cor: logo + faixa, sem cartão inteiro colorido.
- **Restrições:**
  - Design System: cor só onde importa e nunca hex em componente;
  - CLAUDE.md: `PluggyClient` é o único que fala com o Pluggy, back e front não dividem código, e testes nunca chamam o Pluggy.

## Goals / Non-Goals

**Goals:**
- Nome curto do banco em todo o app, sem mudar cada tela.
- Logo do banco em Contas e logo do estabelecimento, com selo do banco, nas transações.
- Reconhecimento conservador: um logo errado é pior que nenhum.
- Nenhuma imagem carregada de terceiros.

**Non-Goals:** veja "Fora do escopo" na [proposta](proposal.md). Os principais: cartão colorido inteiro, marca escolhida à mão e logos em Investimentos e Faturas.

## Decisions

### 1. Catálogo no código do backend, reconhecimento na leitura

Módulo novo `backend/src/modules/brands/`:
- `brand-catalog.ts`: a lista de marcas, como dados `readonly`;
- `brand-matcher.ts`: as funções puras `matchInstitutionBrand(name)` e `matchMerchantBrand(description)`.

Os padrões são expressões regulares aplicadas sobre o texto normalizado pelo `normalizeDescription` que já existe (maiúsculas, sem acento, espaços reduzidos):
- banco casa contra o nome da instituição;
- estabelecimento casa contra a descrição.

O `merchantBrandId` e o `brandId` da conta são calculados **na leitura**, sem coluna nova. O cálculo fica no mapeamento de linha para registro dos repositórios de contas e de transações (`toRecord`), que só chamam as funções puras do módulo `brands`. A regra continua toda em `brands`. Assim, todo endpoint que devolve conta ou transação recebe os campos, sem repetir a chamada em cada service: lista, detalhe, caixa "Para revisar", Início, lançamento manual e duplicatas. Vantagens de calcular na leitura:
- melhorar o catálogo vale para o histórico inteiro sem migração e sem esperar a sincronização;
- o custo é baixo: até ~40 marcas × 50 itens por página.

**Alternativas descartadas:**
- **Coluna `brand_id` em `transactions`, gravada na sincronização:** exigiria recalcular o histórico a cada mudança no catálogo, e transação manual não passa pela sincronização.
- **Reconhecer no front:** o nome curto do banco também é usado pelo backend (avisos, CSV, faturas). Reconhecer nos dois lados duplicaria a regra.
- **Tabela de marcas editável pelo usuário:** fora do escopo, porque não há tela para corrigir marca.

### 2. Nome curto gravado na sincronização

O `sync.service` passa o nome que o `PluggyClient` devolve (`institutionName`) por `matchInstitutionBrand`. Se houver marca, grava o nome curto dela em `connections.institution_name`. O `PluggyClient` continua só traduzindo o Pluggy: reconhecer marca é regra do Valora, não do Pluggy.

**De onde vem o nome curto:** é o nome que o Pluggy dá ao conector do banco, o mesmo que o Pluggy Passport mostra. Não é uma abreviação inventada pelo Valora. Por isso "Banco Sofisa" mantém o "Banco" e "BANCO INTER" vira "Inter". Os nomes que chegam do Open Finance variam muito: maiúsculas, razão social, "S.A.", "Instituição de Pagamento", "Pessoa Física". O padrão de cada banco casa com o **termo que identifica o banco** como palavra inteira (`\bSANTANDER\b`, `\bPICPAY\b`, `\bSOFISA\b`, `\bINTER\b`) e ignora o resto.

Como a sincronização já atualiza o nome a cada execução, as conexões existentes passam ao nome curto na próxima rodada, sem migração. O `brandId` da conexão é calculado na leitura a partir do próprio nome curto: os padrões de banco também casam com o nome curto ("Santander", "Banco Sofisa").

**Alternativa descartada:** manter o nome longo no banco e trocar só na exibição. Cada lugar que mostra o nome (avisos, CSV, faturas, saúde dos dados, metas) teria que passar pelo catálogo.

### 3. Regras de reconhecimento conservadoras

- **Começo de palavra:** o padrão começa num limite de palavra (`\bSPOTIFY`, `\bIFD\b`), nunca no meio de outra. Isso evita "BB BOULEVARD" virar Banco do Brasil, como acontece no Pierre. Veja a decisão 4 sobre o "COPELDIS".
- **Ambiguidade = sem marca:** se mais de uma marca casar, a transação fica sem marca. Um teste roda as descrições de exemplo do catálogo e garante que cada uma casa com uma única marca.
- **Transferência sem marca de estabelecimento:** um pagamento de fatura que cite um banco não ganha o logo do banco como "estabelecimento". O selo já mostra o banco.
- **Testes por cenário:** cada marca tem ao menos uma descrição real anonimizada que casa e uma parecida que não casa.

### 4. Lista inicial de marcas vinda dos dados reais

- **Bancos:**
  - os conectados hoje, com o nome que chega do Open Finance e o nome curto do Pluggy: "Banco Santander Pessoa Física" → Santander, "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A" → PicPay, "Banco Sofisa S.A." → Banco Sofisa, "BANCO INTER" → Inter;
  - os comuns do Meu Pluggy (Nubank, Itaú, Bradesco, Banco do Brasil, Caixa, C6, Mercado Pago), para um banco novo já entrar com logo e nome curto. O nome curto de cada um também vem da lista de conectores do Pluggy (decisão 5).
- **Estabelecimentos:** as marcas conhecidas entre as descrições recorrentes do dump de produção de 04/12/2026 (restaurado em `valora_prod_copy`): Spotify, Apple, Anthropic, Wellhub, Uber, Amazon, TikTok, Shein, Shopee, iFood, Domino's, Copel, Americanas, Renner, Panvel, Droga Raia, Cacau Show e Netflix.
- **Formas reais das descrições** que os padrões cobrem: `UBER *UBER *TRIP`, `APPLE.COM/BILL` e `APPLECOMBILL`, `DM *SPOTIFY` e `EBN *SPOTIFY`, `IFD*…` e `IFD …` (com e sem asterisco), `PIX ENVIADO - COPELDIS` e `COPEL-DIS` (Copel colado a outra palavra).
- **Padrão no começo de palavra, não palavra inteira.** Por causa do "COPELDIS", o padrão de estabelecimento começa no início de uma palavra e pode continuar colado a outra (`\bCOPEL`). Nunca casa no meio de uma palavra. "BB BOULEVARD" continua sem marca porque nenhum estabelecimento tem o padrão `BB`. Os padrões de **banco** continuam com palavra inteira (`\bINTER\b`), para "INTERCEL" não virar Inter.
- **Prefixos de intermediário não são marca:** `MP *` (Mercado Pago), `EBN *` (EBANX), `PAG*`. Neles, a marca é o que vem depois do prefixo.
- Nenhuma descrição real entra no repositório sem anonimizar. Os testes usam só a parte que identifica a marca (`EBN *SPOTIFY`, nunca o nome de uma pessoa).

### 5. Logos e cores no front, como arquivos estáticos

`frontend/src/lib/brands/` guarda:
- `brands.ts`: um mapa `id → { name, logo, color? }`;
- `logos/<id>.svg` (ou `.png`, se a fonte não tiver SVG), importados pelo Vite como URL;
- `README.md`: a origem de cada arquivo.

`color` só existe nos bancos e é usado só pela faixa.

O id é o contrato entre os dois lados. Cada lado tem a própria lista, como já acontece com os schemas da API. Um id que o front não conhece cai no ícone padrão. Um teste do front garante que todo id do mapa tem arquivo e que nenhum arquivo está sobrando.

**Origem dos arquivos:**
- **Simple Icons (CC0, versão 16.41.0):** o caminho SVG, montado num SVG próprio com círculo na cor da marca e o desenho em branco (PicPay, Nubank, Mercado Pago, Apple, Claude, Uber, TikTok, Shopee, iFood, Spotify e Netflix).
- **Wikimedia Commons:** marca que não está no Simple Icons. Só o símbolo é recortado do logo e centralizado num círculo, porque o nome escrito por extenso fica ilegível em 40 px (Santander, Inter, Copel, Renner, Amazon e Domino's).
- **Monograma próprio:** o Banco Sofisa, que não tem logo no Commons ("S" branco sobre a cor do banco).
- **Sem logo por enquanto:** Americanas, Panvel, Shein, Wellhub, Droga Raia e Cacau Show, que no Commons só têm o nome por extenso ou nada, e os bancos ainda não conectados (Itaú, Bradesco, Banco do Brasil, Caixa e C6). O backend reconhece todas; sem logo no front, cai no ícone padrão.
- Os arquivos foram montados **uma vez**, durante a implementação, por scripts descartáveis fora do repositório. A lista de conectores do Pluggy não serviu de fonte (ver Open Questions).
- **Sem dependência npm nova:** copiar ~30 caminhos é menos que instalar o pacote inteiro.

**Alternativas descartadas:**
- **`<img src="https://cdn.pluggy.ai/...">`:** cada tela avisaria a um terceiro o que está sendo visto, e o app só roda pela Tailscale.
- **Pacote `simple-icons`:** dependência grande para poucos ícones.

### 6. Componentes

- **`BrandAvatar`** (`frontend/src/components/brand-avatar.tsx`): o círculo com o logo (`<img alt="">`, `aria-hidden`, `ring-1 ring-border`), com o tamanho do círculo atual: `size-10`, 40 px na base de 16 px.
- **`TransactionIcon`** (em `features/transactions/`): escolhe entre o logo do estabelecimento, o ícone de setas da transferência e o `CategoryBadgeIcon`. Põe o selo (`BrandAvatar` em `size-4`, com `ring-2 ring-card`) no canto inferior direito quando `account.brandId` é conhecido. Substitui o `CategoryBadgeIcon` no item, na caixa "Para revisar" e no detalhe.
- **`InstitutionCard`:** troca o `Landmark` pelo `BrandAvatar` quando há marca e ganha a faixa: `border-t-4`, com a cor aplicada por `style={{ borderTopColor }}` a partir do catálogo, porque o Tailwind não gera classes para cores vindas de dados. Sem marca, fica sem faixa e com `Landmark`.
- **Resumo no cabeçalho do `InstitutionCard`** (inspirado no Pluggy Passport), abaixo do nome:
  - ícone `Landmark` com o número de contas `checking` e `savings` do grupo;
  - `CreditCard` com o de cartões;
  - `TrendingUp` com o `investmentsCount` da conexão.

  Ícones de 16 px em `muted-foreground` e números com `tabular-nums`. Cada item tem o texto completo em `sr-only` ("2 cartões"), com singular e plural. Tipo com zero não aparece.
- **`investmentsCount` em `GET /connections`, não em `/accounts`.** A tela de Contas já busca `/connections` para o `isConfigured`, e a contagem é da conexão, não de cada conta. O repositório conta numa consulta agrupada (`count(*) ... group by connection_id`, com saldo diferente de zero), sem N+1. Contas e cartões são contados no front, a partir das contas do grupo, que já estão na tela.
- **`check:tokens`:** continua bloqueando hex em `components/` e `features/`. A cor só entra pelo catálogo em `lib/`.

### 7. Design System

Seção nova "Marcas" em [docs/06-design-system.md](../../../docs/06-design-system.md), com:
- onde a cor de marca pode aparecer (avatar e faixa) e onde não pode (texto, fundos, gráficos);
- o avatar, o selo, o fallback e o "na dúvida, sem logo";
- a origem dos arquivos.

Também mudam a linha "Item de transação" da tabela de componentes e a frase "Calma, com cor só onde importa" (exceção para marcas).

**Contraste:**
- a faixa e o logo são decorativos (o nome segue em texto), então não entram no mínimo de 4,5:1;
- o contorno do avatar usa `border`, já presente no app;
- o teste de tokens confere o anel do selo (`card`) sobre o `card` e não muda.
- Se alguma cor de banco ficar quase igual ao `card` no tema escuro (preto), a faixa some. O teste do catálogo calcula o contraste da cor de cada banco contra o `card` dos dois temas e exige pelo menos 1,5:1 para a faixa ser visível. Abaixo disso, o banco fica sem faixa.

## Risks / Trade-offs

- **Logo errado numa transação** → padrões com palavra inteira, ambiguidade sem marca, testes de "parecido que não casa" e a regra de começar com poucas marcas.
- **Logos de marcas registradas no repositório** → é uso pessoal, sem distribuição. Se o repositório for público no GitHub, os logos ficam visíveis lá. A origem fica anotada para remover rápido se preciso.
- **A cor do banco (vermelho do Santander) lembrar erro** → a faixa é fina, fica no topo do card e nunca no valor. O vermelho de erro continua só em valores e avisos.
- **O nome longo some da interface** → o original continua no `raw` da conta. O nome da conta ("Conta Corrente", "Cartão Visa") não muda, só o da instituição.
- **Catálogo desatualizado** (assinatura nova sem logo) → cai no ícone da categoria, como hoje. Acrescentar uma marca é uma linha no backend, uma no front e um arquivo.
- **Duplicação de ids entre back e front** → aceita, como os schemas da API. O fallback evita quebra, e o README dos logos lembra de mudar os dois lados.

## Migration Plan

- Sem migração de banco.
- O deploy normal (`deploy.sh`) leva tudo junto. Na primeira sincronização depois do deploy, os nomes das conexões viram curtos.
- **Rollback:** voltar a versão. A próxima sincronização grava os nomes longos de novo.

## Open Questions

- ~~**O `raw` das transações reais traz `merchant`?**~~ **Respondido em 16/12/2026 (tarefa 1.1):**
  - **Traz, em 143 de 965 transações (15%)**, com `name`, `businessName`, `cnpj`, `cnae` e `category`. Exemplos: `businessName` "SPOTIFY BRASIL SERVICOS DE MUSICA LTDA." e "COPEL DISTRIBUICAO S.A.".
  - **Decisão:** o reconhecimento casa contra a descrição **e** o `merchant.name` e o `merchant.businessName` do `raw`, quando existirem. O repositório lê só esses dois campos do `raw` (`raw->'merchant'->>'name'`), nunca o JSON inteiro, e eles não saem na API.
  - Intermediários de pagamento aparecem como `businessName` ("EBANX LTDA", "PAGAR.ME S.A.") e não estão no catálogo: a descrição `EBN *SPOTIFY` com `businessName` EBANX continua casando só com Spotify.
- ~~**Listar conectores com as credenciais de desenvolvimento** devolve os conectores reais?~~ **Respondido em 16/12/2026:**
  - **Não.** As credenciais do Meu Pluggy só enxergam o conector "MeuPluggy" e os 14 de sandbox. A lista de conectores não serve de fonte.
  - Os nomes curtos dos bancos seguem o que o Pluggy Passport mostra.
  - Os logos e as cores dos bancos vêm do Simple Icons ou do site oficial, como os de estabelecimento.
  - No Simple Icons (versão 16.41.0) existem PicPay, Nubank, Mercado Pago, Spotify, Apple, Anthropic, Claude, Uber, TikTok, Shopee, iFood e Netflix. Os demais vêm do site oficial.
