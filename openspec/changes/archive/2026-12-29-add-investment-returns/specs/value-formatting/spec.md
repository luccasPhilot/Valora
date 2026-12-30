## MODIFIED Requirements

### Requirement: Percentual
A formatação de percentual MUST usar vírgula decimal e no máximo uma casa decimal. As taxas de investimento (a contratada, a taxa ao ano e os índices) MUST usar uma função própria, com vírgula decimal e no máximo duas casas decimais.

#### Scenario: Percentual com decimal
- **WHEN** a função recebe `0.125`
- **THEN** devolve `12,5%`

#### Scenario: Taxa com duas casas
- **WHEN** a função de taxa recebe `0.0745`
- **THEN** devolve `7,45%`

#### Scenario: Taxa redonda
- **WHEN** a função de taxa recebe `0.05`
- **THEN** devolve `5%`
