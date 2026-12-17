## Context

A caixa "Para revisar" (`review-inbox`) já tem o contador em `GET /api/v1/transactions/review-count`, que devolve `{ "count": <inteiro> }`. É o mesmo número do aviso "12 para revisar" do Início e do push diário.

O Valora é um PWA servido pela Tailscale (`tailscale serve`), sem login. O iOS só aceita widgets de apps nativos. O usuário trabalha no Windows, então um app nativo (Xcode, que só roda no Mac, e a conta de desenvolvedor da Apple) fica caro para um contador.

O Scriptable é um app gratuito do iOS que roda JavaScript com APIs próprias (`ListWidget`, `Request`, `FileManager`, `SFSymbol`) e permite widgets da tela de bloqueio (`accessoryCircular`, `accessoryInline`) desde o iOS 16. A requisição dele é nativa: não passa por CORS e não manda `Sec-Fetch-Site`.

## Goals / Non-Goals

**Goals:**

- Mostrar na tela de bloqueio quantas transações esperam revisão, nos formatos circular e inline.
- Não mudar backend, frontend nem infra.
- Não guardar o endereço da tailnet no repositório.
- Testar as regras do widget no CI sem dependência nova.

**Non-Goals:**

- Formato retangular, widgets da tela inicial, app nativo, Android.
- Mostrar qualquer valor em reais.
- Fazer o widget funcionar sem a Tailscale.

## Decisions

### 1. Scriptable em vez de app nativo ou Atalhos

- **Escolhido:** Scriptable. O script é um arquivo só, instalado copiando o texto para o app. Não precisa de Mac nem de conta de desenvolvedor.
- **App nativo (SwiftUI + WidgetKit):** daria widget interativo e `privacySensitive` (esconder com o celular travado), mas exige Mac, Xcode e US$ 99/ano, ou reassinar a cada 7 dias. Fica para quando houver um motivo maior que um contador.
- **Atalhos:** não faz widget que se atualiza sozinho.

### 2. Pasta `widgets/ios/` na raiz

- **Escolhido:** uma pasta própria, ao lado de `backend/`, `frontend/` e `infra/`. Não é projeto Node: não tem `package.json`, só o script, o teste e o README.
- **Dentro de `frontend/`:** descartado. O script não passa pelo Vite, não é TypeScript e roda num ambiente que não é o navegador. Ele também cairia no ESLint e no `typecheck` do front, que não entendem as APIs do Scriptable.
- Isso contraria a frase "três partes independentes" do `CLAUDE.md` e da `docs/03-arquitetura.md`. Com a aprovação, os dois documentos passam a citar `widgets/` e a tabela "Decisões" ganha a linha do Scriptable.

### 3. Script único, com as regras em funções puras e testáveis

O Scriptable instala um arquivo só, então o script tem duas partes:

- **Funções puras** que não usam nenhuma API do Scriptable:
  - `formatBadge(count)`: devolve o que vai no circular (`'✓'`, `'2'`, `'99+'`);
  - `formatInline(count)`: devolve a linha (`'Valora · 2 para revisar'`, `'Valora · tudo revisado'`);
  - `resolveDisplayState({ fetched, cached, now })`: decide entre o número buscado, o guardado ou nenhum (24 h);
  - `buildCountUrl(widgetParameter)`: valida o parâmetro e monta a URL, ou devolve que falta configurar;
  - `parseCountResponse(body)`: aceita só `count` inteiro e não negativo.
- **A parte do Scriptable** (`main`), que busca, guarda, monta o widget e pede a próxima atualização. Ela só roda quando `ListWidget` existe.
- No fim do arquivo, `module.exports` expõe as funções puras quando `module` existe. O teste em Node importa o mesmo arquivo que vai para o iPhone, sem cópia.

Os textos e limites ficam em constantes no topo (`MAX_BADGE_COUNT = 99`, `STALE_AFTER_MS`, `REFRESH_AFTER_MS`).

### 4. Testes com `node --test`, sem dependência

- **Escolhido:** `widgets/ios/valora-review-widget.test.js` com `node:test` e `node:assert`, no padrão AAA e com nomes `should_..._when_...`. Roda com `node --test "widgets/ios/*.test.js"`, no Node 26 do `.nvmrc`.
- **Vitest:** exigiria um `package.json` e um `package-lock.json` só para isso.
- O CI ganha um job `widgets`, com `actions/setup-node` lendo o `.nvmrc` e o comando acima. A parte do Scriptable não tem teste automático: é conferida no iPhone (tarefa no fim).
- O script é JavaScript puro, sem `var`, com `async/await`, LF e o estilo do `.prettierrc.json` da raiz.

### 5. Endereço no parâmetro do widget

- **Escolhido:** o endereço vem de `args.widgetParameter`, o campo "Parâmetro" que o iOS mostra ao editar o widget. O repositório não guarda o nome da máquina nem da tailnet.
- **Constante no topo do script:** obrigaria editar o script a cada atualização e convidaria a commitar o endereço.
- Ao rodar dentro do app Scriptable, para a prévia, não existe parâmetro. O script pede o endereço uma vez num `Alert` e o guarda no `Keychain` do Scriptable só para a prévia.

