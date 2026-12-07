## ADDED Requirements

### Requirement: Suíte de testes estável
A suíte completa de cada parte MUST passar sem falha por tempo quando roda inteira com `npm test`, sem depender de rodar os arquivos sozinhos. No backend, os projetos de testes MUST rodar em sequência, de modo que os testes unitários não disputem CPU e disco com os de integração. Travamentos que vêm da máquina, e não da suíte (como o antivírus do Windows pausando processos `node` por dezenas de segundos), ficam fora dessa garantia; o sintoma e o que fazer MUST estar documentados no `README.md` do frontend.

#### Scenario: Suíte completa do backend estável
- **WHEN** `npm test` roda no backend inteiro (unitários e integração) 3 vezes seguidas
- **THEN** as 3 execuções terminam sem nenhum teste falhar por exceder o tempo limite

#### Scenario: Suíte completa do frontend estável
- **WHEN** `npm test` roda no frontend inteiro 3 vezes seguidas
- **THEN** as 3 execuções terminam sem nenhum teste falhar por exceder o tempo limite
- **AND** o número de arquivos de teste reportado é o mesmo nas 3 execuções

#### Scenario: Projetos do backend não rodam ao mesmo tempo
- **WHEN** `npm test` roda no backend
- **THEN** os testes do projeto `api` terminam antes de começar os do projeto `api:integration`

#### Scenario: Travamento da máquina documentado
- **WHEN** uma rodada mostra `Failed to start forks worker` ou termina com menos arquivos de teste que o total
- **THEN** o `README.md` do frontend explica o sintoma, a causa provável e o que fazer
