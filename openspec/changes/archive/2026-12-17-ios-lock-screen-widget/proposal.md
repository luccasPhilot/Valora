## Why

A caixa "Para revisar" só funciona como rotina se você lembrar de abrir o app. Hoje o lembrete é o aviso do Início, que só aparece com o app já aberto, e um push por dia. Um widget na tela de bloqueio do iPhone mostra quantas transações esperam revisão toda vez que você olha o celular, sem nenhum valor em reais à vista.

Um PWA não consegue criar widget no iOS: só um app nativo consegue. O caminho mais leve, sem Mac nem conta de desenvolvedor da Apple, é o Scriptable, um app gratuito que roda um script em JavaScript e monta o widget. O backend já tem o número de que o widget precisa (`GET /api/v1/transactions/review-count`).

## What Changes

- **Script do widget (`widgets/ios/valora-review-widget.js`):** roda no Scriptable e monta dois formatos da tela de bloqueio:
  - **circular:** o símbolo do Valora em silhueta com o número embaixo (**2**; acima de 99, **99+**); sem nada para revisar, o símbolo com um ✓;
  - **inline** (a linha acima do relógio): `Valora · 2 para revisar` ou `Valora · tudo revisado`.
- **Sem conexão** (Tailscale desligada ou servidor fora): o widget mostra o último número que conseguiu buscar. Se esse número tiver mais de 24 h, mostra um traço (**–**) no lugar dele.
- **Endereço do servidor no parâmetro do widget:** o endereço do Valora na tailnet é informado no próprio widget (campo "Parâmetro" do Scriptable), e não fica no repositório. Sem parâmetro, o widget avisa que falta configurar.
- **Ao tocar:** o objetivo é abrir o Valora instalado na tela inicial. Isso depende de um teste no iPhone (veja o design). Se só der para abrir no Safari, o widget fica sem link: tocar nele abre o Scriptable, que é o que o iOS faz por padrão.
- **Testes das regras do widget** (formatar o número, decidir quando o número está velho) com o executor de testes do próprio Node (`node --test`), sem dependência nova, e um job `widgets` no CI.
- **Guia de instalação** em `widgets/ios/README.md`: instalar o Scriptable, copiar o script, adicionar o widget à tela de bloqueio e informar o endereço.
- **Nada muda no backend nem no frontend.** O widget só lê o endpoint que já existe.

### Contraria documentos

- `CLAUDE.md` (seção "Stack") e `docs/03-arquitetura.md` (seção "Estrutura do repositório") dizem que o repositório tem **três** partes independentes: `backend/`, `frontend/` e `infra/`. Esta change cria uma quarta pasta, `widgets/`, que não é projeto Node: só um script e os testes dele. Se você aprovar, os dois documentos são atualizados nesta change, junto com a tabela "Decisões" (widget pelo Scriptable) e a seção "Comandos" do `CLAUDE.md` (o comando dos testes do widget).
- A alternativa seria guardar o script dentro de `frontend/`. Ela foi descartada no design: o widget não é parte do app web, não passa pelo Vite e não usa TypeScript.

### Fora do escopo

- **Formato retangular** da tela de bloqueio e **widgets da tela inicial** (ritmo do mês, fatura aberta, patrimônio). Ficam para outra change, se o uso pedir.
- **App nativo** (SwiftUI e WidgetKit) e widget para Android.
- **Qualquer valor em reais no widget.** Ele mostra só a quantidade de transações para revisar.
- **Endpoint novo ou mudança no backend.**
- **Acesso fora da Tailscale.** O widget só funciona com a Tailscale ligada no celular, como o app.
- Nenhum item da seção "Fora do escopo" de `docs/01-produto.md` é afetado: o widget é só leitura, de um único usuário, e não usa IA nem canal de chat.

### Roadmap

A change não cobre um item do `docs/07-roadmap.md`. Ao arquivar, entra em "Ideias para depois" a linha "Widget da tela de bloqueio do iPhone com o contador da caixa 'Para revisar'", marcada como feita.

## Capabilities

### New Capabilities

- `ios-lock-screen-widget`: widget da tela de bloqueio do iPhone, pelo Scriptable, com a quantidade de transações da caixa "Para revisar". Cobre os formatos circular e inline, o estado "tudo revisado", o comportamento sem conexão, a configuração do endereço e o que acontece ao tocar.

### Modified Capabilities

Nenhuma. O widget lê `GET /api/v1/transactions/review-count` sem mudar o contrato da `review-inbox`.

## Impact

- **Novo:** `widgets/ios/valora-review-widget.js`, os testes dele, `widgets/ios/README.md` e a silhueta do símbolo do Valora em PNG, embutida no script.
- **CI:** um job `widgets` em `.github/workflows/ci.yml` que roda `node --test "widgets/ios/*.test.js"`.
- **Documentos:** `CLAUDE.md` (Stack e Comandos), `docs/03-arquitetura.md` (estrutura do repositório e Decisões), `docs/07-roadmap.md` (ao arquivar), `README.md` da raiz (um link para o guia do widget).
- **Backend, frontend e infra:** sem mudança. O hook que recusa requisição de outro site só vale para métodos que não são `GET`, e o Scriptable faz um `GET` nativo, sem CORS.
- **Dependências:** nenhuma nova. O Scriptable é instalado pelo usuário no iPhone.