### 6. Sem conexão: último número por até 24 h

- A cada busca boa, o script grava `{ count, fetchedAt }` num arquivo JSON local do Scriptable (`FileManager.local()`).
- **Por que 24 h:** a sincronização roda uma vez por dia. Um número de algumas horas ainda vale; um de mais de um dia engana.
- **Por que traço e não erro:** a tela de bloqueio fica à vista o dia todo. Um ícone de erro piscando sempre que a Tailscale cai seria ruído. O traço diz "não sei" sem alarmar.
- A busca tem tempo limite curto (`request.timeoutInterval = 10`), para o iOS não descartar o widget por demora.

### 7. Visual dentro das regras da tela de bloqueio

- A tela de bloqueio é monocromática: o iOS pinta tudo de um tom só. Os tokens de cor do Design System não se aplicam ali. O que vale é a hierarquia: o número é o maior elemento do circular.
- **Símbolo:** a silhueta do "V" de duas fitas do `favicon.svg`, em branco, num PNG de 64 px, embutido no script em base64. Sem buscar imagem na rede, o símbolo aparece mesmo sem conexão.
- **Reserva:** se a silhueta não ficar legível nesse tamanho, entra um ícone do SF Symbols e o motivo fica registrado no README.
- **Número:** sem `+`, porque no Valora o `+` é receita.
- **Circular:** `AccessoryWidgetBackground` (o fundo translúcido padrão do iOS), símbolo em cima, número embaixo. O caractere ✓, "–" e "?" ocupam o lugar do número, na mesma fonte arredondada.
- **Inline:** o iOS mostra só uma linha de texto. O texto já começa com "Valora".
- As skills de design (`/frontend-design:frontend-design` e `/ui-ux-pro-max`) são carregadas antes de montar o visual, como pede o `CLAUDE.md`.

### 8. Ao tocar: testar antes de decidir

Há três hipóteses, testadas no iPhone nesta ordem:

1. **`webapp://`:** relatos em fóruns dizem que, desde o iOS 16.4, apps web instalados abrem por esse esquema de URL. Não há documentação da Apple, e o mesmo relato diz que o link costuma abrir na página inicial do app, e não no caminho pedido. Se abrir o Valora instalado, mesmo no Início, serve: o aviso "N para revisar" do Início leva à caixa com um toque.
2. **Atalho "Abrir app":** um atalho que abre o Valora, chamado por `shortcuts://run-shortcut?name=...`. Funciona só se o app web aparecer na lista do "Abrir app"; o Atalhos pisca na tela antes.
3. **`https://` direto:** quase certamente abre o Safari, fora do app instalado.

- Se 1 ou 2 abrirem o app instalado, `widget.url` usa a primeira que funcionar.
- Se nenhuma abrir, o widget fica sem `url`: tocar nele abre o Scriptable, que é o comportamento padrão e não pode ser desligado. Foi o que o usuário escolheu, em vez de abrir no Safari.
- O resultado vai para o `widgets/ios/README.md`.

**Resultado (14/12/2026):** o `webapp://` abriu só o Scriptable e o Valora instalado não aparece no "Abrir app" do Atalhos. O `https://` não foi testado, porque abrir no Safari já estava recusado. O widget fica sem `url`.

## Risks / Trade-offs

- **[O iOS atualiza quando quer]** → O pedido de 30 min é só uma sugestão; na prática, de 15 a 60 min. Depois de revisar no app, o número pode demorar a zerar. Com sincronização uma vez por dia, é aceitável.
- **[Tailscale desligada no celular]** → O widget mostra o último número por até 24 h e depois o traço. O README recomenda ligar a VPN sob demanda da Tailscale para o domínio do Valora.
- **[O Scriptable muda ou some da App Store]** → O widget é só um contador e não guarda dado. Perder o widget não perde nada; voltar ao aviso do Início e ao push é o caminho de reserva.
- **[O contador fica visível com o celular travado]** → É só uma quantidade, sem valores nem descrições, decisão do usuário. O "Ocultar valores" do app não se aplica, porque não há valor.
- **[API sem autenticação]** → Igual ao app hoje: só quem está na tailnet chega ao backend. O widget faz só `GET` de um endpoint que já existe.
- **[Silhueta pequena ilegível]** → Testada no iPhone. A reserva é um ícone do SF Symbols.

## Migration Plan

Sem migração nem deploy. A mudança fica no repositório e no iPhone:

1. Merge na `develop` e depois na `main`, como sempre. O deploy do servidor não muda nada.
2. No iPhone: instalar o Scriptable, criar o script com o conteúdo de `widgets/ios/valora-review-widget.js`, adicionar o widget à tela de bloqueio e informar o endereço no parâmetro.
3. **Voltar atrás:** remover o widget da tela de bloqueio. Nada no servidor depende dele.

## Open Questions

- O que abre o Valora instalado ao tocar (decisão 8). Resolvido pelo teste no iPhone durante a implementação.
- Se a silhueta do símbolo fica legível a 64 px na tela de bloqueio (decisão 7). Também resolvido no teste.
