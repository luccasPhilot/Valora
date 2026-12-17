## ADDED Requirements

### Requirement: Nome curto da instituição
A sincronização MUST gravar em `institution_name` o nome curto do catálogo de marcas quando o nome da primeira conta `BANK` do item for reconhecido como banco (ver `brand-identity`). Sem reconhecimento, MUST gravar o nome da conta sem espaços nas pontas, como antes. O nome original MUST continuar disponível no `raw` da conta. Uma conexão já gravada com o nome longo MUST passar a ter o nome curto na próxima sincronização bem-sucedida.

#### Scenario: Bancos conectados pelo Meu Pluggy
- **WHEN** as primeiras contas `BANK` de quatro itens se chamam "Banco Santander Pessoa Física", "PICPAY INSTITUIÇÃO DE PAGAMENTO S.A", "Banco Sofisa S.A." e "BANCO INTER"
- **THEN** as conexões ficam com `institution_name` "Santander", "PicPay", "Banco Sofisa" e "Inter"

#### Scenario: Banco fora do catálogo
- **WHEN** a primeira conta `BANK` do item se chama " Cooperativa Exemplo "
- **THEN** a conexão fica com `institution_name` "Cooperativa Exemplo"

#### Scenario: Aviso de consentimento
- **WHEN** o consentimento do Santander está perto de vencer
- **THEN** o aviso diz "O consentimento do Santander vence em …"
