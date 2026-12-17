# Widget da tela de bloqueio (iPhone)

Mostra na tela de bloqueio quantas transações esperam na caixa "Para revisar". Nenhum valor em reais aparece.

| Formato | Com itens | Sem nada para revisar | Sem conexão | Sem endereço |
|---|---|---|---|---|
| **Circular** | símbolo do Valora e **2** (acima de 99, **99+**) | símbolo e ✓ | último número de até 24 h, ou **–** | símbolo e **?** |
| **Inline** (linha acima do relógio) | `Valora · 2 para revisar` | `Valora · tudo revisado` | último número, ou `Valora · –` | `Valora · configurar` |

O widget roda no [Scriptable](https://scriptable.app), um app gratuito do iOS que monta widgets com JavaScript. O iOS não deixa um PWA criar widget, e um app nativo exigiria Mac e conta de desenvolvedor da Apple ([decisão](../../docs/03-arquitetura.md#decisões)).

## Instalar

1. Instale o **Scriptable** pela App Store (iOS 16 ou mais novo).
2. No Scriptable, toque em **+**, cole todo o conteúdo de [`valora-review-widget.js`](valora-review-widget.js) e dê o nome **Valora**.
3. Toque em ▶ para conferir a prévia. Na primeira vez, o script pede o endereço do Valora, o mesmo que você abre no navegador (ex.: `https://valora.seu-tailnet.ts.net`). Esse endereço vale só para a prévia.
4. Na tela de bloqueio, toque e segure, depois **Personalizar** › **Tela Bloqueada** › toque na área dos widgets (ou na linha da data, para o inline) › **Scriptable**, e escolha o formato.
5. Toque no widget adicionado e preencha:
   - **Script:** Valora;
   - **Parameter:** o endereço do Valora, igual ao da prévia.

O endereço fica só no iPhone, no parâmetro do widget. Não escreva o endereço no script: o repositório é público.

Para atualizar, troque o conteúdo do script no Scriptable pela versão nova deste arquivo. O widget e o parâmetro continuam.

## Tailscale

O widget só alcança o Valora com a Tailscale ligada, como o app. Sem ela, mostra o último número por até 24 h e depois **–**. Para não depender de lembrar de ligar a VPN, ative no app da Tailscale a opção **VPN On Demand**.

## Ao tocar no widget

Abre o Scriptable. O widget não tem link, de propósito: não existe jeito de abrir o Valora instalado na tela inicial a partir de um widget. Testado em 14/12/2026:

| Caminho | Resultado |
|---|---|
| `webapp://<endereço>/`, um esquema que fóruns dizem abrir apps web instalados (iOS 16.4+) | Abriu só o Scriptable |
| Atalho com a ação "Abrir app" | O Valora instalado não aparece na lista de apps |
| `https://<endereço>/transacoes/revisar` | Abriria o Safari, fora do app instalado: descartado |

Em **When Interacting**, deixe **Open App**. Com **Run Script**, cada toque roda a prévia dentro do Scriptable, sem utilidade.

## Atualização

O widget pede ao iOS uma nova atualização 30 minutos depois de cada busca, mas é o iOS que decide quando atualizar (na prática, de 15 a 60 minutos). Depois de revisar no app, o número pode demorar um pouco para zerar.

## Testes

As regras do widget (formatar o número, decidir quando o número está velho, validar o endereço e a resposta) ficam em funções puras no próprio script e são testadas com o executor de testes do Node, sem dependências. A partir da raiz:

```bash
node --test "widgets/ios/*.test.js"
```

O CI roda o mesmo comando (job `widgets`). A parte que usa as APIs do Scriptable é conferida no iPhone.

Formatação, com o Prettier do frontend e a configuração da raiz:

```bash
frontend/node_modules/.bin/prettier --check widgets/ios/
```

## Símbolo

A silhueta é o "V" de duas fitas do [`favicon.svg`](../../frontend/public/favicon.svg), em branco, num PNG de 64 × 64 px embutido no script em base64. A tela de bloqueio é monocromática: o iOS pinta o widget de um tom só, conforme o papel de parede.
