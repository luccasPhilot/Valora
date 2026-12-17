## ADDED Requirements

### Requirement: Nome curto da conta do banco
A sincronização MUST gravar no nome de cada conta corrente e poupança o nome curto do catálogo de marcas quando o nome da conta for reconhecido como banco (ver `brand-identity`), pela mesma regra do nome curto da instituição. Cartões de crédito MUST continuar com o nome do produto, mesmo que ele cite um banco. Sem reconhecimento, MUST gravar o nome da conta sem espaços nas pontas, como antes. O nome original MUST continuar disponível no `raw` da conta. Uma conta já gravada com o nome longo MUST passar a ter o nome curto na próxima sincronização bem-sucedida. A conta manual "Dinheiro" MUST NOT ser alterada.

#### Scenario: Contas correntes do Meu Pluggy
- **WHEN** as contas correntes de quatro itens se chamam "Banco Santander Pessoa Física", "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A", "Banco Sofisa S.A." e "BANCO INTER"
- **THEN** as contas ficam com os nomes "Santander", "PicPay", "Banco Sofisa" e "Inter"

#### Scenario: Cartão que cita o banco
- **WHEN** um cartão de crédito do PicPay se chama "PicPay Card Visa"
- **THEN** o cartão continua com o nome "PicPay Card Visa"

#### Scenario: Conta fora do catálogo
- **WHEN** a conta corrente se chama " Cooperativa Exemplo "
- **THEN** a conta fica com o nome "Cooperativa Exemplo"

#### Scenario: Nome longo já gravado
- **WHEN** a conta corrente do Banco Sofisa está gravada como "Banco Sofisa S.A." e a sincronização roda de novo
- **THEN** a conta passa a se chamar "Banco Sofisa", e o `raw` dela continua com "Banco Sofisa S.A."

#### Scenario: Transações mostram o nome curto
- **WHEN** a lista de Transações mostra uma compra da conta corrente do Santander, depois da sincronização
- **THEN** o item traz a conta com o nome "Santander"
