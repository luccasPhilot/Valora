## MODIFIED Requirements

### Requirement: Alerta de assinatura detectada
O sistema MUST criar um alerta `subscription_detected` quando houver pelo menos 3 saídas postadas do Open Finance do mesmo estabelecimento, em qualquer conta, com 25 a 35 dias entre cobranças consecutivas, e a última delas tiver até 45 dias. O estabelecimento MUST ser a primeira palavra da descrição normalizada que comece com quatro letras e não seja genérica (intermediário de pagamento ou termo de extrato), sem pontuação; sem nenhuma, MUST ser a descrição inteira.

O valor de cobranças consecutivas MUST ser idêntico, exceto quando as duas estão na categoria "Assinaturas": nesse caso, MUST ser aceita uma diferença de até 10% da cobrança anterior. Uma cobrança a mais do mesmo estabelecimento MUST NOT impedir a detecção, mesmo que venha com o valor ou a descrição do mês seguinte. Duas assinaturas do mesmo estabelecimento MUST ser reconhecidas como sequências separadas.

O sistema MUST NOT considerar parcelas, categorias `transfer`, a categoria "Transporte", valores abaixo de R$ 5,00, pendentes, lançamentos manuais nem contas de banco arquivado. Uma saída com categoria do Pluggy iniciada por "Transfer" MUST ser desconsiderada, a menos que esteja na categoria "Assinaturas".

O alerta MUST nascer uma vez por estabelecimento. Uma nova cobrança, outro cartão, outra descrição ou outro valor do mesmo estabelecimento MUST NOT gerar outro.

#### Scenario: Três meses seguidos
- **WHEN** há cobranças de R$ 39,90 de "STREAMING EXEMPLO" em 05/08, 04/09 e 05/10 e hoje é 10/10
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Só duas cobranças
- **WHEN** há apenas as cobranças de 04/09 e 05/10
- **THEN** nenhum alerta é criado

#### Scenario: Intervalo irregular
- **WHEN** as cobranças têm 10 dias e depois 60 dias de intervalo
- **THEN** nenhum alerta é criado

#### Scenario: Troca de cartão
- **WHEN** há duas cobranças mensais de R$ 39,90 de "STREAMING.COM/BILL SAO PAULO BRA" num cartão e a terceira, "STREAMING.COM/BILL", em outro
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Intermediário e cidade diferentes
- **WHEN** as três cobranças mensais de mesmo valor chegam como "DM STREAMING STOCKHOLM BRA", "DL STREAMING P47A1 SAO PAULO BRA" e "EBN*STREAMING"
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Estabelecimentos diferentes no Pix
- **WHEN** há três saídas mensais de mesmo valor, "PIX ENVIADO - LOJA UM", "PIX ENVIADO - PADARIA DOIS" e "PIX ENVIADO - OFICINA TRES"
- **THEN** nenhum alerta é criado

#### Scenario: Valor muda
- **WHEN** as três cobranças, fora da categoria "Assinaturas", têm valores diferentes
- **THEN** nenhum alerta é criado

#### Scenario: Folga na categoria Assinaturas
- **WHEN** as três cobranças mensais estão em "Assinaturas" e valem R$ 100,00, R$ 110,00 e R$ 100,00
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Acima da folga
- **WHEN** as três cobranças mensais estão em "Assinaturas" e valem R$ 100,00, R$ 100,00 e R$ 110,01
- **THEN** nenhum alerta é criado

#### Scenario: Posto de combustível
- **WHEN** há três abastecimentos mensais de R$ 100,00 no mesmo posto, na categoria "Transporte"
- **THEN** nenhum alerta é criado

#### Scenario: Cobrança a mais no meio
- **WHEN** há cobranças iguais em 05/08, 04/09, 04/09 e 05/10 e hoje é 10/10
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Cobrança a mais já com o valor novo
- **WHEN** a categoria é "Assinaturas", há cobranças de R$ 100,00 em 05/08 e 04/09 e de R$ 105,00 em 06/09 e 05/10, e hoje é 10/10
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Assinatura encerrada
- **WHEN** a última de três cobranças mensais foi há 100 dias
- **THEN** nenhum alerta é criado

#### Scenario: Quarta cobrança
- **WHEN** a assinatura já foi avisada e chega a cobrança do mês seguinte
- **THEN** continua existindo um único alerta

#### Scenario: Pix mensal para uma pessoa
- **WHEN** há um Pix de R$ 30,00 para a mesma pessoa todo mês, com a categoria do Pluggy "Transfer - PIX" e fora da categoria "Assinaturas"
- **THEN** nenhum alerta é criado

#### Scenario: Assinatura que o Pluggy chama de transferência
- **WHEN** as três cobranças mensais têm a categoria do Pluggy "Transfers" e estão em "Assinaturas"
- **THEN** nasce um alerta `subscription_detected`

#### Scenario: Taxa abaixo do mínimo
- **WHEN** uma cobrança de R$ 3,85 se repete todo mês
- **THEN** nenhum alerta é criado

#### Scenario: Banco arquivado
- **WHEN** as três cobranças mensais são de um cartão de banco arquivado
- **THEN** nenhum alerta é criado

#### Scenario: Alerta dispensado
- **WHEN** o usuário dispensou o alerta e a próxima cobrança chega, no mesmo cartão ou em outro
- **THEN** nenhum alerta novo aparece

## ADDED Requirements

### Requirement: Cobrança duplicada só de banco ativo
O alerta `duplicate_charge` MUST NOT considerar contas de banco arquivado.

#### Scenario: Banco arquivado
- **WHEN** as duas cobranças iguais são de uma conta de banco arquivado
- **THEN** nenhum alerta é criado

### Requirement: Conversão dos alertas de assinatura
Ao atualizar, o sistema MUST converter a identificação dos alertas `subscription_detected` existentes para a do estabelecimento, mantendo as datas de leitura e de dispensa. Quando vários alertas abertos forem do mesmo estabelecimento, MUST permanecer aberto só um, de preferência um já dispensado, e os outros MUST ser resolvidos.

#### Scenario: Assinatura já dispensada
- **WHEN** o usuário tinha dispensado o alerta de "STREAMING EXEMPLO SAO PAULO BRA" antes da atualização e a assinatura continua ativa
- **THEN** a avaliação seguinte não cria outro alerta

#### Scenario: Dois alertas do mesmo estabelecimento
- **WHEN** existem dois alertas de "STREAMING EXEMPLO", um dispensado e um não
- **THEN** o dispensado permanece com a identificação nova, o outro é resolvido e nada aparece no sino
