## 1. Regra de assinatura

- [x] 1.1 Escrever testes que reproduzem os três casos do proposal (troca de cartão, descrição que varia e "Transfers" em "Assinaturas") e vê-los falhar
- [x] 1.2 Criar `merchantKey` como função pura, com testes para pontuação, intermediário curto e longo, `*`, Pix e descrição sem palavra válida
- [x] 1.3 Acrescentar a `seed_key` da categoria a `ChargeRow` e à consulta, e separar o filtro de assinatura (decisão 2) do de cobrança duplicada, com testes dos dois
- [x] 1.4 Trocar o agrupamento de `findActiveSubscriptions` pela ligação da decisão 3, com testes para a folga exata de 10% e um centavo acima, cobrança a mais no meio, duas assinaturas do mesmo estabelecimento e resultado igual com as linhas em outra ordem
- [x] 1.5 Recuperar a assinatura que uma cobrança a mais partiu em dois pedaços (segunda etapa da decisão 3), com testes para a extra com o valor novo, a extra com a descrição nova e duas assinaturas do mesmo estabelecimento em que só uma já foi cobrada no mês

## 2. Alertas

- [x] 2.1 Trocar a chave do alerta para o estabelecimento e devolver uma situação por estabelecimento, com testes
- [x] 2.2 Criar a migration que converte as chaves existentes, com testes de integração para alerta dispensado, dois alertas do mesmo estabelecimento e igualdade entre o SQL e `merchantKey`
- [x] 2.3 Filtrar bancos arquivados em `findOutflowsSince`, com testes de integração para assinatura e cobrança duplicada

## 3. Cobranças recorrentes

- [x] 3.1 Cobrir com testes, em `category-insights`, as duas assinaturas do mesmo estabelecimento e o valor da cobrança mais recente
- [x] 3.2 Com as skills `frontend-design` e `ui-ux-pro-max` carregadas, trocar a nota e a chave dos itens em `recurring-card.tsx`, com testes, sem mudar a estrutura do cartão
- [x] 3.3 Conferir o cartão em 320, 390, 768, 1024 e 1440 px, nos temas claro e escuro, com os estados carregando, vazio e erro, sem rolagem horizontal

## 4. Verificação

- [x] 4.1 Numa cópia do dump de 29/12/2026, em base separada, aplicar a migration e conferir as seis cobranças, a ausência de "Transporte" e de Pix, e que só os dois estabelecimentos sem alerta anterior geram um novo
- [x] 4.2 Rodar `typecheck`, `lint`, `format:check`, `test` e `build` em `backend/` e `frontend/`, e conferir que não há arquivo com CRLF

## 5. Documentação

- [x] 5.1 Atualizar `docs/01-produto.md` (Alertas e Cobranças recorrentes), `docs/03-arquitetura.md` ("Regra de assinatura em um lugar só"), `docs/04-modelo-de-dados.md` (`dedupe_key` de assinatura) e `docs/08-revisao-e-proximas-fases.md` (D5 e D7 resolvidos). O item "Alertas" de `docs/07-roadmap.md` já está marcado
