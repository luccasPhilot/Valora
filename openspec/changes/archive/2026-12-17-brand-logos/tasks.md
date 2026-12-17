## 1. Levantamento

- [x] 1.1 Restaurar o dump mais recente de `dumps-Producao/` numa base separada. Conferir se o `raw` das transações reais traz `merchant` (nome ou CNPJ) e registrar a resposta na seção "Open Questions" do `design.md`.
- [x] 1.2 Listar no dump as ~25 descrições normalizadas recorrentes mais frequentes e as assinaturas do alerta de assinatura. Fechar a lista inicial de estabelecimentos e de bancos do catálogo.
- [x] 1.3 Pedir a confirmação do usuário para baixar os logos, com a lista de arquivos, a origem (conectores do Pluggy, Simple Icons, site oficial) e o tamanho aproximado.

## 2. Backend: catálogo e reconhecimento

- [x] 2.1 Criar `backend/src/modules/brands/brand-catalog.ts` com as marcas (`id`, `name`, `kind`, `patterns`); as descrições de exemplo anonimizadas ficam nos testes.
- [x] 2.2 Criar `brand-matcher.ts` com `matchInstitutionBrand(name)` e `matchMerchantBrand(description)`, sobre o texto do `normalizeDescription`, com "mais de uma marca = sem marca".
- [x] 2.3 Testes unitários: ids únicos; cada descrição de exemplo casa com uma única marca; "Banco Santander Pessoa Física", "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A", "Banco Sofisa S.A." e "BANCO INTER" viram Santander, PicPay, Banco Sofisa e Inter; cada nome curto casa com a própria marca; `EBN *SPOTIFY`, `IFD*70.102.094 CAUE ALE` e `APPLE.COM/BILL` casam; `BB BOULEVARD` e um nome fora do catálogo não casam; duas marcas na mesma descrição dão nulo.

## 3. Backend: sincronização e API

- [x] 3.1 No `sync.service`, passar o `institutionName` do `PluggyClient` pelo `matchInstitutionBrand` e gravar o nome curto quando houver marca. Teste com fixture gravada: os itens com contas "Banco Santander Pessoa Física", "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A", "Banco Sofisa S.A." e "BANCO INTER" gravam "Santander", "PicPay", "Banco Sofisa" e "Inter", e um nome fora do catálogo continua com espaços aparados.
- [x] 3.2 Teste de integração (Testcontainers): uma conexão gravada com o nome longo passa ao nome curto na sincronização seguinte.
- [x] 3.3 `GET /api/v1/accounts`: incluir `brandId` na conexão (service), com o schema de saída da rota atualizado. Testes: banco reconhecido, banco fora do catálogo e "Dinheiro" com conexão nula.
- [x] 3.4 `GET /api/v1/connections`: `investmentsCount` por conexão, numa consulta agrupada só no repositório, contando as posições com saldo diferente de zero. Testes de integração: 6 posições com uma zerada dão 5; banco sem investimentos dá 0; banco arquivado com `?archived=true` também traz a contagem.
- [x] 3.5 DTO de transação (lista, detalhe e todo endpoint que devolve o mesmo DTO, como a caixa "Para revisar"): `merchantBrandId` e `account.brandId`, calculados no service, e transferência sem `merchantBrandId`. Testes: assinatura no cartão, gasto em "Dinheiro" e pagamento de fatura.

## 4. Frontend: catálogo e logos

- [x] 4.1 Schemas de `frontend/src/lib/api/accounts.ts`, `transactions.ts` e da lista de conexões com os campos novos (`brandId` nulo aceito), com testes.
- [x] 4.2 Baixar e preparar os logos aprovados na 1.3 em `frontend/src/lib/brands/logos/`: bancos do Pluggy; estabelecimentos montados a partir do Simple Icons (círculo na cor da marca, desenho em branco) ou do site oficial. Escrever o `README.md` com a origem de cada um.
- [x] 4.3 Criar `frontend/src/lib/brands/brands.ts` (`id → name, logo, color?`) e `brandOf(id)` com fallback nulo para id desconhecido.
- [x] 4.4 Testes do catálogo do front: todo id tem arquivo e nenhum arquivo sobra; toda cor de banco tem contraste de pelo menos 1,5:1 contra o `card` nos dois temas (ou o banco fica sem `color`).

## 5. Frontend: componentes e telas

Carregar antes `/frontend-design:frontend-design` e `/ui-ux-pro-max`. O Design System vence.

- [x] 5.1 `BrandAvatar` em `frontend/src/components/`: logo no círculo, `aria-hidden`, contorno `border`, tamanhos de ícone e de selo. Teste de renderização.
- [x] 5.2 `TransactionIcon` em `features/transactions/`:
  - escolhe entre logo do estabelecimento, setas de transferência e ícone da categoria;
  - põe o selo do banco no canto;
  - some junto com o selo no modo "Selecionar" do celular.

  Usar no item da lista (os dois layouts), na caixa "Para revisar" e no cabeçalho do detalhe. Testes: estabelecimento reconhecido com selo, não reconhecido com ícone da categoria e selo, "Dinheiro" sem selo e marca desconhecida pelo front.
- [x] 5.3 `InstitutionCard`: `BrandAvatar` no lugar do `Landmark` quando há marca e faixa `border-t-4` na cor do catálogo. Sem marca, sem faixa. Testes de Contas: card do Santander com logo e faixa, banco fora do catálogo com ícone genérico.
- [x] 5.4 Resumo no cabeçalho do `InstitutionCard`: contas, cartões e investimentos, com ícone, número e texto para leitor de tela (singular e plural), sem os tipos com zero. Testes: "1 conta, 2 cartões, 5 investimentos" e banco sem cartão.
- [x] 5.5 Conferir os estados carregando (skeleton), vazio e erro de Contas, Transações e "Para revisar", nos temas claro e escuro. O avatar não pode quebrar o skeleton.
- [x] 5.6 Conferir Contas, Transações, "Para revisar" e o detalhe em 320, 390, 768, 1024 e 1440 px, nos dois temas e com "Ocultar valores" ligado, sem rolagem horizontal. Confirmar que nenhuma imagem é pedida fora do app (aba de rede).

## 6. Qualidade e documentação

- [x] 6.1 Rodar `typecheck`, `lint` (com `check:tokens`), `format:check` e `test` no backend e no frontend. Conferir `git ls-files --eol | grep -E "w/(crlf|mixed)"` vazio.
- [x] 6.2 Atualizar a documentação:
  - [docs/03-arquitetura.md](../../../docs/03-arquitetura.md): contrato de `/accounts`, `/transactions` e `/connections` e as decisões "catálogo de marcas no código, reconhecido na leitura" e "logos locais, nunca de terceiros";
  - [docs/04-modelo-de-dados.md](../../../docs/04-modelo-de-dados.md): regra do `institution_name`;
  - [docs/06-design-system.md](../../../docs/06-design-system.md): seção "Marcas", item de transação e princípio de cor.
- [x] 6.3 Criar o item "Logos e nomes curtos de bancos e estabelecimentos" na Fase 3 de [docs/07-roadmap.md](../../../docs/07-roadmap.md) e marcá-lo `[x]` ao arquivar.
