## 1. Teste de toque no iPhone (antes do código)

- [x] 1.1 Num script de teste no Scriptable, um widget de tela de bloqueio com `widget.url = 'webapp://...'` apontando para o Valora instalado; anotar se abre o app instalado, o Safari ou nada (design, decisão 8) — resultado (14/12/2026): pelo "Open URL" do widget, `webapp://<endereço>/` abriu só o Scriptable
- [x] 1.2 Criar um atalho com "Abrir app" e conferir se o Valora instalado aparece na lista; se aparecer, testar `widget.url = 'shortcuts://run-shortcut?name=...'` — resultado (14/12/2026): o Valora instalado não aparece na lista do "Abrir app"; caminho descartado
- [x] 1.3 Testar `widget.url` com o `https://` do Valora para confirmar que abre o Safari — não feito: o usuário já tinha recusado abrir no Safari, então o resultado não mudaria a decisão
- [x] 1.4 Decidir o `url` do widget (ou nenhum) com o usuário e anotar o resultado para o README — decidido: sem `url`; tocar abre o Scriptable

## 2. Regras do widget (testes primeiro)

- [x] 2.1 Criar `widgets/ios/valora-review-widget.test.js` com `node:test`, padrão AAA, nomes `should_..._when_...` e o Node do `.nvmrc`: `formatBadge` (0 → ✓, 1, 99, 100 → 99+), `formatInline` (0, 1, 2, 140), `resolveDisplayState` (buscado, guardado com 2 h, guardado com exatamente 24 h, guardado com 25 h, sem guardado), `buildCountUrl` (com e sem `/` no fim, vazio, sem `https://`/`http://`), `parseCountResponse` (válido, sem `count`, negativo, decimal, texto)
- [x] 2.2 Implementar as funções puras e as constantes no topo de `widgets/ios/valora-review-widget.js` (design, decisão 3), exportadas por `module.exports` quando `module` existir, até os testes passarem com `node --test "widgets/ios/*.test.js"`

## 3. Widget no Scriptable

- [x] 3.1 Carregar as skills `/frontend-design:frontend-design` e `/ui-ux-pro-max` antes do visual
- [x] 3.2 Gerar a silhueta branca do símbolo (PNG de 64 px, a partir de `frontend/public/favicon.svg`) e embutir em base64 no script
- [x] 3.3 `main`: ler o parâmetro, buscar com tempo limite de 10 s, guardar `{ count, fetchedAt }` no `FileManager.local()`, cair no guardado quando falhar e pedir a próxima atualização em 30 min
- [x] 3.4 Montar o formato circular (`AccessoryWidgetBackground`, símbolo, número ou ✓, "–", "?") e o inline; formato desconhecido cai no circular; aplicar o `url` decidido em 1.4 (sem `url`, por 1.4)
- [x] 3.5 Prévia ao rodar dentro do Scriptable: pedir o endereço uma vez por `Alert`, guardar no `Keychain` e mostrar os dois formatos

## 4. Conferência no iPhone

- [x] 4.1 Instalar no iPhone e conferir circular e inline com itens, com 0, com mais de 99, sem parâmetro e com parâmetro inválido
- [x] 4.2 Desligar a Tailscale e conferir que o último número aparece; conferir o traço sem número guardado (apagar o arquivo de cache)
- [x] 4.3 Conferir a legibilidade da silhueta em papéis de parede claro e escuro; se ficar ilegível, trocar por SF Symbol e anotar o motivo
- [x] 4.4 Revisar no app e conferir que o widget zera numa atualização seguinte; tocar no widget e conferir o comportamento decidido em 1.4

## 5. CI e documentação

- [x] 5.1 Job `widgets` em `.github/workflows/ci.yml` (`actions/setup-node` com o `.nvmrc` e `node --test "widgets/ios/*.test.js"`)
- [x] 5.2 `widgets/ios/README.md`: o que o widget mostra, instalar o Scriptable, copiar o script, adicionar à tela de bloqueio, informar o endereço no parâmetro, VPN sob demanda da Tailscale, resultado do teste de toque e como rodar os testes
- [x] 5.3 `CLAUDE.md`: `widgets/` na seção "Stack" e `node --test "widgets/ios/*.test.js"` na seção "Comandos"; `docs/03-arquitetura.md`: `widgets/` na estrutura do repositório e a linha "Widget da tela de bloqueio pelo Scriptable" na tabela "Decisões"; link para o guia no `README.md` da raiz
- [x] 5.4 Conferir que `git ls-files --eol | grep -E "w/(crlf|mixed)"` não lista nada
- [x] 5.5 Ao arquivar: em `docs/07-roadmap.md`, em "Ideias para depois", a linha "Widget da tela de bloqueio do iPhone com o contador da caixa 'Para revisar'", marcada como feita
