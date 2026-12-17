# Logos de marcas

Os avatares de bancos e estabelecimentos do Valora. Ficam todos no repositório: o app nunca carrega imagem de marca de outro endereço ([Design System, seção Marcas](../../../../docs/06-design-system.md#marcas)).

Cada arquivo em `logos/` é um círculo de 24 × 24 com o símbolo da marca dentro. O `brands.ts` liga o id ao nome, ao arquivo e, nos bancos, à cor da faixa do card em Contas. Os ids são os mesmos do catálogo do backend (`backend/src/modules/brands/brand-catalog.ts`).

## Origem

Baixados em 17/12/2026. São marcas registradas dos donos, usadas aqui só em uso pessoal.

| Arquivo                                                                                    | Fonte                                                 | Como foi montado                                                                                                                             |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `picpay`, `nubank`, `mercado-pago`, `apple`, `claude`, `uber`, `tiktok`, `shopee`, `ifood` | [Simple Icons](https://simpleicons.org) 16.41.0 (CC0) | Desenho em branco sobre círculo na cor oficial do Simple Icons                                                                               |
| `spotify`                                                                                  | Simple Icons                                          | Desenho verde (`#1ED760`) sobre círculo `#191414`                                                                                            |
| `netflix`                                                                                  | Simple Icons                                          | "N" vermelho (`#E50914`) sobre círculo preto                                                                                                 |
| `santander`                                                                                | Wikimedia Commons, `Banco Santander Logotipo.svg`     | Só a chama, recortada e em branco sobre círculo `#EA1D25`                                                                                    |
| `inter`                                                                                    | Wikimedia Commons, `Logo do banco Inter (2023).svg`   | Só o "inter", em branco sobre círculo `#EA7100`                                                                                              |
| `copel`                                                                                    | Wikimedia Commons, `Copel.svg`                        | Só o símbolo, nas cores originais, sobre círculo branco                                                                                      |
| `renner`                                                                                   | Wikimedia Commons, `Logotipo das Lojas Renner.svg`    | Só o "r" no círculo vermelho                                                                                                                 |
| `amazon`                                                                                   | Wikimedia Commons, `Amazon icon.svg`                  | Ícone inteiro sobre círculo branco                                                                                                           |
| `dominos`                                                                                  | Wikimedia Commons, `Domino's 2025 (symbol).svg`       | Símbolo inteiro sobre círculo branco                                                                                                         |
| `sofisa`                                                                                   | Redesenhado a partir do símbolo do app Sofisa Direto  | Anel laranja (`#FCAF2A`) e ponto verde (`#00A990`) sobre círculo branco, nas proporções do símbolo: o Commons não tem o logo do Banco Sofisa |

Sem logo, por enquanto: Americanas, Panvel, Shein, Wellhub, Droga Raia e Cacau Show. No Commons há só o nome escrito por extenso (ilegível num círculo de 40 px) ou nada. O backend reconhece essas marcas, e a transação mostra o ícone da categoria. Itaú, Bradesco, Banco do Brasil, Caixa e C6 também ficam sem logo até serem conectados.

## Acrescentar uma marca

1. A marca no catálogo do backend (`brand-catalog.ts`), com os testes do reconhecimento.
2. O arquivo `logos/<id>.svg`: círculo de 24 × 24, símbolo legível em 40 px e nos dois temas, sem script nem referência externa.
3. A linha no `brands.ts` (com `color` se for banco) e a origem na tabela acima.

O teste `brands.test.ts` falha se um arquivo sobrar ou faltar, ou se a cor de um banco sumir no card.
