# ios-lock-screen-widget Specification

## Purpose
Widget da tela de bloqueio do iPhone, pelo Scriptable, com a quantidade de transações da caixa "Para revisar": formatos circular e inline, o estado "tudo revisado", o comportamento sem conexão, o endereço no parâmetro do widget e o toque, que abre o Scriptable porque o iOS não deixa abrir o app web instalado.
## Requirements
### Requirement: Contador da caixa na tela de bloqueio
O widget MUST rodar no Scriptable, no iPhone, e MUST mostrar a quantidade de transações da caixa "Para revisar", lida de `GET /api/v1/transactions/review-count`. MUST oferecer dois formatos da tela de bloqueio: circular e inline. MUST NOT mostrar valor em reais, descrição de transação nem nenhum outro dado além da quantidade.

#### Scenario: Circular com itens
- **WHEN** a API devolve `count` 2 e o widget está no formato circular
- **THEN** ele mostra o símbolo do Valora com "2" embaixo

#### Scenario: Inline com itens
- **WHEN** a API devolve `count` 2 e o widget está no formato inline
- **THEN** ele mostra "Valora · 2 para revisar"

#### Scenario: Um item
- **WHEN** a API devolve `count` 1 e o widget está no formato inline
- **THEN** ele mostra "Valora · 1 para revisar"

#### Scenario: Mais de 99
- **WHEN** a API devolve `count` 140
- **THEN** o formato circular mostra "99+" e o inline mostra "Valora · 99+ para revisar"

#### Scenario: Formato não suportado
- **WHEN** o script é adicionado num formato que não é circular nem inline
- **THEN** o widget mostra o formato circular

### Requirement: Tudo revisado
Com `count` 0, o widget MUST mostrar que a caixa está vazia, sem mostrar o número zero.

#### Scenario: Circular vazio
- **WHEN** a API devolve `count` 0 e o widget está no formato circular
- **THEN** ele mostra o símbolo do Valora com um ✓ embaixo

#### Scenario: Inline vazio
- **WHEN** a API devolve `count` 0 e o widget está no formato inline
- **THEN** ele mostra "Valora · tudo revisado"

### Requirement: Sem conexão
A cada busca bem-sucedida, o widget MUST guardar no iPhone a quantidade e o instante da busca. Quando a busca falha (Tailscale desligada, servidor fora, resposta fora do formato esperado), o widget MUST mostrar a última quantidade guardada se ela tiver até 24 horas. Sem quantidade guardada, ou com uma de mais de 24 horas, o widget MUST mostrar "–" no lugar do número. O widget MUST NOT mostrar mensagem de erro técnica na tela de bloqueio.

#### Scenario: Falha com número recente
- **WHEN** a busca falha e a última quantidade guardada é 3, de 2 horas atrás
- **THEN** o widget mostra 3

#### Scenario: Falha com número velho
- **WHEN** a busca falha e a última quantidade guardada é de 25 horas atrás
- **THEN** o formato circular mostra o símbolo com "–" e o inline mostra "Valora · –"

#### Scenario: Primeira busca falha
- **WHEN** a busca falha e não há quantidade guardada
- **THEN** o formato circular mostra o símbolo com "–" e o inline mostra "Valora · –"

#### Scenario: Resposta inesperada
- **WHEN** a API responde 200 com um corpo sem `count` inteiro e não negativo
- **THEN** o widget trata como falha e não guarda nada

### Requirement: Endereço do servidor no parâmetro
O endereço do Valora MUST vir do parâmetro do widget (campo "Parâmetro" do Scriptable), e MUST NOT estar escrito no script nem no repositório. O widget MUST aceitar o endereço com ou sem `/` no fim. Sem parâmetro, ou com um que não começa com `https://` ou `http://`, o widget MUST mostrar que falta configurar, sem tentar buscar.

#### Scenario: Endereço com barra no fim
- **WHEN** o parâmetro é "https://valora.exemplo.ts.net/"
- **THEN** o widget busca "https://valora.exemplo.ts.net/api/v1/transactions/review-count"

#### Scenario: Sem parâmetro
- **WHEN** o widget não tem parâmetro
- **THEN** o formato circular mostra o símbolo com "?" e o inline mostra "Valora · configurar"

#### Scenario: Parâmetro inválido
- **WHEN** o parâmetro é "valora.exemplo.ts.net"
- **THEN** o widget mostra que falta configurar e não faz nenhuma requisição

### Requirement: Atualização
O widget MUST pedir ao iOS uma nova atualização 30 minutos depois de cada busca. Rodar o script dentro do Scriptable, fora do widget, MUST mostrar uma prévia dos dois formatos com a quantidade atual.

#### Scenario: Próxima atualização
- **WHEN** o widget termina uma busca às 08:00
- **THEN** ele pede ao iOS para atualizar a partir das 08:30

#### Scenario: Prévia no Scriptable
- **WHEN** o usuário roda o script dentro do app Scriptable
- **THEN** o Scriptable mostra a prévia do formato circular e do inline

### Requirement: Ao tocar no widget
Tocar no widget MUST abrir o Valora instalado na tela inicial, se o teste no iPhone mostrar uma forma de fazer isso. Se a única forma for abrir o Valora no Safari, o widget MUST NOT ter link, e tocar nele abre o Scriptable, como o iOS faz por padrão. O resultado do teste MUST ficar registrado no `widgets/ios/README.md`.

#### Scenario: O app instalado abre
- **WHEN** o teste mostra que um link abre o Valora instalado e o usuário toca no widget
- **THEN** o Valora instalado abre

#### Scenario: Só abre no Safari
- **WHEN** o teste mostra que os links só abrem o Valora no Safari e o usuário toca no widget
- **THEN** o Scriptable abre e o Safari não é aberto

